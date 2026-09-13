import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Pest, PestAssessment } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class PestService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  list(): Promise<Pest[]> {
    return firstValueFrom(this.http.get<Pest[]>(`${this.base}/pests`));
  }

  assessmentsForPlot(plotId: number): Promise<PestAssessment[]> {
    return firstValueFrom(this.http.get<PestAssessment[]>(`${this.base}/plots/${plotId}/pests`));
  }
}
