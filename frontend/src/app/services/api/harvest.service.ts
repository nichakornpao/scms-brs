import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { HarvestScheduleResponse, HarvestSummary } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class HarvestService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  schedule(page = 1, pageSize = 25): Promise<HarvestScheduleResponse> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return firstValueFrom(this.http.get<HarvestScheduleResponse>(`${this.base}/harvesting/schedule`, { params }));
  }

  summary(): Promise<HarvestSummary> {
    return firstValueFrom(this.http.get<HarvestSummary>(`${this.base}/harvesting/summary`));
  }
}
