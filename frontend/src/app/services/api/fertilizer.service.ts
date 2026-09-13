import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Fertilizer, FertilizerApplication } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class FertilizerService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  list(): Promise<Fertilizer[]> {
    return firstValueFrom(this.http.get<Fertilizer[]>(`${this.base}/fertilizers`));
  }

  applicationsForPlot(plotId: number): Promise<FertilizerApplication[]> {
    return firstValueFrom(this.http.get<FertilizerApplication[]>(`${this.base}/plots/${plotId}/fertilizers`));
  }
}
