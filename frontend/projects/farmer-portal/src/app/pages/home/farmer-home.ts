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
      const res = await this.api.getFarmerOverview(farmerId);
      this.farmer.set(res.farmer || null);
      this.plots.set(res.plots || []);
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
