import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { FarmerService } from '../../services/api/farmer.service';
import { FarmerListItem, FarmerOverview } from '../../models/api.models';

@Component({
  imports: [CommonModule, FormsModule, RouterLink],
  selector: 'app-farmers',
  styleUrl: './farmers.scss',
  templateUrl: './farmers.html',
  standalone: true,
})
export class Farmers implements OnInit {
  private farmerService = inject(FarmerService);
  private route = inject(ActivatedRoute);

  readonly pageSize = 25;
  farmers = signal<FarmerListItem[]>([]);
  zones = signal<string[]>([]);
  caneTypes = signal<string[]>([]);
  total = signal(0);
  page = signal(1);
  isLoading = signal(true);
  error = signal<string | null>(null);
  selectedFarmer = signal<FarmerOverview | null>(null);
  isDetailLoading = signal(false);
  search = '';
  selectedZone = '';
  selectedCaneType = '';
  private fetchRequestToken = 0;

  async ngOnInit() {
    this.route.queryParamMap.subscribe(params => {
      const q = params.get('q');
      const zone = params.get('zone');
      if (q) this.search = q;
      if (zone) this.selectedZone = zone;
    });
    await Promise.all([this.fetchFilters(), this.fetchFarmers()]);
  }

  get totalPages() {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  get listedArea() {
    return this.farmers().reduce((sum, farmer) => sum + Number(farmer.TotalAreaRai || 0), 0);
  }

  get listedPlots() {
    return this.farmers().reduce((sum, farmer) => sum + Number(farmer.PlotCount || 0), 0);
  }

  async fetchFilters() {
    try {
      const data = await this.farmerService.filters();
      this.zones.set(data.zones || []);
      this.caneTypes.set(data.caneTypes || []);
    } catch {
      // The list remains usable even when optional filter values cannot be loaded.
    }
  }

  async fetchFarmers(resetPage = false) {
    if (resetPage) this.page.set(1);
    // Phase 15 fix: guard against out-of-order responses — a slower request
    // for a filter/page the user already changed away from could otherwise
    // resolve after a newer one and overwrite the list with stale rows.
    const requestToken = ++this.fetchRequestToken;
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const data = await this.farmerService.list({
        page: this.page(),
        pageSize: this.pageSize,
        search: this.search.trim() || undefined,
        zone: this.selectedZone || undefined,
        caneType: this.selectedCaneType || undefined,
      });
      if (requestToken !== this.fetchRequestToken) return;
      this.farmers.set(data.data || []);
      this.total.set(Number(data.total || 0));
    } catch (err) {
      if (requestToken !== this.fetchRequestToken) return;
      this.error.set(this.describeError(err, 'ไม่สามารถดึงข้อมูลเกษตรกรได้'));
    } finally {
      if (requestToken === this.fetchRequestToken) this.isLoading.set(false);
    }
  }

  changePage(nextPage: number) {
    if (nextPage < 1 || nextPage > this.totalPages || nextPage === this.page()) return;
    this.page.set(nextPage);
    this.fetchFarmers();
  }

  resetFilters() {
    this.search = '';
    this.selectedZone = '';
    this.selectedCaneType = '';
    this.fetchFarmers(true);
  }

  async openFarmer(farmer: FarmerListItem) {
    this.isDetailLoading.set(true);
    this.selectedFarmer.set(null);
    try {
      this.selectedFarmer.set(await this.farmerService.overview(farmer.FarmerID));
    } catch (err) {
      this.error.set(this.describeError(err, 'ไม่สามารถโหลดรายละเอียดเกษตรกรได้'));
    } finally {
      this.isDetailLoading.set(false);
    }
  }

  closeDetail() {
    this.selectedFarmer.set(null);
  }

  private describeError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 404) return 'ไม่พบข้อมูลที่ร้องขอ';
      if (err.status === 0) return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้';
    }
    return fallback;
  }
}
