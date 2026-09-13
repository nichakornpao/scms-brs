import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DashboardStats, ZoneYield, ProblemsSummary, YieldTrendPoint,
  DashboardFilters, DashboardQueryParams,
} from '../../models/api.models';

function toParams(query?: DashboardQueryParams): HttpParams {
  let params = new HttpParams();
  if (!query) return params;
  for (const [key, value] of Object.entries(query)) {
    if (value) params = params.set(key, value);
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  stats(query?: DashboardQueryParams): Promise<DashboardStats> {
    return firstValueFrom(this.http.get<DashboardStats>(`${this.base}/dashboard/stats`, { params: toParams(query) }));
  }

  zoneYield(query?: DashboardQueryParams): Promise<ZoneYield[]> {
    return firstValueFrom(this.http.get<ZoneYield[]>(`${this.base}/dashboard/zone-yield`, { params: toParams(query) }));
  }

  // Phase 18 fix: now accept the same filter set as stats()/zoneYield() so
  // the "problems summary" and yield-trend chart never disagree with the
  // KPI cards once a filter is applied.
  problemsSummary(query?: DashboardQueryParams): Promise<ProblemsSummary> {
    return firstValueFrom(this.http.get<ProblemsSummary>(`${this.base}/dashboard/problems-summary`, { params: toParams(query) }));
  }

  yieldTrend(query?: DashboardQueryParams): Promise<YieldTrendPoint[]> {
    return firstValueFrom(this.http.get<YieldTrendPoint[]>(`${this.base}/dashboard/yield-trend`, { params: toParams(query) }));
  }

  // Phase 16/18: zone/district/subdistrict are optional cascade params —
  // omitted entirely gets the full Buriram-wide option lists; zone narrows
  // districts; zone+district narrow subdistricts; zone+district+
  // subdistrict together narrow suitability levels to their real
  // intersection (suitability data is sparse — only 3 of 14 real zones
  // have any assessment at all).
  filters(cascade?: { zone?: string; district?: string; subdistrict?: string }): Promise<DashboardFilters> {
    return firstValueFrom(this.http.get<DashboardFilters>(`${this.base}/dashboard/filters`, { params: toParams(cascade) }));
  }
}
