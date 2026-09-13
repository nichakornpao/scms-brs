import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SoilManagement, SoilTest } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class SoilService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  latestTest(plotId: number): Promise<SoilTest | null> {
    return firstValueFrom(this.http.get<SoilTest | null>(`${this.base}/plots/${plotId}/soil`));
  }

  testHistory(plotId: number): Promise<SoilTest[]> {
    return firstValueFrom(this.http.get<SoilTest[]>(`${this.base}/plots/${plotId}/soil/history`));
  }

  management(plotId: number): Promise<SoilManagement[]> {
    return firstValueFrom(this.http.get<SoilManagement[]>(`${this.base}/plots/${plotId}/soil-management`));
  }
}
