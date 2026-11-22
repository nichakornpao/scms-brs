/**
 * TypeScript interfaces matching the REAL, verified response shapes of the
 * Phase 4 Express API (backend/routes/*.js) against SCMS_BRS_DEV — not
 * assumed, not the DB column names themselves. Field casing intentionally
 * follows whatever each endpoint actually returns (some routes alias to
 * snake_case, some return raw PascalCase column names — a known Phase 4
 * inconsistency, not something Phase 5 is scoped to fix).
 */

// ── Farmers ────────────────────────────────────────────────────────────
export interface FarmerListItem {
  FarmerID: number;
  QuotaCode: string;
  FullName: string;
  ZoneCode: string;
  SectionCode: string;
  RouteNo: number;
  PlotCount: number;
  TotalAreaRai: number;
  TargetTons: number;
  ActualTons: number;
  CaneTypes: string | null;
  Varieties: string | null;
  TotalCount: number;
}

export interface FarmersResponse {
  data: FarmerListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface FarmerFilters {
  zones: string[];
  districts: string[];
  subdistricts: string[];
  caneTypes: string[];
}

export interface FarmerQuotaResult {
  FarmerID: number;
  QuotaCode: string;
  FullName: string;
  ZoneCode: string;
  SectionCode: string;
  NosCode: string | null;
  TotalAreaRai: number;
}

export interface FarmerOverviewPlot {
  PlotID: number;
  PlotCode: string;
  PlotStatus: string | null;
  AreaRai: number | null;
  RemainingAreaRai: number | null;
  DamagedAreaRai: number | null;
  Ownership: string | null;
  Latitude: number | null;
  Longitude: number | null;
  DistanceFromFactoryKm: number | null;
  Village: string | null;
  Subdistrict: string | null;
  District: string | null;
  Province: string | null;
  SeasonYear: string | null;
  PlantingDate: string | null;
  CaneAgeDays: number | null;
  TargetYieldPerRai: number | null;
  TargetTons: number | null;
  GerminationPct: number | null;
  IsGradeA: boolean | null;
  CaneTypeName: string | null;
  VarietyName: string | null;
  OrganicFertilizerType: string | null;
  OrganicFertilizerRate: number | null;
  DolomiteApplied: string | null;
  DolomiteRate: number | null;
  ActualInputTons: number | null;
  FreshCaneTons: number | null;
  BurntCaneTons: number | null;
  CcsValue: number | null;
  ConfirmedTons: number | null;
  SubsidyApproved: number | null;
  RentApproved: number | null;
  ChemFertCost: number | null;
  OrgFertCost: number | null;
  PesticideCost: number | null;
  DolomiteCost: number | null;
  EquipmentCost: number | null;
}

export interface FarmerOverview {
  farmer: {
    FarmerID: number;
    QuotaCode: string;
    FullName: string;
    ZoneCode: string;
    SectionCode: string;
    RouteNo: number;
    NosCode: string | null;
    NosFarmerCode: string | null;
    TotalAreaRai: number;
  };
  plots: FarmerOverviewPlot[];
}

export interface FarmerWizardPlot {
  PlotID: number;
  PlotCode: string;
  PlotStatus: string | null;
  AreaRai: number | null;
  DistanceFromFactoryKm: number | null;
  SeasonYear: string | null;
  PlantingDate: string | null;
  CaneAgeDays: number | null;
  CaneTypeName: string | null;
  VarietyName: string | null;
  ActualTons: number | null;
  CcsValue: number | null;
}

// ── Map ────────────────────────────────────────────────────────────────
export interface MapPlot {
  plot_id: number;
  plot_code: string;
  lat: number;
  lng: number;
  area_rai: number;
  plot_status: string;
  cane_type: string;
  cane_type_name: string;
  variety_name: string;
  season_year: string;
  target_tons: number;
  actual_tons: number;
  full_name: string;
  quota_code: string;
  zone_code: string;
  section_code: string;
}

export interface MapPlotsResponse {
  data: MapPlot[];
  total: number;
  capped: boolean;
}

// ── Dashboard ──────────────────────────────────────────────────────────
export interface SuitabilityCounts {
  S1: number;
  S2: number;
  S3: number;
  N: number;
  no_assessment: number;
}

export interface DashboardStats {
  total_plots: number;
  total_farmers: number;
  total_area: number;
  total_yield: number;
  suitability_counts: SuitabilityCounts;
}

export interface ZoneYield {
  name: string;
  area: number;
  yield: number;
  avgYield: number;
}

export interface ProblemsSummary {
  total_plots: number;
  plots_with_disease: number;
  plots_with_pest: number;
  plots_with_crop_loss: number;
  plots_with_soil_test: number;
  plots_at_risk: number;
}

export interface YieldTrendPoint {
  season_year: string;
  actual_tons: number;
  plot_count: number;
  target_tons: number | null;
}

export interface DashboardFilters {
  years: string[];
  provinces: string[];
  districts: string[];
  subdistricts: string[];
  zones: string[];
  sections: string[];
  suitabilityLevels: string[];
}

export interface DashboardQueryParams {
  year?: string;
  province?: string;
  district?: string;
  subdistrict?: string;
  zone?: string;
  section?: string;
  suitability?: string;
}

// ── Harvesting ─────────────────────────────────────────────────────────
export interface HarvestScheduleItem {
  plot_id: number;
  plot_name: string;
  area_rai: number;
  estimated_yield: number;
  cut_group: string | null;
  full_name: string;
  quota_code: string;
  zone_code: string;
  eligible_harvest_date: string | null;
  scheduled_date: string | null;
  start_cutting_date: string | null;
  finish_cutting_date: string | null;
  actual_tons: number | null;
  status: 'Pending' | 'In Progress' | 'Completed';
  predicted_ccs?: number;
  ccs_status?: string;
  optimal_window?: string;
  dispatch_priority?: 'เร่งด่วน' | 'ปกติ' | 'รอระยะ';
}

export interface HarvestSummary {
  peakPlotsCount: number;
  avgPredictedCcs: number;
  optimalTonsReady: number;
  freshCaneRatioPct: number;
  totalScheduledPlots: number;
}

export interface HarvestScheduleResponse {
  data: HarvestScheduleItem[];
  page: number;
  pageSize: number;
  total: number;
}

// ── Reports ────────────────────────────────────────────────────────────
export interface FarmerReportItem {
  quota_code: string;
  full_name: string;
  zone_code: string;
  total_area_rai: number;
  plot_count: number;
}

export interface SoilAssessmentReportItem {
  assessment_id: number;
  plot_id: number;
  farmer_id: number;
  ph_value: number | null;
  organic_matter: number | null;
  phosphorus: number | null;
  potassium: number | null;
  suitability_score: number | null;
  suitability_class: 'S1' | 'S2' | 'S3' | 'N' | null;
  predicted_yield: number | null;
  predicted_tons: number | null;
  created_at: string;
}

export interface EsgReportSummary {
  totalPlots: number;
  certifiedPlots: number;
  freshCaneRatioPct: number;
  totalSocSequestration: number;
  totalCarbonCreditValueThb: number;
  totalFreshCaneBonusThb: number;
  carbonStandard: string;
}

export interface VarietyDistributionItem {
  variety: string;
  name: string;
  count: number;
  pct: number;
  avgCcs: number;
}

export interface EsgPlotReportItem {
  plot_id: number;
  plot_code: string;
  quota_code: string;
  full_name: string;
  zone_code: string;
  sub_district: string;
  district: string;
  province: string;
  area_rai: number;
  variety: string;
  soil_series: string;
  soc_per_rai: number;
  total_soc_ton: number;
  tver_valuation_thb: number;
  fresh_cane_bonus_thb: number;
  cert_status: 'CERTIFIED' | 'IN_VERIFICATION';
  cert_no: string;
}

export interface EsgReportResponse {
  summary: EsgReportSummary;
  varietyDistribution: VarietyDistributionItem[];
  plots: EsgPlotReportItem[];
}

export interface GreenCaneCertificate {
  cert_no: string;
  issue_date: string;
  farmer: {
    full_name: string;
    quota_code: string;
    zone_code: string;
    mobile_phone: string;
  };
  plot: {
    plot_id: number;
    plot_code: string;
    sub_district: string;
    district: string;
    province: string;
    area_rai: number;
    cane_variety: string;
  };
  soil: {
    soil_series: string;
    ph: number;
    organic_matter_pct: number;
    texture: string;
  };
  esg_metrics: {
    soc_per_rai: number;
    total_soc_ton: number;
    tver_valuation_thb: number;
    fresh_cane_bonus_thb: number;
    pm25_reduction_pct: number;
    carbon_standard: string;
    verification_status: string;
  };
  issuer: {
    company: string;
    parent_group: string;
    department: string;
    signatory: string;
    signatory_title: string;
  };
}

// ── Suitability / Recommendation ──────────────────────────────────────
export interface ImprovementStep {
  order: number;
  group: string;
  title: string;
  why: string;
  how: string;
  qty: string;
  cost: number;
}

export interface RecommendationItem {
  type: string;
  text: string;
  priority: number;
}

export interface RecommendedVariety {
  code: string;
  name: string;
  title: string;
  category: string;
  isRnd: boolean;
  matchScore: number;
  matchLevel: string;
  expectedYield: string;
  expectedCcs: string;
  droughtTolerance: string;
  strengths: string[];
  managementAdvice: string;
  reasons: string[];
}

export interface EsgCarbonResult {
  isGreenCaneEligible: boolean;
  certificationName: string;
  carbonSequestrationPerRai: number;
  totalCarbonSequestrationTons: number;
  carbonCreditPricePerTon: number;
  estimatedCarbonCreditValueBaht: number;
  greenCaneBonusPerTon: number;
  estimatedGreenCaneBonusBaht: number;
  totalEsgBenefitBaht: number;
  pm25ReductionPct: number;
  totalEmissionsAvoidedTons: number;
  sustainabilityHighlights: string[];
}

export interface RecommendationCalculateResult {
  assessment_id: number | null;
  suitability_score: number | null;
  suitability_class: 'S1' | 'S2' | 'S3' | 'N';
  verdict: { plantable: boolean | 'conditional'; headline: string; detail: string };
  limiting_factors: string[];
  total_cost: number;
  improvement_steps: ImprovementStep[];
  recommendations: RecommendationItem[];
  recommended_varieties?: RecommendedVariety[];
  esg_carbon?: EsgCarbonResult;
  insufficientData: boolean;
  reason?: string;
  predicted_yield?: number | null;
  predicted_tons?: number | null;
  predicted_revenue?: number;
  net_profit?: number;
  roi_pct?: number;
  break_even_yield?: number;
  method?: string;
}

// ── Auth ───────────────────────────────────────────────────────────────
export interface LoginResponse {
  token: string;
  user: { userId: number; username: string; fullName: string; role: string; roleName: string };
}

export interface CurrentUser {
  UserID: number;
  Username: string;
  FullName: string;
  Email: string | null;
  RoleCode: string;
  RoleName: string;
}

// ── Admin / User Management (Phase 18) ───────────────────────────────────
export interface ManagedUser {
  UserID: number;
  Username: string;
  FullName: string;
  Email: string | null;
  Phone: string | null;
  IsActive: boolean;
  FarmerID: number | null;
  CreatedAt: string;
  UpdatedAt: string | null;
  RoleID: number;
  RoleCode: string;
  RoleName: string;
}

export interface RoleOption {
  RoleID: number;
  RoleCode: string;
  RoleName: string;
}

// ── Soil / Fertilizer / Disease / Pest (new domains, ready for future UI) ─
export interface SoilTest {
  SoilTestID: number;
  PlotID: number;
  CultivationID: number | null;
  TestDate: string;
  PH: number | null;
  OM: number | null;
  NitrogenN: number | null;
  PhosphorusP: number | null;
  PotassiumK: number | null;
  MoisturePct: number | null;
  SampleDepthCm: number | null;
  Notes: string | null;
  Source: string;
}

export interface SoilManagement {
  SoilManagementID: number;
  PlotID: number;
  UseDryHerbicide: string | null;
  DeepTillageDone: string | null;
  DeepTillageDepthCm: number | null;
  OrganicFertilizerApplied: string | null;
  OrganicFertilizerType: string | null;
  OrganicFertilizerRate: number | null;
  OrganicFertilizerDate: string | null;
  DolomiteApplied: string | null;
  DolomiteRate: number | null;
  DolomiteDate: string | null;
  DrainageManaged: string | null;
  RowSpacingManaged: string | null;
  RowSpacing: string | null;
  EarthingUpDone: string | null;
  StoolSplitDone: string | null;
  StoolSplitFertilizerRate: number | null;
  WeedStatus: string | null;
}

export interface Fertilizer {
  FertilizerID: number;
  FertilizerName: string;
  FertilizerType: 'Chemical' | 'Organic' | 'Dolomite' | 'Other';
  Formula: string | null;
  Unit: string;
  Active: boolean;
}

export interface FertilizerApplication {
  ApplicationID: number;
  PlotID: number;
  RoundNo: number | null;
  ApplicationDate: string | null;
  Rate: number | null;
  Unit: string;
  Notes: string | null;
  FertilizerID: number;
  FertilizerName: string;
  FertilizerType: string;
  Formula: string | null;
}

export interface PlantDisease {
  DiseaseID: number;
  DiseaseName: string;
  Active: boolean;
}

export interface DiseaseAssessment {
  AssessmentID: number;
  PlotID: number;
  AssessmentDate: string | null;
  InfectionPct: number | null;
  ManagementStatus: string | null;
  HasDisease: boolean;
  DiseaseID: number | null;
  DiseaseName: string | null;
}

export interface Pest {
  PestID: number;
  PestName: string;
  Active: boolean;
}

export interface PestAssessment {
  AssessmentID: number;
  PlotID: number;
  AssessmentDate: string | null;
  InfestationPct: number | null;
  ParasitismPct: number | null;
  ManagementStatus: string | null;
  HasPest: boolean;
  PestID: number | null;
  PestName: string | null;
}

// ── Plot Detail (Phase 6) — matches GET /api/plots/:plot_id verbatim ─────
export interface PlotDetailResponse {
  plot: {
    PlotID: number; PlotCode: string; Ownership: string | null;
    Village: string | null; Subdistrict: string | null; District: string | null; Province: string | null;
    Latitude: number | null; Longitude: number | null; DistanceFromFactoryKm: number | null;
    ElevationLevel: number | null; ElevationName: string | null;
    AreaRai: number | null; RemainingAreaRai: number | null; DamagedAreaRai: number | null;
    PlotStatus: string | null;
    farmer: { FarmerID: number; QuotaCode: string; FullName: string; ZoneCode: string; SectionCode: string; RouteNo: number };
  };
  cultivation: {
    CultivationID: number; SeasonYear: string | null; PlantingDate: string | null; CaneAgeDays: number | null;
    TargetYieldPerRai: number | null; TargetTons: number | null; GerminationPct: number | null; IsGradeA: boolean;
    MillingStatus: string | null; SugarcaneTypeName: string | null; VarietyName: string | null;
  } | null;
  soilTests: SoilTest[];
  soilManagement: SoilManagement[];
  fertilizers: FertilizerApplication[];
  diseases: DiseaseAssessment[];
  pests: PestAssessment[];
  harvests: any[];
  yieldHistory: any[];
  yieldPredictions: any[];
  suitabilityAssessments: any[];
  recommendations: any[];
  cropLosses: any[];
  financials: any[];
}

export interface YieldPrediction {
  predictionId?: number;
  notFound?: boolean;
  insufficientData: boolean;
  reason?: string;
  method?: string;
  historySeasonsUsed?: number;
  avgActualTons?: number;
  predictedTons?: number | null;
  predictedYieldPerRai?: number | null;
  targetYieldPerRai?: number | null;
  targetTons?: number | null;
  suitabilityLevel?: string | null;
}

