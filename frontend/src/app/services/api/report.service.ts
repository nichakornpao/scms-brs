import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FarmerReportItem, SoilAssessmentReportItem } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  farmers(): Promise<FarmerReportItem[]> {
    return firstValueFrom(this.http.get<FarmerReportItem[]>(`${this.base}/reports/farmers`));
  }

  soilAssessments(): Promise<SoilAssessmentReportItem[]> {
    return firstValueFrom(this.http.get<SoilAssessmentReportItem[]>(`${this.base}/reports/soil-assessments`));
  }
}
