import { Component, signal, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { WeatherService } from '../../services/api/weather.service';
import { WeatherForecast } from '../../models/api.models';

@Component({
  imports: [CommonModule],
  selector: 'app-weather',
  styleUrl: './weather.scss',
  templateUrl: './weather.html',
  standalone: true
})
export class Weather implements OnInit {
  private weatherService = inject(WeatherService);

  weather = signal<WeatherForecast | null>(null);
  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);

  async ngOnInit() {
    await this.fetchWeather();
  }

  async fetchWeather() {
    this.isLoading.set(true);
    this.error.set(null);
    try {
      this.weather.set(await this.weatherService.forecast());
    } catch (err) {
      this.error.set(err instanceof HttpErrorResponse
        ? `ไม่สามารถโหลดข้อมูลสภาพอากาศได้ (HTTP ${err.status})`
        : 'ไม่สามารถโหลดข้อมูลสภาพอากาศได้');
    } finally {
      this.isLoading.set(false);
    }
  }

  getWeatherIcon(condition: string): string {
    switch(condition) {
      case 'Sunny': return '☀️';
      case 'Cloudy': return '☁️';
      case 'Rainy': return '🌧️';
      case 'Partly Cloudy': return '⛅';
      default: return '🌤️';
    }
  }
}
