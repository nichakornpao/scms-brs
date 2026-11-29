import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ImportPreviewRow {
  rowNumber: number;
  quota_code: string;
  full_name: string;
  plot_code: string;
  area_rai: number;
  zone_code: string;
  subdistrict: string;
  district: string;
  variety_name: string;
  target_tons: number;
  season_year: string;
  isValid: boolean;
  issues?: string | null;
}

export interface ImportPreviewResponse {
  sheets: string[];
  activeSheet: string;
  totalRows: number;
  previewRows: ImportPreviewRow[];
  validation: {
    validCount: number;
    invalidCount: number;
    uniqueFarmers: number;
    uniquePlots: number;
    totalAreaRai: number;
  };
}

export interface ImportExecuteResponse {
  success: boolean;
  batchId: string;
  filename: string;
  totalRows: number;
  insertedFarmers: number;
  updatedFarmers: number;
  insertedPlots: number;
  updatedPlots: number;
  upsertedCultivations: number;
  message: string;
}

export interface ImportHistoryItem {
  import_id: number;
  batch_id: string;
  file_name: string;
  file_size: number;
  total_rows: number;
  inserted_farmers: number;
  updated_farmers: number;
  inserted_plots: number;
  updated_plots: number;
  upserted_cultivations: number;
  imported_by: string;
  status: string;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class ImportService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  preview(payload: { base64: string; sheetName?: string }): Promise<ImportPreviewResponse> {
    return firstValueFrom(this.http.post<ImportPreviewResponse>(`${this.base}/import/preview`, payload));
  }

  execute(payload: {
    base64: string;
    filename: string;
    sheetName?: string;
    mode: string;
    defaultSeasonYear: string;
  }): Promise<ImportExecuteResponse> {
    return firstValueFrom(this.http.post<ImportExecuteResponse>(`${this.base}/import/execute`, payload));
  }

  getHistory(): Promise<ImportHistoryItem[]> {
    return firstValueFrom(this.http.get<ImportHistoryItem[]>(`${this.base}/import/history`));
  }

  downloadTemplateUrl(format: 'xlsx' | 'csv' = 'xlsx'): string {
    return `${this.base}/import/template?format=${format}`;
  }

  async downloadTemplateFile(format: 'xlsx' | 'csv' = 'xlsx'): Promise<void> {
    const blob = await firstValueFrom(
      this.http.get(`${this.base}/import/template?format=${format}`, {
        responseType: 'blob'
      })
    );
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCMS_BRS_Batch_Import_Template.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }
}
