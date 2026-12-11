import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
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

export interface StaffSuitabilityItem {
  AssessmentID: number;
  PlotID: number;
  PlotCode: string;
  AreaRai: number;
  Subdistrict: string | null;
  District: string | null;
  FarmerID: number;
  FarmerName: string;
  QuotaCode: string;
  ZoneCode: string | null;
  SectionCode: string | null;
  SuitabilityLevel: string;
  TotalScore: number | null;
  AssessmentDate: string;
  CreatedAt: string;
  PH: number | null;
  OM: number | null;
  NitrogenN: number | null;
  PhosphorusP: number | null;
  PotassiumK: number | null;
  SoilSource: string | null;
  PredictedYieldPerRai: number | null;
  PredictedTons: number | null;
  recommendations: { type: string; text: string; priority: number }[];
}

export interface StaffSuitabilityFeedResponse {
  summary: {
    totalAssessments: number;
    uniquePlots: number;
    uniqueFarmers: number;
    goodCount: number;
    needsActionCount: number;
    totalAreaRai: number;
  };
  zones: string[];
  data: StaffSuitabilityItem[];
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

  staffFeed(filters: { search?: string; level?: string; zone?: string; limit?: number } = {}): Promise<StaffSuitabilityFeedResponse> {
    let params = new HttpParams();
    if (filters.search) params = params.set('search', filters.search);
    if (filters.level) params = params.set('level', filters.level);
    if (filters.zone) params = params.set('zone', filters.zone);
    if (filters.limit) params = params.set('limit', String(filters.limit));
    return firstValueFrom(this.http.get<StaffSuitabilityFeedResponse>(`${this.base}/suitability/staff-feed`, { params }));
  }

  deleteAssessment(assessmentId: number): Promise<{ deleted: boolean; assessmentId: number }> {
    return firstValueFrom(this.http.delete<{ deleted: boolean; assessmentId: number }>(`${this.base}/suitability/${assessmentId}`));
  }
}
