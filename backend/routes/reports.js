const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();


// GET /api/reports/farmers -> top 100 by area.
// Phase 15 fix: LEFT JOIN with no province filter meant every farmer
// system-wide appeared here (with PlotCount counting non-Buriram plots
// too). INNER JOIN + Province filter matches the same Buriram-only scope
// enforced everywhere else (a farmer with zero Buriram plots does not
// belong in this report; PlotCount/TotalAreaRai reflect Buriram plots only).
router.get('/reports/farmers', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().input('buriram', BURIRAM_PROVINCE).query(`
    SELECT TOP 100
      f.QuotaCode AS quota_code, f.FullName AS full_name, f.ZoneCode AS zone_code,
      SUM(p.AreaRai) AS total_area_rai,
      COUNT(p.PlotID) AS plot_count
    FROM FARMERS f
    JOIN FARM_PLOTS p ON f.FarmerID = p.FarmerID AND p.Province = @buriram
    GROUP BY f.QuotaCode, f.FullName, f.ZoneCode
    ORDER BY total_area_rai DESC
  `);
  res.json(result.recordset);
}));

// GET /api/reports/soil-assessments -> suitability assessment history,
// reconstructed from the normalized SUITABILITY_ASSESSMENTS + SOIL_TESTS +
// YIELD_PREDICTIONS (old server.js read this straight off a single
// SOIL_ASSESSMENTS table that no longer exists in the target schema).
// Phase 15 fix: added the same Buriram-only scope as every other report.
router.get('/reports/soil-assessments', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().input('buriram', BURIRAM_PROVINCE).query(`
    SELECT TOP 100
      sa.AssessmentID AS assessment_id, sa.PlotID AS plot_id, p.FarmerID AS farmer_id,
      st.PH AS ph_value, st.OM AS organic_matter, st.PhosphorusP AS phosphorus, st.PotassiumK AS potassium,
      sa.TotalScore AS suitability_score, sa.SuitabilityLevel AS suitability_class,
      yp.PredictedYieldPerRai AS predicted_yield, yp.PredictedTons AS predicted_tons,
      sa.CreatedAt AS created_at
    FROM SUITABILITY_ASSESSMENTS sa
    JOIN FARM_PLOTS p ON p.PlotID = sa.PlotID AND p.Province = @buriram
    OUTER APPLY (SELECT TOP 1 * FROM SOIL_TESTS s WHERE s.PlotID = sa.PlotID ORDER BY s.TestDate DESC, s.SoilTestID DESC) st
    OUTER APPLY (SELECT TOP 1 * FROM YIELD_PREDICTIONS y WHERE y.SuitabilityAssessmentID = sa.AssessmentID ORDER BY y.PredictionID DESC) yp
    ORDER BY sa.CreatedAt DESC
  `);
  res.json(result.recordset);
}));

// GET /api/weather/forecast — Phase 9 STEP 3: audited the project for a
// real weather provider/API key (.env.example, both package.json files, and
// every source file) and found none configured, so this stays mock rather
// than reaching out to an external API with no credentials. Restructured
// only enough that swapping in a real provider later is a one-function
// change: WEATHER_PROVIDER selects the source, and any real provider would
// return the exact same { location, current, forecast[] } shape the
// frontend's WeatherService already expects, so no other page is affected.
const WEATHER_PROVIDER = process.env.WEATHER_PROVIDER || 'mock';

function getMockWeatherForecast() {
  const today = new Date();
  const forecast = Array.from({ length: 7 }).map((_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    return {
      date: date.toISOString().split('T')[0],
      temp: Math.floor(Math.random() * 8) + 28,
      humidity: Math.floor(Math.random() * 30) + 50,
      rain_chance: Math.floor(Math.random() * 100),
      condition: ['Sunny', 'Cloudy', 'Rainy', 'Partly Cloudy'][Math.floor(Math.random() * 4)],
    };
  });
  forecast[0] = { ...forecast[0], temp: 33, humidity: 65, rain_chance: 20, condition: 'Partly Cloudy' };
  return { location: 'Buriram, Thailand', current: forecast[0], forecast };
}

router.get('/weather/forecast', authRequired, (req, res) => {
  if (WEATHER_PROVIDER !== 'mock') {
    // No real provider is implemented yet — refuse to silently fall back to
    // mock data under a config value that claims otherwise.
    throw new AppError(`WEATHER_PROVIDER=${WEATHER_PROVIDER} is not implemented`, 501);
  }
  res.json(getMockWeatherForecast());
});

module.exports = router;
