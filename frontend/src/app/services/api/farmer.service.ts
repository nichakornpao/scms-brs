import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  FarmerFilters, FarmerOverview, FarmerQuotaResult, FarmerWizardPlot, FarmersResponse,
} from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class FarmerService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  list(params: { page?: number; pageSize?: number; search?: string; zone?: string; district?: string; subdistrict?: string; caneType?: string }): Promise<FarmersResponse> {
    let httpParams = new HttpParams();
    if (params.page) httpParams = httpParams.set('page', params.page);
    if (params.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.zone) httpParams = httpParams.set('zone', params.zone);
    if (params.district) httpParams = httpParams.set('district', params.district);
    if (params.subdistrict) httpParams = httpParams.set('subdistrict', params.subdistrict);
    if (params.caneType) httpParams = httpParams.set('caneType', params.caneType);
    return firstValueFrom(this.http.get<FarmersResponse>(`${this.base}/farmers`, { params: httpParams }));
  }

  // Phase 16/19: zone/district/subdistrict are optional cascade params
  // (same definition as DashboardService.filters()) — used by the Map page
  // to scope its own District/Subdistrict/CaneType dropdowns. subdistrict
  // additionally narrows caneTypes so a cane type that doesn't actually
  // grow in the selected subdistrict never appears as a selectable-but-
  // impossible option.
  filters(cascade?: { zone?: string; district?: string; subdistrict?: string }): Promise<FarmerFilters> {
    let httpParams = new HttpParams();
    if (cascade?.zone) httpParams = httpParams.set('zone', cascade.zone);
    if (cascade?.district) httpParams = httpParams.set('district', cascade.district);
    if (cascade?.subdistrict) httpParams = httpParams.set('subdistrict', cascade.subdistrict);
    return firstValueFrom(this.http.get<FarmerFilters>(`${this.base}/farmers/filters`, { params: httpParams }));
  }

  overview(farmerId: number): Promise<FarmerOverview> {
    return firstValueFrom(this.http.get<FarmerOverview>(`${this.base}/farmers/${farmerId}/overview`));
  }

  byQuotaCode(quotaCode: string): Promise<FarmerQuotaResult> {
    return firstValueFrom(this.http.get<FarmerQuotaResult>(`${this.base}/farmers/quota/${quotaCode}`));
  }

  plotsForFarmer(farmerId: number): Promise<FarmerWizardPlot[]> {
    return firstValueFrom(this.http.get<FarmerWizardPlot[]>(`${this.base}/farmers/${farmerId}/plots`));
  }
}
