import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ReportService } from '../../services/api/report.service';
import { DashboardService } from '../../services/api/dashboard.service';
import {
  SoilAssessmentReportItem,
  FarmerReportItem,
  ZoneYield,
  EsgReportResponse,
  EsgPlotReportItem,
  GreenCaneCertificate
} from '../../models/api.models';

type ReportTab = 'soil' | 'farmers' | 'yield' | 'esg';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reports.html',
  styleUrls: ['./reports.scss']
})
export class Reports implements OnInit {
  private reportService = inject(ReportService);
  private dashboardService = inject(DashboardService);
  private router = inject(Router);

  activeTab = signal<ReportTab>('soil');

  // Soil / Suitability report
  assessments = signal<SoilAssessmentReportItem[]>([]);
  filteredAssessments = signal<SoilAssessmentReportItem[]>([]);
  stats = signal({ s1: 0, s2: 0, s3: 0, n: 0, total: 0 });
  searchTerm = '';

  // Farmers report (real data from GET /api/reports/farmers, top 100 by area)
  farmerReport = signal<FarmerReportItem[]>([]);

  // Yield-by-zone report (real data, reused from the Dashboard's own endpoint)
  zoneYield = signal<ZoneYield[]>([]);

  // ESG & R&D Carbon Hub
  esgData = signal<EsgReportResponse | null>(null);
  filteredEsgPlots = signal<EsgPlotReportItem[]>([]);
  esgSearchTerm = '';
  selectedCertificate = signal<GreenCaneCertificate | null>(null);
  isCertLoading = signal<boolean>(false);

  isLoading = signal(true);
  error = signal<string | null>(null);

  ngOnInit() {
    this.fetchReportsData();
  }

  async fetchReportsData() {
    this.isLoading.set(true);
    this.error.set(null);
    try {
      const [soil, farmers, zones, esg] = await Promise.all([
        this.reportService.soilAssessments(),
        this.reportService.farmers(),
        this.dashboardService.zoneYield(),
        this.reportService.esgSummary()
      ]);
      this.assessments.set(soil);
      this.filteredAssessments.set(soil);
      this.calculateStats(soil);
      this.farmerReport.set(farmers);
      this.zoneYield.set(zones);
      this.esgData.set(esg);
      this.filteredEsgPlots.set(esg.plots || []);
    } catch (err) {
      console.error('Failed to fetch reports data', err);
      this.error.set('ไม่สามารถโหลดรายงานได้');
    } finally {
      this.isLoading.set(false);
    }
  }

  setTab(tab: ReportTab) {
    this.activeTab.set(tab);
  }

  calculateStats(data: SoilAssessmentReportItem[]) {
    const stats = { s1: 0, s2: 0, s3: 0, n: 0, total: data.length };
    data.forEach(item => {
      const cls = item.suitability_class;
      if (cls === 'S1') stats.s1++;
      else if (cls === 'S2') stats.s2++;
      else if (cls === 'S3') stats.s3++;
      else if (cls === 'N') stats.n++;
    });
    this.stats.set(stats);
  }

  filterData() {
    if (!this.searchTerm) {
      this.filteredAssessments.set(this.assessments());
      return;
    }
    const term = this.searchTerm.toLowerCase();
    this.filteredAssessments.set(this.assessments().filter(a =>
      a.farmer_id?.toString().includes(term) ||
      a.plot_id?.toString().includes(term) ||
      a.suitability_class?.toLowerCase().includes(term)
    ));
  }

  filterEsgPlots() {
    const esg = this.esgData();
    if (!esg || !esg.plots) return;
    if (!this.esgSearchTerm) {
      this.filteredEsgPlots.set(esg.plots);
      return;
    }
    const term = this.esgSearchTerm.toLowerCase();
    this.filteredEsgPlots.set(esg.plots.filter(p =>
      p.full_name?.toLowerCase().includes(term) ||
      p.quota_code?.toLowerCase().includes(term) ||
      p.plot_code?.toLowerCase().includes(term) ||
      p.variety?.toLowerCase().includes(term) ||
      p.zone_code?.toLowerCase().includes(term)
    ));
  }

  async openCertificate(plotId: number) {
    this.isCertLoading.set(true);
    try {
      const cert = await this.reportService.getCertificate(plotId);
      this.selectedCertificate.set(cert);
    } catch (err) {
      console.error('Failed to load certificate', err);
      alert('ไม่สามารถโหลดข้อมูลใบรับรองได้');
    } finally {
      this.isCertLoading.set(false);
    }
  }

  closeCertificate() {
    this.selectedCertificate.set(null);
  }

  printCertificate() {
    window.print();
  }

  viewPlot(plotId: number) {
    this.router.navigate(['/plots', plotId]);
  }
}
