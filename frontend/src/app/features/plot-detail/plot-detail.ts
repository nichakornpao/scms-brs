import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PlotService } from '../../services/api/plot.service';
import { PlotDetailResponse } from '../../models/api.models';

@Component({
  selector: 'app-plot-detail',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './plot-detail.html',
  styleUrl: './plot-detail.scss',
})
export class PlotDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private plotService = inject(PlotService);

  detail = signal<PlotDetailResponse | null>(null);
  isLoading = signal(true);
  error = signal<string | null>(null);
  forbidden = signal(false);

  async ngOnInit() {
    const plotId = Number.parseInt(this.route.snapshot.paramMap.get('plotId') || '', 10);
    if (!Number.isInteger(plotId)) {
      this.error.set('รหัสแปลงไม่ถูกต้อง');
      this.isLoading.set(false);
      return;
    }
    await this.load(plotId);
  }

  async load(plotId: number) {
    this.isLoading.set(true);
    this.error.set(null);
    this.forbidden.set(false);
    try {
      this.detail.set(await this.plotService.detail(plotId));
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) {
        this.forbidden.set(true);
      } else if (err instanceof HttpErrorResponse && err.status === 404) {
        this.error.set('ไม่พบแปลงนี้ในระบบ');
      } else {
        this.error.set('ไม่สามารถโหลดข้อมูลแปลงได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  back() {
    this.router.navigate(['/farmers']);
  }
}
