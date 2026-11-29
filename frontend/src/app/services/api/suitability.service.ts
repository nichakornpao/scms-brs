import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RecommendationCalculateResult } from '../../models/api.models';

export interface RecommendationCalculateInput {
  plot_id?: number;
  plot_ids?: number[];
  ph_value?: number | null;
  organic_matter?: number | null;
  nitrogen?: number | null;
  phosphorus?: number | null;
  potassium?: number | null;
  source?: string;
}

@Injectable({ providedIn: 'root' })
export class SuitabilityService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  calculate(input: RecommendationCalculateInput): Promise<RecommendationCalculateResult> {
    return firstValueFrom(this.http.post<RecommendationCalculateResult>(`${this.base}/recommendation/calculate`, input));
  }

  forPlot(plotId: number): Promise<{ assessment: any; recommendations: any[] } | null> {
    return firstValueFrom(this.http.get<{ assessment: any; recommendations: any[] } | null>(`${this.base}/plots/${plotId}/suitability`));
  }
}
