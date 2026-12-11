import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FarmerAuthService } from '../../core/farmer-auth.service';
import { FarmerApiService } from '../../core/farmer-api.service';

@Component({
  selector: 'fp-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './farmer-home.html',
  styleUrl: './farmer-home.scss',
})
export class FarmerHome implements OnInit {
  private auth = inject(FarmerAuthService);
  private api = inject(FarmerApiService);

  farmer = signal<any | null>(null);
  plots = signal<any[]>([]);
  myRequisitions = signal<any[]>([]);
  isLoading = signal(true);
  error = signal<string | null>(null);
  searchTerm = signal('');

  filteredPlots = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const list = this.plots();
    if (!q) return list;
    return list.filter((p) =>
      String(p.PlotCode || '').toLowerCase().includes(q) ||
      String(p.Subdistrict || '').toLowerCase().includes(q) ||
      String(p.District || '').toLowerCase().includes(q) ||
      String(p.VarietyName || '').toLowerCase().includes(q) ||
      String(p.CaneTypeName || '').toLowerCase().includes(q)
    );
  });

  totals = computed(() => {
    const list = this.plots();
    return {
      plotCount: list.length,
      totalArea: list.reduce((s, p) => s + Number(p.AreaRai || 0), 0),
      targetTons: list.reduce((s, p) => s + Number(p.TargetTons || 0), 0),
      actualTons: list.reduce((s, p) => s + Number(p.ActualInputTons || p.ConfirmedTons || 0), 0),
      subsidyApproved: list.reduce((s, p) => s + Number(p.SubsidyApproved || 0), 0),
      recordedMaterialCost: list.reduce(
        (s, p) =>
          s +
          Number(p.ChemFertCost || 0) +
          Number(p.OrgFertCost || 0) +
          Number(p.DolomiteCost || 0) +
          Number(p.PesticideCost || 0),
        0
      ),
    };
  });

  budgetSummary = computed(() => {
    const reqs = this.myRequisitions();
    const activeReqs = reqs.filter((r) => r.Status !== 'REJECTED');
    const pendingCount = reqs.filter((r) => r.Status === 'PENDING').length;
    const approvedCount = reqs.filter((r) => r.Status === 'APPROVED').length;
    const pickedUpCount = reqs.filter((r) => r.Status === 'PICKED_UP').length;

    let awaitingPickupBaht = 0;
    let pickedUpBaht = 0;

    for (const r of activeReqs) {
      const amt = Number(r.TotalApprovedAmount || 0);
      if (r.Status === 'PICKED_UP') pickedUpBaht += amt;
      else if (r.Status === 'APPROVED') awaitingPickupBaht += amt;
    }

    const totalConfirmedBaht = Math.round(awaitingPickupBaht + pickedUpBaht);

    return {
      totalRequests: activeReqs.length,
      pendingCount,
      approvedCount,
      pickedUpCount,
      awaitingPickupBaht: Math.round(awaitingPickupBaht),
      pickedUpBaht: Math.round(pickedUpBaht),
      displayTotal: totalConfirmedBaht,
    };
  });

  async ngOnInit() {
    const farmerId = this.auth.currentUser()?.farmerId;
    if (!farmerId) {
      this.error.set('ไม่พบรหัสเกษตรกรที่ผูกกับบัญชีนี้ กรุณาติดต่อเจ้าหน้าที่ BRR');
      this.isLoading.set(false);
      return;
    }

    try {
      const [res, reqs] = await Promise.all([
        this.api.getFarmerOverview(farmerId),
        this.api.getMyRequisitions().catch(() => []),
      ]);
      this.farmer.set(res.farmer || null);
      this.plots.set(res.plots || []);
      this.myRequisitions.set(reqs || []);
    } catch {
      this.error.set('ไม่สามารถโหลดข้อมูลแปลงอ้อยของคุณได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      this.isLoading.set(false);
    }
  }

  formatCitizenId(id: string | null | undefined): string {
    if (!id) return '-';
    const d = String(id).replace(/\D/g, '');
    if (d.length !== 13) return id;
    return `${d.slice(0, 1)}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d.slice(12)}`;
  }
}
