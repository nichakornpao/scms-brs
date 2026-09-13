import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class CultivationService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  forPlot(plotId: number): Promise<any[]> {
    return firstValueFrom(this.http.get<any[]>(`${this.base}/plots/${plotId}/cultivations`));
  }

  get(cultivationId: number): Promise<any> {
    return firstValueFrom(this.http.get<any>(`${this.base}/cultivations/${cultivationId}`));
  }
}
