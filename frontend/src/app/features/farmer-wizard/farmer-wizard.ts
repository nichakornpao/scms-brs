import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { FarmerService } from '../../services/api/farmer.service';
import { SuitabilityService } from '../../services/api/suitability.service';
import { FarmerQuotaResult, FarmerWizardPlot, RecommendationCalculateResult } from '../../models/api.models';

interface WizardPlot extends FarmerWizardPlot {
  selected?: boolean;
}

@Component({
  selector: 'app-farmer-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './farmer-wizard.html',
  styleUrls: ['./farmer-wizard.scss']
})
export class FarmerWizard {
  private farmerService = inject(FarmerService);
  private suitabilityService = inject(SuitabilityService);

  currentStep = signal<number>(1);

  // Step 1: Farmer Info
  quotaCode = signal<string>('');
  farmer = signal<FarmerQuotaResult | null>(null);
  isLoadingFarmer = signal<boolean>(false);
  farmerError = signal<string>('');

  // Step 2: Plots
  plots = signal<WizardPlot[]>([]);
  isLoadingPlots = signal<boolean>(false);

  // Step 3: Soil Data — these are form defaults for user-entered lab/field
  // values, NOT figures sourced from the Excel dataset (which has no soil
  // chemistry columns at all).
  soilData = signal({
    ph_value: 6.5,
    organic_matter: 2.5,
    nitrogen: 20,
    phosphorus: 15,
    potassium: 30
  });

  // Step 4: Analysis
  recommendation = signal<RecommendationCalculateResult | null>(null);
  isLoadingAnalysis = signal<boolean>(false);

  // Computed
  selectedPlot = signal<WizardPlot | null>(null);

  selectQuickQuota(code: string) {
    this.quotaCode.set(code);
    this.searchFarmer();
  }

  async searchFarmer() {
    if (!this.quotaCode()) return;
    this.isLoadingFarmer.set(true);
    this.farmerError.set('');

    try {
      this.farmer.set(await this.farmerService.byQuotaCode(this.quotaCode()));
    } catch (err) {
      this.farmerError.set(err instanceof HttpErrorResponse && err.status === 404
        ? 'ไม่พบข้อมูลเกษตรกรตามรหัสโควตานี้'
        : 'ไม่สามารถค้นหาข้อมูลเกษตรกรได้ กรุณาลองใหม่อีกครั้ง');
      this.farmer.set(null);
    } finally {
      this.isLoadingFarmer.set(false);
    }
  }

  async loadPlots() {
    const f = this.farmer();
    if (!f) return;
    this.isLoadingPlots.set(true);
    try {
      const data = await this.farmerService.plotsForFarmer(f.FarmerID);
      this.plots.set(data.map((p) => ({ ...p, selected: false })));
    } catch (err) {
      console.error(err);
      this.plots.set([]);
    } finally {
      this.isLoadingPlots.set(false);
    }
  }

  selectPlot(plot: WizardPlot) {
    const current = this.plots();
    current.forEach(p => p.selected = false);
    plot.selected = true;
    this.plots.set([...current]);
    this.selectedPlot.set(plot);
  }

  async calculateRecommendation() {
    const plot = this.selectedPlot();
    if (!plot) return;
    this.isLoadingAnalysis.set(true);

    try {
      this.recommendation.set(await this.suitabilityService.calculate({
        plot_id: plot.PlotID,
        ...this.soilData(),
      }));
    } catch (err) {
      console.error(err);
      this.recommendation.set(null);
    } finally {
      this.isLoadingAnalysis.set(false);
    }
  }

  nextStep() {
    if (this.currentStep() === 1 && this.farmer()) {
      this.loadPlots();
      this.currentStep.update(s => s + 1);
    } else if (this.currentStep() === 2 && this.selectedPlot()) {
      this.currentStep.update(s => s + 1);
    } else if (this.currentStep() === 3) {
      this.calculateRecommendation();
      this.currentStep.update(s => s + 1);
    }
  }

  prevStep() {
    if (this.currentStep() > 1) {
      this.currentStep.update(s => s - 1);
    }
  }

  resetWizard() {
    this.currentStep.set(1);
    this.quotaCode.set('');
    this.farmer.set(null);
    this.plots.set([]);
    this.selectedPlot.set(null);
    this.recommendation.set(null);
  }
}
