import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FarmerApiService } from '../../core/farmer-api.service';

@Component({
  selector: 'fp-harvesting',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './farmer-harvesting.html',
  styleUrl: './farmer-harvesting.scss',
})
export class FarmerHarvesting implements OnInit {
  private api = inject(FarmerApiService);

  summary = signal<any | null>(null);
  rows = signal<any[]>([]);
  isLoading = signal(true);
  error = signal<string | null>(null);

  async ngOnInit() {
    try {
      const [sum, sched] = await Promise.all([
        this.api.getHarvestSummary(),
        this.api.getHarvestSchedule(1, 100),
      ]);
      this.summary.set(sum);
      this.rows.set(sched.data || []);
    } catch {
      this.error.set('ไม่สามารถโหลดข้อมูลคิวเก็บเกี่ยวได้');
    } finally {
      this.isLoading.set(false);
    }
  }

  statusLabel(status: string): string {
    if (status === 'Completed') return 'ตัดเข้าหีบแล้ว';
    if (status === 'In Progress') return 'ยืนยันคิวตัดแล้ว';
    return 'รอคิวเก็บเกี่ยว';
  }
}
