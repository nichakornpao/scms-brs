import {
  Component, signal, computed, OnDestroy, AfterViewInit,
  ViewChild, ElementRef, NgZone, inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { PlotService } from '../../services/api/plot.service';
import { FarmerService } from '../../services/api/farmer.service';
import { MapPlot } from '../../models/api.models';

declare const L: any;

/** กรอบพิกัดคร่าวๆ ของประเทศไทย ใช้คัดค่าเพี้ยนออก */
const TH_BOUNDS = { minLat: 5.5, maxLat: 20.5, minLng: 97.3, maxLng: 105.7 };

@Component({
  imports: [CommonModule, FormsModule],
  selector: 'app-map',
  styleUrl: './map.scss',
  templateUrl: './map.html',
  standalone: true,
})
export class MapView implements AfterViewInit, OnDestroy {
  @ViewChild('mapEl', { static: true }) mapEl!: ElementRef<HTMLDivElement>;

  private zone = inject(NgZone);
  private plotService = inject(PlotService);
  private farmerService = inject(FarmerService);
  private route = inject(ActivatedRoute);
  private plotsRequestToken = 0;
  private filtersRequestToken = 0;

  plots = signal<MapPlot[]>([]);
  zones = signal<string[]>([]);
  districts = signal<string[]>([]);
  subdistricts = signal<string[]>([]);
  caneTypes = signal<string[]>([]);
  isLoading = signal(true);
  error = signal<string | null>(null);
  visibleCount = signal(0);
  skippedCount = signal(0);

  selectedProvince = 'บุรีรัมย์';
  selectedZone = '';
  selectedDistrict = '';
  selectedSubdistrict = '';
  selectedCaneType = '';

  private map: any;
  private plotLayer: any;
  private canvasRenderer: any;
  private resizeObserver?: ResizeObserver;

  // ✅ ngAfterViewInit — DOM พร้อมแน่นอน
  async ngAfterViewInit() {
    try {
      // Drill-down entry point from Dashboard (?zone=01) — pre-selects the
      // zone filter before the initial plot fetch, using the same query
      // param the Map's own zone dropdown already sends to the backend.
      const zoneParam = this.route.snapshot.queryParamMap.get('zone');
      if (zoneParam) this.selectedZone = zoneParam;

      await this.initLeaflet();
      await Promise.all([this.fetchFilters(), this.fetchPlots()]);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'ไม่สามารถเริ่มต้นแผนที่ได้');
      this.isLoading.set(false);
    }
  }

  ngOnDestroy() {
    this.plotsRequestToken++; // invalidate any in-flight fetchPlots()
    this.resizeObserver?.disconnect();
    this.map?.remove();
    this.map = null;
  }

  private async loadLeafletAssets() {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    if (typeof L !== 'undefined') return;

    // กันโหลดซ้ำถ้ามี <script> อยู่แล้ว
    const existing = document.getElementById('leaflet-js') as HTMLScriptElement | null;
    if (existing) {
      await new Promise<void>((res, rej) => {
        existing.addEventListener('load', () => res());
        existing.addEventListener('error', () => rej(new Error('โหลด Leaflet ไม่สำเร็จ')));
      });
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('ไม่สามารถโหลด Leaflet สำหรับแสดงแผนที่ได้'));
      document.body.appendChild(script);
    });
  }

  private async initLeaflet() {
    await this.loadLeafletAssets();

    const el = this.mapEl?.nativeElement;
    if (!el) throw new Error('ไม่พบพื้นที่แสดงแผนที่');

    this.zone.runOutsideAngular(() => {
      this.map = L.map(el, { preferCanvas: true, zoomControl: true })
        .setView([14.994, 103.103], 9);

      // CARTO's basemaps.cartocdn.com raster tiles (Voyager/Positron/Dark
      // Matter) started requiring an API key this project doesn't have,
      // which rendered as an "API KEY REQUIRED" watermark over the whole
      // map. Standard OpenStreetMap tiles need no key and are a drop-in
      // replacement for the same Leaflet raster-tile setup below.
      const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        subdomains: 'abc',
        maxZoom: 19,
      }).addTo(this.map);

      // OSM's standard style has very little mapped data (no roads/
      // buildings/land-use) over some rural farmland in this project's
      // coverage area — the tiles load fine (HTTP 200), they're just
      // genuinely blank at high zoom. A free, no-API-key satellite layer
      // (Esri World Imagery) gives real visual context in exactly those
      // spots, switchable from the layer control added below.
      const satelliteLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
          maxZoom: 19,
        }
      );

      L.control.layers(
        { 'แผนที่ถนน': streetLayer, 'ภาพถ่ายดาวเทียม': satelliteLayer },
        undefined,
        { position: 'topright', collapsed: true }
      ).addTo(this.map);

      // ✅ สร้าง renderer ครั้งเดียว ไม่สร้างใหม่ทุกรอบ
      this.canvasRenderer = L.canvas({ padding: 0.4 });
      this.plotLayer = L.layerGroup().addTo(this.map);

      // ✅ container เปลี่ยนขนาดเมื่อไหร่ ให้ Leaflet คำนวณใหม่
      this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
      this.resizeObserver.observe(el);

      setTimeout(() => this.map?.invalidateSize(), 0);
    });
  }

  // Phase 16: District/Subdistrict cascade from Zone the exact same way as
  // the Dashboard (same /farmers/filters endpoint the whole app already
  // shares across roles, now also returning districts/subdistricts scoped
  // by the optional zone/district passed in). Guarded by its own request
  // token, separate from fetchPlots's, since it can fire independently.
  async fetchFilters() {
    const requestToken = ++this.filtersRequestToken;
    try {
      const data = await this.farmerService.filters({
        zone: this.selectedZone || undefined,
        district: this.selectedDistrict || undefined,
      });
      if (requestToken !== this.filtersRequestToken) return;
      this.zones.set(data.zones ?? []);
      this.districts.set(data.districts ?? []);
      this.subdistricts.set(data.subdistricts ?? []);
      this.caneTypes.set(data.caneTypes ?? []);
    } catch {
      // ตัวกรองพังไม่ควรทำให้แผนที่ล่ม
      if (requestToken !== this.filtersRequestToken) return;
      this.zones.set([]);
      this.districts.set([]);
      this.subdistricts.set([]);
      this.caneTypes.set([]);
    }
  }

  async fetchPlots() {
    const requestToken = ++this.plotsRequestToken;
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const result = await this.plotService.map({
        limit: 50000,
        zone: this.selectedZone || undefined,
        district: this.selectedDistrict || undefined,
        subdistrict: this.selectedSubdistrict || undefined,
        caneType: this.selectedCaneType || undefined,
      });
      if (requestToken !== this.plotsRequestToken) return; // a newer request superseded this one

      const raw: MapPlot[] = result.data ?? [];
      this.plots.set(raw);
      this.renderMarkers(raw);
    } catch (err) {
      if (requestToken !== this.plotsRequestToken) return;
      this.error.set(err instanceof HttpErrorResponse
        ? `ไม่สามารถดึงพิกัดแปลงอ้อยได้ (HTTP ${err.status})`
        : 'เกิดข้อผิดพลาดในการโหลดข้อมูลแผนที่');
      this.visibleCount.set(0);
    } finally {
      if (requestToken === this.plotsRequestToken) this.isLoading.set(false);
    }
  }

  // Cascading behavior (same as Dashboard's onZoneChange/onDistrictChange):
  // changing Zone invalidates any previously-selected District/Subdistrict
  // (they may no longer belong to the new zone), then re-fetches both the
  // option lists AND the filtered plot data scoped to the new zone.
  onZoneChange() {
    this.selectedDistrict = '';
    this.selectedSubdistrict = '';
    this.fetchFilters();
    this.fetchPlots();
  }

  onDistrictChange() {
    this.selectedSubdistrict = '';
    this.fetchFilters();
    this.fetchPlots();
  }

  clearFilters() {
    this.selectedZone = '';
    this.selectedDistrict = '';
    this.selectedSubdistrict = '';
    this.selectedCaneType = '';
    this.fetchFilters();
    this.fetchPlots();
  }

  /** แปลงเป็นตัวเลข + คัดพิกัดที่ใช้ไม่ได้ออก */
  private normalize(plots: MapPlot[]): MapPlot[] {
    return plots.reduce<MapPlot[]>((acc, p) => {
      const lat = typeof p.lat === 'number' ? p.lat : parseFloat(p.lat as any);
      const lng = typeof p.lng === 'number' ? p.lng : parseFloat(p.lng as any);

      const ok =
        Number.isFinite(lat) && Number.isFinite(lng) &&
        !(lat === 0 && lng === 0) &&
        lat >= TH_BOUNDS.minLat && lat <= TH_BOUNDS.maxLat &&
        lng >= TH_BOUNDS.minLng && lng <= TH_BOUNDS.maxLng;

      if (ok) acc.push({ ...p, lat, lng });
      return acc;
    }, []);
  }

  private renderMarkers(rawPlots: MapPlot[]) {
    if (!this.map || !this.plotLayer) return;

    const valid = this.normalize(rawPlots);
    this.visibleCount.set(valid.length);
    this.skippedCount.set(rawPlots.length - valid.length);

    console.log(`[map] รับมา ${rawPlots.length} · ใช้ได้ ${valid.length} · ตกไป ${rawPlots.length - valid.length}`);

    this.zone.runOutsideAngular(() => {
      this.plotLayer.clearLayers();
      const bounds: [number, number][] = [];

      valid.forEach(plot => {
        const isNormal = plot.plot_status?.includes('ปกติ');
        const color = isNormal ? '#10b981' : '#f59e0b';

        L.circleMarker([plot.lat, plot.lng], {
          renderer: this.canvasRenderer,
          color,
          fillColor: color,
          fillOpacity: 0.65,
          weight: 1,
          radius: Math.max(3, Math.min(Math.sqrt(Number(plot.area_rai) || 1), 9)),
        })
          .bindPopup(this.popupContent(plot), { maxWidth: 300 })
          .addTo(this.plotLayer);

        bounds.push([plot.lat, plot.lng]);
      });

      // Phase 16 fix: District used to be a camera-only shortcut, so
      // fitBounds was skipped whenever it was set (to not fight a manual
      // focus click). District is now a real data filter like Zone/
      // Subdistrict, so the map must always re-fit to whatever the
      // filtered result actually is — a stale/unfiltered extent was
      // exactly the reported "doesn't move to the filtered dataset" bug.
      // A single result still gets a sensible zoom via the maxZoom cap
      // below (Leaflet's fitBounds handles a zero-area/single-point bound
      // by zooming in to maxZoom, not infinitely).
      if (bounds.length) {
        this.map.fitBounds(bounds, { padding: [28, 28], maxZoom: 12 });
      }
      this.map.invalidateSize();
    });
  }

  private popupContent(plot: MapPlot) {
    const esc = (s: unknown) =>
      String(s ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
    const v = (i: unknown) => (i === null || i === undefined || i === '' ? '-' : esc(i));

    return `
      <div class="plot-popup">
        <strong>${v(plot.plot_code)}</strong>
        <span>${v(plot.full_name)} · โควตา ${v(plot.quota_code)}</span>
        <hr>
        <div><b>ชนิดอ้อย:</b> ${v(plot.cane_type_name || plot.cane_type)}</div>
        <div><b>พันธุ์:</b> ${v(plot.variety_name)}</div>
        <div><b>พื้นที่:</b> ${v(plot.area_rai)} ไร่</div>
        <div><b>เป้าหมาย:</b> ${v(plot.target_tons)} ตัน${plot.actual_tons ? ` (จริง ${v(plot.actual_tons)} ตัน)` : ''}</div>
        <div><b>โซน/ส่วน:</b> ${v(plot.zone_code)} / ${v(plot.section_code)}</div>
        <div><b>พิกัด:</b> ${plot.lat.toFixed(6)}, ${plot.lng.toFixed(6)}</div>
        <a href="/plots/${plot.plot_id}" class="plot-popup-link">ดูรายละเอียดแปลง →</a>
      </div>`;
  }
}