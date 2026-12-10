const express = require('express');
const router = express.Router();
const { authRequired } = require('../middleware/authRequired');

const PC_STAC_URL = 'https://planetarycomputer.microsoft.com/api/stac/v1/search';
const PC_POINT_URL = 'https://planetarycomputer.microsoft.com/api/data/v1/item/point';
const PC_MOSAIC_REGISTER_URL = 'https://planetarycomputer.microsoft.com/api/data/v1/mosaic/register';
const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

// In-memory caches so repeated map loads/clicks are instant and polite to public APIs
const sceneCache = new Map();   // key: rounded tile -> { expiresAt, scene }
const ndviCache = new Map();    // key: lat,lng,sceneId -> { expiresAt, data }
const weatherCache = new Map(); // key: rounded lat,lng -> { expiresAt, data }
let latestLayerCache = null;    // { expiresAt, value }

const SCENE_TTL_MS = 6 * 60 * 60 * 1000;   // 6 hours (Sentinel-2 revisits every 5 days)
const NDVI_TTL_MS = 6 * 60 * 60 * 1000;    // 6 hours
const WEATHER_TTL_MS = 60 * 60 * 1000;     // 1 hour (Open-Meteo updates hourly)

function getCached(map, key) {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(map, key, value, ttlMs) {
  if (map.size > 2000) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 15000, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = {
        Accept: 'application/json',
        'User-Agent': 'SCMS-BRS/1.0 (Buriram Sugar Research)',
        ...(options.headers || {}),
      };
      const res = await fetch(url, { ...options, headers, signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      return JSON.parse(text);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

function classifyNdvi(ndvi) {
  if (ndvi === null || ndvi === undefined) {
    return { label: 'ไม่พบข้อมูล', color: '#94a3b8' };
  }
  if (ndvi >= 0.65) return { label: 'สมบูรณ์ดีมาก', color: '#10b981' };
  if (ndvi >= 0.45) return { label: 'ปานกลาง', color: '#84cc16' };
  if (ndvi >= 0.30) return { label: 'เฝ้าระวัง/ขาดปุ๋ย', color: '#f59e0b' };
  return { label: 'วิกฤต/ดินโล่งหรือเพิ่งตัด', color: '#ef4444' };
}

function classifyMoisture(pct) {
  if (pct === null || pct === undefined) {
    return { label: 'ไม่พบข้อมูล', color: '#94a3b8' };
  }
  if (pct >= 70) return { label: 'ชุ่มชื้นดี', color: '#0ea5e9' };
  if (pct >= 45) return { label: 'ปานกลาง', color: '#eab308' };
  return { label: 'เสี่ยงแล้ง/ขาดน้ำ', color: '#f97316' };
}

async function findLatestSentinel2Scene(lat, lng) {
  // 0.15 deg (~16km) grid key so nearby plots in Ban Dan reuse one STAC search
  const key = `${Math.round(lat / 0.15)}_${Math.round(lng / 0.15)}`;
  const cached = getCached(sceneCache, key);
  if (cached) return cached;

  const queryCloud = async (maxCloud) => {
    const data = await fetchJsonWithTimeout(
      PC_STAC_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collections: ['sentinel-2-l2a'],
          intersects: { type: 'Point', coordinates: [lng, lat] },
          query: { 'eo:cloud_cover': { lt: maxCloud } },
          sortby: [{ field: 'properties.datetime', direction: 'desc' }],
          limit: 3,
        }),
      },
      15000,
      2
    );
    const feats = data.features || [];
    // Prefer a scene that isn't mostly NoData edge-of-swath
    return feats.find((f) => Number(f.properties?.['s2:nodata_pixel_percentage'] ?? 0) < 40) || feats[0] || null;
  };

  let feat = await queryCloud(25);
  if (!feat) feat = await queryCloud(65);
  if (!feat) return null;

  const baselineRaw = parseFloat(feat.properties?.['s2:processing_baseline'] || '4.0');
  const scene = {
    id: feat.id,
    datetime: feat.properties?.datetime || null,
    platform: feat.properties?.platform || 'sentinel-2',
    cloudCover: feat.properties?.['eo:cloud_cover'] != null
      ? Math.round(Number(feat.properties['eo:cloud_cover']) * 10) / 10
      : null,
    processingBaseline: Number.isFinite(baselineRaw) ? baselineRaw : 4.0,
  };

  setCached(sceneCache, key, scene, SCENE_TTL_MS);
  return scene;
}

async function fetchRealSentinel2Point(lat, lng) {
  const scene = await findLatestSentinel2Scene(lat, lng);
  if (!scene) return null;

  const ptKey = `${lat.toFixed(5)}_${lng.toFixed(5)}_${scene.id}`;
  const cached = getCached(ndviCache, ptKey);
  if (cached) return cached;

  const url = `${PC_POINT_URL}/${lng},${lat}?collection=sentinel-2-l2a&item=${encodeURIComponent(scene.id)}&assets=B04&assets=B08&assets=B11`;
  const data = await fetchJsonWithTimeout(url, {}, 18000, 2);

  const values = data?.values;
  if (!Array.isArray(values) || values.length < 3) return null;

  // ESA Sentinel-2 L2A Processing Baseline >= 04.00 adds +1000 BOA radiometric offset
  const offset = scene.processingBaseline >= 4.0 ? 1000 : 0;
  const red = Math.max(0, (Number(values[0]) - offset) / 10000);
  const nir = Math.max(0, (Number(values[1]) - offset) / 10000);
  const swir = Math.max(0, (Number(values[2]) - offset) / 10000);

  const ndviRaw = nir + red > 0 ? (nir - red) / (nir + red) : 0;
  const ndmiRaw = nir + swir > 0 ? (nir - swir) / (nir + swir) : 0;

  const ndvi = Math.max(-1, Math.min(1, Number(ndviRaw.toFixed(2))));
  const ndmi = Math.max(-1, Math.min(1, Number(ndmiRaw.toFixed(2))));
  const ndviClass = classifyNdvi(ndvi);

  const result = {
    ndvi,
    ndviLabel: ndviClass.label,
    ndviColor: ndviClass.color,
    ndmi,
    satelliteDate: scene.datetime,
    satellitePlatform: String(scene.platform || 'Sentinel-2').toUpperCase(),
    cloudCoverPct: scene.cloudCover,
    sceneId: scene.id,
    source: 'ESA Sentinel-2 L2A (Planetary Computer)',
  };

  setCached(ndviCache, ptKey, result, NDVI_TTL_MS);
  return result;
}

async function fetchRealOpenMeteoSoil(lat, lng) {
  // ~2km grid matches Open-Meteo model resolution nicely
  const key = `${lat.toFixed(2)}_${lng.toFixed(2)}`;
  const cached = getCached(weatherCache, key);
  if (cached) return cached;

  const url =
    `${OPEN_METEO_URL}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation` +
    `&hourly=soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,et0_fao_evapotranspiration` +
    `&timezone=Asia%2FBangkok&forecast_days=1`;

  const data = await fetchJsonWithTimeout(url, {}, 10000);
  const times = data?.hourly?.time || [];

  // Match current hour in Asia/Bangkok
  const currentTime = data?.current?.time || '';
  const currentHourPrefix = currentTime ? currentTime.slice(0, 13) : '';
  let idx = times.findIndex((t) => String(t).startsWith(currentHourPrefix));
  if (idx < 0) idx = Math.max(0, times.length - 1);

  const sm3to9 = data?.hourly?.soil_moisture_3_to_9cm?.[idx];
  const sm9to27 = data?.hourly?.soil_moisture_9_to_27cm?.[idx];
  const sm0to1 = data?.hourly?.soil_moisture_0_to_1cm?.[idx];
  const et0 = data?.hourly?.et0_fao_evapotranspiration?.[idx];

  const validVals = [sm3to9, sm9to27, sm0to1].filter((v) => typeof v === 'number' && Number.isFinite(v));
  // Weighted average emphasizing sugarcane root zone (3-27cm)
  let vwc = null;
  if (typeof sm3to9 === 'number' && typeof sm9to27 === 'number') {
    vwc = Number(((sm3to9 * 0.45) + (sm9to27 * 0.55)).toFixed(3));
  } else if (validVals.length) {
    vwc = Number((validVals.reduce((a, b) => a + b, 0) / validVals.length).toFixed(3));
  }

  // Convert volumetric water content (m³/m³; typical saturation ~0.45 m³/m³ for Buriram sandy-loam/clay-loam) to 0-100%
  const moisturePct = vwc !== null ? Math.max(0, Math.min(100, Math.round((vwc / 0.45) * 100))) : null;
  const moistureClass = classifyMoisture(moisturePct);

  const result = {
    moisturePct,
    moistureLabel: moistureClass.label,
    moistureColor: moistureClass.color,
    soilMoistureVwc: vwc,
    temperatureC: data?.current?.temperature_2m ?? null,
    relativeHumidityPct: data?.current?.relative_humidity_2m ?? null,
    precipitationMm: data?.current?.precipitation ?? null,
    et0Mm: typeof et0 === 'number' ? Number(et0.toFixed(2)) : null,
    weatherTime: currentTime || times[idx] || null,
    weatherSource: 'Open-Meteo (ECMWF/GFS Real-time)',
  };

  setCached(weatherCache, key, result, WEATHER_TTL_MS);
  return result;
}

async function getLiveTelemetryForPoint(lat, lng) {
  const [satResult, weatherResult] = await Promise.allSettled([
    fetchRealSentinel2Point(lat, lng),
    fetchRealOpenMeteoSoil(lat, lng),
  ]);

  const sat = satResult.status === 'fulfilled' ? satResult.value : null;
  const weather = weatherResult.status === 'fulfilled' ? weatherResult.value : null;

  return {
    lat,
    lng,
    live: !!(sat || weather),
    ndvi: sat?.ndvi ?? null,
    ndviLabel: sat?.ndviLabel ?? 'ไม่พบข้อมูลดาวเทียม',
    ndviColor: sat?.ndviColor ?? '#94a3b8',
    ndmi: sat?.ndmi ?? null,
    satelliteDate: sat?.satelliteDate ?? null,
    satellitePlatform: sat?.satellitePlatform ?? null,
    cloudCoverPct: sat?.cloudCoverPct ?? null,
    satelliteSource: sat?.source ?? null,
    moisturePct: weather?.moisturePct ?? null,
    moistureLabel: weather?.moistureLabel ?? 'ไม่พบข้อมูลความชื้น',
    moistureColor: weather?.moistureColor ?? '#94a3b8',
    soilMoistureVwc: weather?.soilMoistureVwc ?? null,
    temperatureC: weather?.temperatureC ?? null,
    relativeHumidityPct: weather?.relativeHumidityPct ?? null,
    precipitationMm: weather?.precipitationMm ?? null,
    et0Mm: weather?.et0Mm ?? null,
    weatherTime: weather?.weatherTime ?? null,
    weatherSource: weather?.weatherSource ?? null,
  };
}

// Single-point live lookup: GET /api/satellite/point?lat=15.10&lng=103.18
router.get('/satellite/point', authRequired, async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'พิกัด lat/lng ไม่ถูกต้อง' });
    }
    const telemetry = await getLiveTelemetryForPoint(lat, lng);
    res.json(telemetry);
  } catch (err) {
    next(err);
  }
});

