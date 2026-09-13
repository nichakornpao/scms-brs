import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DiseaseAssessment, PlantDisease } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class DiseaseService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  list(): Promise<PlantDisease[]> {
    return firstValueFrom(this.http.get<PlantDisease[]>(`${this.base}/diseases`));
  }

  assessmentsForPlot(plotId: number): Promise<DiseaseAssessment[]> {
    return firstValueFrom(this.http.get<DiseaseAssessment[]>(`${this.base}/plots/${plotId}/diseases`));
  }
}
