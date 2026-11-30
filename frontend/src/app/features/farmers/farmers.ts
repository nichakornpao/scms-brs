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
  districts = signal<string[]>([]);
  subdistricts = signal<string[]>([]);
  caneTypes = signal<string[]>([]);
  total = signal(0);
  page = signal(1);
  isLoading = signal(true);
  error = signal<string | null>(null);
  selectedFarmer = signal<FarmerOverview | null>(null);
  isDetailLoading = signal(false);
  search = '';
  selectedZone = '';
  selectedDistrict = '';
  selectedSubdistrict = '';
  selectedCaneType = '';
  private fetchRequestToken = 0;

  async ngOnInit() {
    this.route.queryParamMap.subscribe(params => {
      const q = params.get('q');
      const zone = params.get('zone');
      const district = params.get('district');
      const subdistrict = params.get('subdistrict');
      if (q) this.search = q;
      if (zone) this.selectedZone = zone;
      if (district) this.selectedDistrict = district;
      if (subdistrict) this.selectedSubdistrict = subdistrict;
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
      const data = await this.farmerService.filters({
        zone: this.selectedZone || undefined,
        district: this.selectedDistrict || undefined,
        subdistrict: this.selectedSubdistrict || undefined,
      });
      if (!this.selectedZone) this.zones.set(data.zones || []);
      this.districts.set(data.districts || []);
      this.subdistricts.set(data.subdistricts || []);
      this.caneTypes.set(data.caneTypes || []);
    } catch {
      // The list remains usable even when optional filter values cannot be loaded.
    }
  }

  async onFilterCascade(level: 'zone' | 'district') {
    if (level === 'zone') {
      this.selectedDistrict = '';
      this.selectedSubdistrict = '';
    } else if (level === 'district') {
      this.selectedSubdistrict = '';
    }
    await this.fetchFilters();
    this.fetchFarmers(true);
  }

  async fetchFarmers(resetPage = false) {
    if (resetPage) this.page.set(1);
    // Guard against out-of-order responses
    const requestToken = ++this.fetchRequestToken;
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const data = await this.farmerService.list({
        page: this.page(),
        pageSize: this.pageSize,
        search: this.search.trim() || undefined,
        zone: this.selectedZone || undefined,
        district: this.selectedDistrict || undefined,
        subdistrict: this.selectedSubdistrict || undefined,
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

  async resetFilters() {
    this.search = '';
    this.selectedZone = '';
    this.selectedDistrict = '';
    this.selectedSubdistrict = '';
    this.selectedCaneType = '';
    await this.fetchFilters();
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
