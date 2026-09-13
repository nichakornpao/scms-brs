import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { WeatherForecast } from '../../models/api.models';

@Injectable({ providedIn: 'root' })
export class WeatherService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  forecast(): Promise<WeatherForecast> {
    return firstValueFrom(this.http.get<WeatherForecast>(`${this.base}/weather/forecast`));
  }
}
