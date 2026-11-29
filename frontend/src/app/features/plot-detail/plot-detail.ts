import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PlotService } from '../../services/api/plot.service';
import { PlotDetailResponse } from '../../models/api.models';

@Component({
  selector: 'app-plot-detail',
  standalone: true,
  imports: [CommonModule, RouterModule],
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
  fromSource = signal<string>('harvesting');

  backLabel = computed(() => {
    const from = this.fromSource();
    if (from === 'farmers') return 'กลับสู่ทะเบียนเกษตรกร';
    if (from === 'reports') return 'กลับสู่หน้ารายงาน';
    if (from === 'map') return 'กลับสู่แผนที่แปลง GIS';
    return 'กลับสู่แผนการเก็บเกี่ยว';
  });

  // Real metrics derived strictly from GET /api/plots/:plot_id (no fabricated values)
  summary = computed(() => {
    const d = this.detail();
    if (!d || !d.plot) return null;

    const latestHarvest = d.harvests[0] || null;
    const latestYield = d.yieldHistory[0] || null;
    const latestPrediction = d.yieldPredictions[0] || null;
    const latestSoil = d.soilTests[0] || null;
    const latestSuitability = d.suitabilityAssessments[0] || null;
    const latestFinancial = d.financials[0] || null;
    const activeDiseases = d.diseases.filter((item) => item.HasDisease);
    const activePests = d.pests.filter((item) => item.HasPest);

    const ccsVal = latestHarvest?.CcsValue ?? latestYield?.CcsValue ?? null;
    const actualTons = latestHarvest?.ActualInputTons ?? latestHarvest?.ConfirmedTons ?? latestYield?.ActualTons ?? null;
    const targetTons = d.cultivation?.TargetTons ?? null;
    const targetYieldPerRai = d.cultivation?.TargetYieldPerRai ?? null;

    return {
      latestHarvest,
      latestYield,
      latestPrediction,
      latestSoil,
      latestSuitability,
      latestFinancial,
      activeDiseases,
      activePests,
      ccsVal,
      actualTons,
      targetTons,
      targetYieldPerRai,
    };
  });

  async ngOnInit() {
    const from = this.route.snapshot.queryParamMap.get('from') || 'harvesting';
    this.fromSource.set(from);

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
    const from = this.fromSource();
    if (from === 'farmers') {
      this.router.navigate(['/farmers']);
    } else if (from === 'reports') {
      this.router.navigate(['/reports']);
    } else if (from === 'map') {
      this.router.navigate(['/map']);
    } else {
      this.router.navigate(['/harvesting']);
    }
  }
}