// Batch live lookup for up to 40 plots: POST /api/satellite/batch { plots: [{ plot_id, lat, lng }] }
router.post('/satellite/batch', authRequired, async (req, res, next) => {
  try {
    const rawPlots = Array.isArray(req.body?.plots) ? req.body.plots : [];
    const validPlots = rawPlots
      .map((p) => ({
        plot_id: p.plot_id,
        lat: Number(p.lat),
        lng: Number(p.lng),
      }))
      .filter((p) => p.plot_id != null && Number.isFinite(p.lat) && Number.isFinite(p.lng))
      .slice(0, 40);

    if (!validPlots.length) {
      return res.json({ data: {}, count: 0 });
    }

    // Prime STAC scene cache once using first plot so concurrent calls reuse it
    try {
      await findLatestSentinel2Scene(validPlots[0].lat, validPlots[0].lng);
    } catch {
      // Ignore; individual calls will handle fallback gracefully
    }

    // Concurrency pool of 3 to avoid Planetary Computer rate-limiting/502s
    const results = {};
    const queue = [...validPlots];
    const workerCount = Math.min(3, queue.length);

    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item) break;
          try {
            results[String(item.plot_id)] = await getLiveTelemetryForPoint(item.lat, item.lng);
          } catch {
            results[String(item.plot_id)] = null;
          }
        }
      })
    );

    const values = Object.values(results);
    const satMeta = values.find((r) => r && r.satelliteDate) || null;
    const weatherMeta = values.find((r) => r && r.weatherTime) || null;
    res.json({
      data: results,
      count: Object.keys(results).length,
      meta: {
        satelliteDate: satMeta?.satelliteDate || null,
        satellitePlatform: satMeta?.satellitePlatform || null,
        cloudCoverPct: satMeta?.cloudCoverPct ?? null,
        weatherTime: weatherMeta?.weatherTime || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Latest Buriram Sentinel-2 True-Color (RGB) mosaic tile layer: GET /api/satellite/latest-layer
router.get('/satellite/latest-layer', authRequired, async (_req, res, next) => {
  try {
    if (latestLayerCache && Date.now() < latestLayerCache.expiresAt) {
      return res.json(latestLayerCache.value);
    }

    const buriramBbox = [102.4, 14.1, 103.7, 15.8];
    const startDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const registerMosaic = async (maxCloud) =>
      fetchJsonWithTimeout(
        PC_MOSAIC_REGISTER_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          },
          body: JSON.stringify({
            collections: ['sentinel-2-l2a'],
            bbox: buriramBbox,
            datetime: `${startDate}/..`,
            query: { 'eo:cloud_cover': { lt: maxCloud } },
            sortby: [{ field: 'properties.datetime', direction: 'desc' }],
          }),
        },
        15000,
        2
      );

    const [mosaicRes, latestScene] = await Promise.all([
      registerMosaic(25).catch(() => registerMosaic(65)),
      findLatestSentinel2Scene(15.10, 103.18).catch(() => null),
    ]);

    if (!mosaicRes?.searchid) {
      return res.status(502).json({ error: 'ไม่สามารถสร้างชั้นภาพถ่ายดาวเทียม Sentinel-2 ล่าสุดได้' });
    }

    const payload = {
      searchId: mosaicRes.searchid,
      tileUrl: `https://planetarycomputer.microsoft.com/api/data/v1/mosaic/${encodeURIComponent(mosaicRes.searchid)}/tiles/WebMercatorQuad/{z}/{x}/{y}@2x?collection=sentinel-2-l2a&assets=visual&asset_bidx=visual%7C1,2,3&resampling=bilinear`,
      latestDate: latestScene?.datetime || null,
      platform: latestScene?.platform ? String(latestScene.platform).toUpperCase() : 'SENTINEL-2',
      cloudCoverPct: latestScene?.cloudCover ?? null,
      minZoom: 8,
      maxNativeZoom: 16,
      maxZoom: 20,
      source: 'ESA Sentinel-2 L2A True-Color (Planetary Computer)',
    };

    latestLayerCache = { value: payload, expiresAt: Date.now() + SCENE_TTL_MS };
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
