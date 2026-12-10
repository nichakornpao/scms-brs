import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FarmerApiService } from '../../core/farmer-api.service';
import { toFriendlySoilAdvice } from '../../core/farmer-soil-guide';

@Component({
  selector: 'fp-plot-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './farmer-plot-detail.html',
  styleUrl: './farmer-plot-detail.scss',
})
export class FarmerPlotDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(FarmerApiService);

  detail = signal<any | null>(null);
  isLoading = signal(true);
  error = signal<string | null>(null);

  friendlyAdvice(type: string, text?: string) {
    return toFriendlySoilAdvice(type, text);
  }

  async ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('plotId'));
    if (!Number.isInteger(id)) {
      this.error.set('ไม่พบรหัสแปลงอ้อยที่ต้องการ');
      this.isLoading.set(false);
      return;
    }

    try {
      const data = await this.api.getPlotDetail(id);
      this.detail.set(data);
    } catch (err: any) {
      if (err?.status === 403) {
        this.error.set('คุณไม่มีสิทธิ์ดูข้อมูลแปลงของเกษตรกรท่านอื่น');
      } else {
        this.error.set('ไม่สามารถโหลดข้อมูลรายละเอียดแปลงได้');
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
