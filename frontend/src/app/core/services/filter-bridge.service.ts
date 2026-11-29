import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export interface PlotFilterCriteria {
  suitability?: 'S1' | 'S2' | 'S3' | 'N' | 'UNASSESSED';
  riskType?: 'DISEASE' | 'PEST' | 'DROUGHT' | 'ALL';
  zone?: string;
  seasonYear?: string;
  searchTerm?: string;
  minCcs?: number;
  urgency?: 'URGENT' | 'NORMAL' | 'WAIT';
}

@Injectable({ providedIn: 'root' })
export class FilterBridgeService {
  private router = inject(Router);

  /**
   * Current active filter state as an Angular Signal.
   * Target components (Farmers, Harvesting, Map) can bind directly to this
   * or read router queryParams on init.
   */
  readonly activeCriteria = signal<PlotFilterCriteria>({});

  /**
   * Drill-down from Dashboard/Reports into Farmer & Plot Hub
   */
  navigateToPlotsWithFilter(filter: PlotFilterCriteria) {
    this.activeCriteria.set(filter);
    const queryParams: Record<string, string | number> = {};
    if (filter.suitability) queryParams['suitability'] = filter.suitability;
    if (filter.riskType) queryParams['risk'] = filter.riskType;
    if (filter.zone) queryParams['zone'] = filter.zone;
    if (filter.seasonYear) queryParams['season'] = filter.seasonYear;
    if (filter.searchTerm) queryParams['q'] = filter.searchTerm;

    return this.router.navigate(['/farmers'], { queryParams });
  }

  /**
   * Drill-down from Dashboard Peak CCS card directly into Harvesting queue
   */
  navigateToHarvestingWithFilter(filter: { urgency?: 'URGENT' | 'NORMAL' | 'WAIT'; minCcs?: number; zone?: string }) {
    const queryParams: Record<string, string | number> = {};
    if (filter.urgency) queryParams['urgency'] = filter.urgency;
    if (filter.minCcs !== undefined) queryParams['minCcs'] = filter.minCcs;
    if (filter.zone) queryParams['zone'] = filter.zone;

    return this.router.navigate(['/harvesting'], { queryParams });
  }

  /**
   * Drill-down from anywhere into Map GIS view centered on a specific plot/zone
   */
  navigateToMapWithPlot(plotId: number, zone?: string) {
    const queryParams: Record<string, string | number> = { plotId };
    if (zone) queryParams['zone'] = zone;
    return this.router.navigate(['/map'], { queryParams });
  }

  /**
   * Reset / clear current active filter
   */
  clearCriteria() {
    this.activeCriteria.set({});
  }
}
