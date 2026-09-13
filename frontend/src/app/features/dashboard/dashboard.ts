import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DashboardService } from '../../services/api/dashboard.service';
import {
  ZoneYield, ProblemsSummary, YieldTrendPoint, DashboardFilters, SuitabilityCounts,
} from '../../models/api.models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit {
  private dashboardService = inject(DashboardService);
  private router = inject(Router);

  totalArea = signal(0);
  totalPlots = signal(0);
  totalFarmers = signal(0);
  totalYield = signal(0);
  suitabilityCounts = signal<SuitabilityCounts | null>(null);
  zoneData = signal<ZoneYield[]>([]);
  maxYield = signal(0);
  problems = signal<ProblemsSummary | null>(null);
  yieldTrend = signal<YieldTrendPoint[]>([]);
  filterOptions = signal<DashboardFilters | null>(null);

  isLoading = signal(true);
  error = signal<string | null>(null);
  private fetchRequestToken = 0;
  private filterOptionsRequestToken = 0;
  private problemsRequestToken = 0;

  // Filter selections — all optional, all backed by real distinct values
  // fetched from /api/dashboard/filters (no invented options).
  filterYear = signal('');
  filterProvince = signal('');
  filterDistrict = signal('');
  filterSubdistrict = signal('');
  filterZone = signal('');
  filterSection = signal('');
  filterSuitability = signal('');

  hasActiveFilters = computed(() =>
    !!(this.filterYear() || this.filterProvince() || this.filterDistrict() ||
       this.filterSubdistrict() || this.filterZone() || this.filterSection() || this.filterSuitability())
  );

  suitabilityTotal = computed(() => {
    const c = this.suitabilityCounts();
    if (!c) return 0;
    return c.S1 + c.S2 + c.S3 + c.N + c.no_assessment;
  });

  // Phase 18: real chart geometry derived from the same signals the KPI
  // cards/text breakdown already use — no separate fetch, so a chart can
  // never disagree with the numbers next to it or with SQL. The donut uses
  // the standard percentage-circle SVG technique (r chosen so the
  // circumference is exactly 100 units, so `value`% directly becomes the
  // dasharray length).
  suitabilityDonut = computed(() => {
    const c = this.suitabilityCounts();
    const total = this.suitabilityTotal();
    if (!c || total === 0) return { segments: [] as any[], total: 0 };
    const raw = [
      { label: 'S1', value: c.S1, color: '#1f6d45' },
      { label: 'S2', value: c.S2, color: '#c9922b' },
      { label: 'S3', value: c.S3, color: '#dc4444' },
      { label: 'N', value: c.N, color: '#64748b' },
      { label: 'ยังไม่ประเมิน', value: c.no_assessment, color: '#cbd5e1' },
    ].filter((s) => s.value > 0);
    let cumulative = 0;
    const segments = raw.map((s) => {
      const pct = (s.value / total) * 100;
      const seg = { ...s, pct, dasharray: `${pct} ${100 - pct}`, dashoffset: 25 - cumulative };
      cumulative += pct;
      return seg;
    });
    return { segments, total };
  });

  problemsChart = computed(() => {
    const p = this.problems();
    if (!p || !p.total_plots) return [] as any[];
    const items = [
      { label: '🦠 โรคพืช', value: p.plots_with_disease, color: '#c9922b' },
      { label: '🐛 แมลงศัตรูพืช', value: p.plots_with_pest, color: '#3b82f6' },
      { label: '📉 ความเสียหายของพืช', value: p.plots_with_crop_loss, color: '#dc4444' },
      { label: '🧪 มีผลตรวจดิน', value: p.plots_with_soil_test, color: '#1f6d45' },
      { label: '⚠️ แปลงที่มีความเสี่ยง', value: p.plots_at_risk, color: '#96261f' },
    ];
    const max = Math.max(...items.map((i) => i.value), 1);
    return items.map((i) => ({
      ...i,
      pct: (i.value / p.total_plots) * 100,
      widthPct: (i.value / max) * 100,
    }));
  });

  yieldTrendChart = computed(() => {
    const trend = this.yieldTrend();
    if (!trend.length) return [] as any[];
    const max = Math.max(...trend.flatMap((t) => [t.actual_tons || 0, t.target_tons || 0]), 1);
    return trend.map((t) => ({
      year: t.season_year,
      actual: t.actual_tons,
      target: t.target_tons,
      actualPct: ((t.actual_tons || 0) / max) * 100,
      targetPct: t.target_tons ? (t.target_tons / max) * 100 : 0,
    }));
  });

  ngOnInit() {
    this.fetchFilterOptions();
    this.fetchDashboardData();
    this.fetchProblemsAndTrend();
  }

  private currentQuery() {
    return {
      year: this.filterYear() || undefined,
      province: this.filterProvince() || undefined,
      district: this.filterDistrict() || undefined,
      subdistrict: this.filterSubdistrict() || undefined,
      zone: this.filterZone() || undefined,
      section: this.filterSection() || undefined,
      suitability: this.filterSuitability() || undefined,
    };
  }

  // Phase 16/18: district/subdistrict/suitability cascade from the
  // currently-selected zone/district/subdistrict — never a static,
  // unfiltered list. Guarded by its own request token (separate from
  // fetchDashboardData's) since this call can fire independently as the
  // user changes zone/district/subdistrict before pressing "กรองข้อมูล".
  async fetchFilterOptions() {
    const requestToken = ++this.filterOptionsRequestToken;
    try {
      const options = await this.dashboardService.filters({
        zone: this.filterZone() || undefined,
        district: this.filterDistrict() || undefined,
        subdistrict: this.filterSubdistrict() || undefined,
      });
      if (requestToken !== this.filterOptionsRequestToken) return;
      this.filterOptions.set(options);
    } catch {
      if (requestToken !== this.filterOptionsRequestToken) return;
      this.filterOptions.set(null);
    }
  }

  // Cascading behavior: changing Zone invalidates any previously-selected
  // District/Subdistrict/Section/Suitability (they may no longer belong to
  // the new zone — confirmed every real Zone maps to exactly one Section,
  // and suitability assessments exist in only 3 of 14 real zones, so a
  // stale Section/Suitability selection can silently produce a
  // genuinely-empty result that looked like a bug), then re-fetches the
  // option lists scoped to the new zone. Changing District/Subdistrict
  // invalidates their descendants the same way.
  onZoneChange() {
    this.filterDistrict.set('');
    this.filterSubdistrict.set('');
    this.filterSection.set('');
    this.filterSuitability.set('');
    this.fetchFilterOptions();
  }

  onDistrictChange() {
    this.filterSubdistrict.set('');
    this.filterSuitability.set('');
    this.fetchFilterOptions();
  }

  onSubdistrictChange() {
    this.filterSuitability.set('');
    this.fetchFilterOptions();
  }

  // Phase 18 fix: problems summary and the yield trend previously ignored
  // the filter bar entirely (system-wide totals regardless of Zone/
  // District/Subdistrict/Section/Suitability), so they silently disagreed
  // with the KPI cards and zone-yield chart the moment a filter was
  // applied. Now takes the same query as fetchDashboardData and is
  // re-fetched alongside it on every apply/clear, with its own request
  // token guard.
  async fetchProblemsAndTrend() {
    const requestToken = ++this.problemsRequestToken;
    try {
      const query = this.currentQuery();
      const [problems, trend] = await Promise.all([
        this.dashboardService.problemsSummary(query),
        this.dashboardService.yieldTrend(query),
      ]);
      if (requestToken !== this.problemsRequestToken) return;
      this.problems.set(problems);
      this.yieldTrend.set(trend);
    } catch (err) {
      if (requestToken !== this.problemsRequestToken) return;
      console.error('Error fetching dashboard problem/yield sections:', err);
    }
  }

  async fetchDashboardData() {
    // Phase 15 fix: guard against out-of-order responses. Without this, a
    // slower request for a filter the user already changed away from could
    // resolve after a faster, newer request and overwrite the UI with
    // stale (previous-filter) data — the same request-token pattern
    // already used in map.ts and farmers.ts.
    const requestToken = ++this.fetchRequestToken;
    this.isLoading.set(true);
    this.error.set(null);
    try {
      const query = this.currentQuery();
      const [stats, zones] = await Promise.all([
        this.dashboardService.stats(query),
        this.dashboardService.zoneYield(query),
      ]);
      if (requestToken !== this.fetchRequestToken) return; // a newer request superseded this one

      this.totalPlots.set(stats.total_plots || 0);
      this.totalFarmers.set(stats.total_farmers || 0);
      this.totalArea.set(stats.total_area || 0);
      this.totalYield.set(stats.total_yield || 0);
      this.suitabilityCounts.set(stats.suitability_counts);
      this.zoneData.set(zones);
      this.maxYield.set(zones.length > 0 ? Math.max(...zones.map((z) => z.yield || 0)) : 0);
    } catch (err) {
      if (requestToken !== this.fetchRequestToken) return;
      console.error('Error fetching dashboard data:', err);
      this.error.set('ไม่สามารถโหลดข้อมูลแดชบอร์ดได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      if (requestToken === this.fetchRequestToken) this.isLoading.set(false);
    }
  }

  applyFilters() {
    this.fetchDashboardData();
    this.fetchProblemsAndTrend();
  }

  clearFilters() {
    this.filterYear.set('');
    this.filterProvince.set('');
    this.filterDistrict.set('');
    this.filterSubdistrict.set('');
    this.filterZone.set('');
    this.filterSection.set('');
    this.filterSuitability.set('');
    this.fetchFilterOptions(); // back to the full Buriram-wide district/subdistrict/suitability lists
    this.fetchDashboardData();
    this.fetchProblemsAndTrend();
  }

  // Drill-down: a zone bar/row opens the Map pre-filtered to that zone —
  // the Map page already supports and enforces this filter server-side.
  drillIntoZone(zoneName: string) {
    this.router.navigate(['/map'], { queryParams: { zone: zoneName } });
  }

  goToFarmers() {
    this.router.navigate(['/farmers']);
  }

  goToMap() {
    this.router.navigate(['/map']);
  }
}
