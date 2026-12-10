import { Component, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { FarmerService } from '../../services/api/farmer.service';
import { SuitabilityService } from '../../services/api/suitability.service';
import { SoilService, BuriramSoilSeries } from '../../services/api/soil.service';
import { FarmerQuotaResult, FarmerWizardPlot, RecommendationCalculateResult, SoilTest } from '../../models/api.models';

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
  private soilService = inject(SoilService);

  currentStep = signal<number>(1);

  // Step 1: Farmer Info
  quotaCode = signal<string>('');
  farmer = signal<FarmerQuotaResult | null>(null);
  isLoadingFarmer = signal<boolean>(false);
  farmerError = signal<string>('');

  // Step 2: Plots (Multi-select enabled)
  plots = signal<WizardPlot[]>([]);
  isLoadingPlots = signal<boolean>(false);

  // Step 3: Soil Data
  soilData = signal<{
    ph_value: number | null;
    organic_matter: number | null;
    nitrogen: number | null;
    phosphorus: number | null;
    potassium: number | null;
  }>({
    ph_value: null,
    organic_matter: null,
    nitrogen: null,
    phosphorus: null,
    potassium: null
  });

  existingSoilTest = signal<SoilTest | null>(null);
  isLoadingSoil = signal<boolean>(false);

  // Buriram Soil Series (LDD Reference System)
  soilSeriesList = signal<BuriramSoilSeries[]>([]);
  suggestedSeriesId = signal<string>('Suk');
  matchedSoilSeries = signal<BuriramSoilSeries | null>(null);
  soilLocationLabel = signal<string>('');
  appliedSeries = signal<BuriramSoilSeries | null>(null);

  // Step 4: Analysis
  recommendation = signal<RecommendationCalculateResult | null>(null);
  isLoadingAnalysis = signal<boolean>(false);

  // Computed
  selectedPlots = computed(() => this.plots().filter(p => p.selected));
  selectedPlot = computed(() => this.selectedPlots()[0] || null);
  totalSelectedArea = computed(() => {
    const sum = this.selectedPlots().reduce((acc, p) => acc + (p.AreaRai || 0), 0);
    return Math.round(sum * 100) / 100;
  });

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

  togglePlot(plot: WizardPlot) {
    const current = this.plots();
    const target = current.find(p => p.PlotID === plot.PlotID);
    if (target) {
      target.selected = !target.selected;
      this.plots.set([...current]);
    }
  }

  selectAllPlots(select: boolean) {
    const current = this.plots();
    current.forEach(p => p.selected = select);
    this.plots.set([...current]);
  }

  async loadSoilForSelectedPlots() {
    const selected = this.selectedPlots();
    if (selected.length === 0) return;

    this.isLoadingSoil.set(true);
    this.existingSoilTest.set(null);
    this.appliedSeries.set(null);

    const primaryPlot = selected[0];
    const district = primaryPlot?.District || '';
    const subdistrict = primaryPlot?.Subdistrict || '';

    // 1. Fetch official Buriram Soil Series list & smart suggestion for this subdistrict/district
    try {
      const seriesRes = await this.soilService.getBuriramSeries(district, subdistrict);
      this.soilSeriesList.set(seriesRes.seriesList || []);
      this.suggestedSeriesId.set(seriesRes.suggestedId || 'Suk');
      this.matchedSoilSeries.set(seriesRes.matchedSeries || seriesRes.seriesList?.[0] || null);
      this.soilLocationLabel.set(seriesRes.locationLabel || 'จังหวัดบุรีรัมย์');
    } catch (e) {
      console.warn('Could not load Buriram Soil Series:', e);
    }

    // 2. If single plot selected, check if real lab soil test exists in database
    if (selected.length === 1) {
      try {
        const test = await this.soilService.latestTest(primaryPlot.PlotID);
        if (test && (test.PH !== null || test.OM !== null)) {
          this.existingSoilTest.set(test);
          this.soilData.set({
            ph_value: test.PH,
            organic_matter: test.OM,
            nitrogen: test.NitrogenN,
            phosphorus: test.PhosphorusP,
            potassium: test.PotassiumK
          });
          this.isLoadingSoil.set(false);
          return;
        }
      } catch (err) {
        console.warn('Could not fetch existing soil test for plot:', err);
      }
    }

    // 3. Default: Auto-apply matched Buriram Soil Series so the form is ready immediately
    const matched = this.matchedSoilSeries();
    if (matched) {
      this.applySoilSeries(matched);
    } else {
      this.soilData.set({
        ph_value: null,
        organic_matter: null,
        nitrogen: null,
        phosphorus: null,
        potassium: null
      });
    }
    this.isLoadingSoil.set(false);
  }

  applySoilSeries(series: BuriramSoilSeries) {
    this.appliedSeries.set(series);
    this.existingSoilTest.set(null);
    this.soilData.set({
      ph_value: series.defaults.ph_value,
      organic_matter: series.defaults.organic_matter,
      nitrogen: series.defaults.nitrogen,
      phosphorus: series.defaults.phosphorus,
      potassium: series.defaults.potassium
    });
  }

  clearSoilInputs() {
    this.appliedSeries.set(null);
    this.soilData.set({
      ph_value: null,
      organic_matter: null,
      nitrogen: null,
      phosphorus: null,
      potassium: null
    });
  }

  async calculateRecommendation() {
    const selected = this.selectedPlots();
    if (selected.length === 0) return;
    this.isLoadingAnalysis.set(true);

    let source = 'Farmer Wizard Manual Entry';
    if (this.existingSoilTest()) {
      source = String(this.existingSoilTest()?.Source || 'Lab Test Record').slice(0, 50);
    } else if (this.appliedSeries()) {
      source = `LDD: ${this.appliedSeries()?.seriesName || ''}`.slice(0, 50);
    }

    try {
      this.recommendation.set(await this.suitabilityService.calculate({
        plot_id: selected[0].PlotID,
        plot_ids: selected.map(p => p.PlotID),
        ...this.soilData(),
        source
      }));
    } catch (err) {
      console.error(err);
      this.recommendation.set(null);
    } finally {
      this.isLoadingAnalysis.set(false);
    }
  }

  async nextStep() {
    if (this.currentStep() === 1 && this.farmer()) {
      await this.loadPlots();
      this.currentStep.update(s => s + 1);
    } else if (this.currentStep() === 2 && this.selectedPlots().length > 0) {
      await this.loadSoilForSelectedPlots();
      this.currentStep.update(s => s + 1);
    } else if (this.currentStep() === 3) {
      await this.calculateRecommendation();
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
    this.existingSoilTest.set(null);
    this.appliedSeries.set(null);
    this.recommendation.set(null);
  }
}
