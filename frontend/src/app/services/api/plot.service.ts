import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MapPlotsResponse, PlotDetailResponse } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class PlotService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  map(params: { zone?: string; district?: string; subdistrict?: string; caneType?: string; limit?: number } = {}): Promise<MapPlotsResponse> {
    let httpParams = new HttpParams();
    if (params.zone) httpParams = httpParams.set('zone', params.zone);
    if (params.district) httpParams = httpParams.set('district', params.district);
    if (params.subdistrict) httpParams = httpParams.set('subdistrict', params.subdistrict);
    if (params.caneType) httpParams = httpParams.set('caneType', params.caneType);
    if (params.limit) httpParams = httpParams.set('limit', params.limit);
    return firstValueFrom(this.http.get<MapPlotsResponse>(`${this.base}/plots/map`, { params: httpParams }));
  }

  detail(plotId: number): Promise<PlotDetailResponse> {
    return firstValueFrom(this.http.get<PlotDetailResponse>(`${this.base}/plots/${plotId}`));
  }
}
