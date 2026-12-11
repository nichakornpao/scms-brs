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

    let reqEstimatedBaht = 0;
    let totalItemLines = 0;

    for (const r of activeReqs) {
      const items = Array.isArray(r.Items) ? r.Items : [];
      totalItemLines += items.length;
      for (const it of items) {
        reqEstimatedBaht += this.estimateItemCost(it);
      }
    }

    const fin = this.totals();
    const combinedTotal = Math.round(reqEstimatedBaht + fin.recordedMaterialCost);

    return {
      totalRequests: activeReqs.length,
      totalItemLines,
      pendingCount,
      approvedCount,
      pickedUpCount,
      reqEstimatedBaht: Math.round(reqEstimatedBaht),
      recordedMaterialCost: Math.round(fin.recordedMaterialCost),
      subsidyApproved: Math.round(fin.subsidyApproved),
      displayTotal: combinedTotal > 0 ? combinedTotal : Math.round(fin.subsidyApproved),
    };
  });

  private estimateItemCost(item: any): number {
    const name = String(item?.name || '').toLowerCase();
    const unit = String(item?.unit || '').toLowerCase();
    const qtyNum = Number.parseFloat(String(item?.qty ?? '0').replace(/,/g, ''));
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) return 0;

    // Unit costs aligned with backend/utils/soil/costs.js (BRR defaults)
    if (name.includes('ปูน') || name.includes('โดโลไมต์')) {
      if (unit.includes('ตัน')) return qtyNum * 3000;
      if (unit.includes('กระสอบ')) return qtyNum * 150;
      return qtyNum * 3; // บาท/กก.
    }
    if (name.includes('ปุ๋ยคอก') || name.includes('ปุ๋ยหมัก') || name.includes('ขี้เค้ก') || name.includes('กากตะกอน') || name.includes('อินทรีย์')) {
      if (unit.includes('ตัน')) return qtyNum * 1500;
      if (unit.includes('กระสอบ')) return qtyNum * 75;
      return qtyNum * 1.5; // บาท/กก.
    }
    if (name.includes('ยิปซัม')) {
      if (unit.includes('ตัน')) return qtyNum * 4000;
      if (unit.includes('กระสอบ')) return qtyNum * 200;
      return qtyNum * 4;
    }
    if (name.includes('0-46-0') || name.includes('16-20-0') || name.includes('รองพื้น') || name.includes('ฟอสเฟต')) {
      if (unit.includes('ตัน')) return qtyNum * 22000;
      if (unit.includes('กก') || unit.includes('กิโล')) return qtyNum * 22;
      return qtyNum * 1100; // กระสอบ 50 กก.
    }
    // General / Potash / Sugarcane chemical fertilizer
    if (unit.includes('ตัน')) return qtyNum * 20000;
    if (unit.includes('กก') || unit.includes('กิโล')) return qtyNum * 20;
    return qtyNum * 1000; // กระสอบ 50 กก.
  }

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
