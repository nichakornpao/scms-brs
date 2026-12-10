import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { RouterOutlet, RouterModule, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { filter } from 'rxjs/operators';
import { AuthService } from './services/api/auth.service';
import { LoginResponse } from './models/api.models';
import { FilterBridgeService } from './core/services/filter-bridge.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterModule, CommonModule, FormsModule],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App implements OnInit {
  private router = inject(Router);
  private auth = inject(AuthService);
  private filterBridge = inject(FilterBridgeService);

  isLoginPage = signal<boolean>(false);
  currentUser = signal<LoginResponse['user'] | null>(null);
  isSidebarOpen = signal<boolean>(false);
  isSidebarPinned = signal<boolean>(false);
  currentUrl = signal<string>('');
  globalSearchTerm = signal<string>('');

  // Page title / breadcrumb mapping
  pageMeta = computed(() => {
    const url = this.currentUrl();
    if (url.includes('/dashboard')) {
      return { section: 'ภาพรวม & ควบคุม', title: 'Dashboard มอนิเตอร์ไร่อ้อย' };
    }
    if (url.includes('/map')) {
      return { section: 'ภาพรวม & ควบคุม', title: 'แผนที่แปลงอ้อยเชิงพื้นที่ (GIS Map)' };
    }
    if (url.includes('/farmer-wizard')) {
      return { section: 'แปลง & ลูกไร่', title: 'ประเมินความเหมาะสมของดินและคำแนะนำ' };
    }
    if (url.includes('/farmers') || url.includes('/plots')) {
      return { section: 'แปลง & ลูกไร่', title: 'ทะเบียนเกษตรกร & สุขภาพแปลงปลูก' };
    }
    if (url.includes('/import')) {
      return { section: 'แปลง & ลูกไร่', title: 'นำเข้าข้อมูลล็อตใหม่ผ่าน Excel' };
    }
    if (url.includes('/harvesting')) {
      return { section: 'เก็บเกี่ยว & หีบ', title: 'แผนการเก็บเกี่ยวและติดตามเข้าหีบ' };
    }
    if (url.includes('/reports')) {
      return { section: 'เก็บเกี่ยว & หีบ', title: 'รายงานสรุปสำหรับผู้บริหารโรงงาน' };
    }
    if (url.includes('/settings')) {
      return { section: 'ระบบ', title: 'ตั้งค่าระบบและผู้ใช้งาน' };
    }
    return { section: 'ระบบจัดการไร่อ้อย', title: 'SCMS-BRS' };
  });

  ngOnInit() {
    this.currentUser.set(this.auth.getStoredUser());
    this.currentUrl.set(this.router.url);
    this.isLoginPage.set(this.router.url.includes('/login'));

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event: NavigationEnd) => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.isLoginPage.set(event.urlAfterRedirects.includes('/login'));
        this.currentUser.set(this.auth.getStoredUser());
        this.isSidebarOpen.set(false); // Close mobile drawer on navigation
      });
  }

  toggleSidebar() {
    this.isSidebarOpen.update(v => !v);
  }

  closeSidebar() {
    this.isSidebarOpen.set(false);
  }

  toggleSidebarPin() {
    this.isSidebarPinned.update(v => !v);
  }

  onGlobalSearch() {
    const term = this.globalSearchTerm().trim();
    if (!term) return;
    this.filterBridge.navigateToPlotsWithFilter({ searchTerm: term });
  }

  async logout() {
    this.auth.logout();
    this.currentUser.set(null);
    this.isSidebarOpen.set(false);
    await this.router.navigate(['/login'], { replaceUrl: true });
  }
}
