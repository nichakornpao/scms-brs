import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { YieldPrediction } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class YieldService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  predict(plotId: number): Promise<YieldPrediction> {
    return firstValueFrom(this.http.post<YieldPrediction>(`${this.base}/yield/predict`, { plotId }));
  }

  history(plotId: number): Promise<any[]> {
    return firstValueFrom(this.http.get<any[]>(`${this.base}/plots/${plotId}/yield-predictions`));
  }
}
