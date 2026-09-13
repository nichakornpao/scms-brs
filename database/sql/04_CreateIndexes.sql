/* ============================================================================
   04_CreateIndexes.sql
   SCMS-BRS — Nonclustered indexes to support the query patterns already used
   by backend/server.js (search, filters, joins) plus the new suitability /
   dashboard queries planned for later phases.
   Run against SCMS_BRS_DEV, after 03_CreateConstraints.sql.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

-- FARMERS: search box hits quota_code / full_name (server.js GET /api/farmers)
CREATE NONCLUSTERED INDEX IX_FARMERS_FullName   ON dbo.FARMERS (FullName);
CREATE NONCLUSTERED INDEX IX_FARMERS_ZoneCode   ON dbo.FARMERS (ZoneCode) INCLUDE (SectionCode, RouteNo);
GO

-- FARM_PLOTS: FK lookups, map bounding-box scan, zone/type filters
CREATE NONCLUSTERED INDEX IX_FARM_PLOTS_FarmerID ON dbo.FARM_PLOTS (FarmerID);
CREATE NONCLUSTERED INDEX IX_FARM_PLOTS_LatLng   ON dbo.FARM_PLOTS (Latitude, Longitude) INCLUDE (AreaRai, PlotStatus);
CREATE NONCLUSTERED INDEX IX_FARM_PLOTS_District ON dbo.FARM_PLOTS (Province, District, Subdistrict);
GO

-- CULTIVATIONS: latest-season lookups per plot, type/variety filters (dashboard)
CREATE NONCLUSTERED INDEX IX_CULTIVATIONS_PlotID_SeasonYear ON dbo.CULTIVATIONS (PlotID, SeasonYear DESC);
CREATE NONCLUSTERED INDEX IX_CULTIVATIONS_SugarcaneTypeID   ON dbo.CULTIVATIONS (SugarcaneTypeID);
CREATE NONCLUSTERED INDEX IX_CULTIVATIONS_VarietyID         ON dbo.CULTIVATIONS (VarietyID);
GO

-- SOIL_TESTS: most-recent-test-per-plot lookups feed the suitability engine
CREATE NONCLUSTERED INDEX IX_SOIL_TESTS_PlotID_TestDate ON dbo.SOIL_TESTS (PlotID, TestDate DESC);
GO

CREATE NONCLUSTERED INDEX IX_SOIL_MANAGEMENT_PlotID ON dbo.SOIL_MANAGEMENT (PlotID);
GO

-- FERTILIZER_APPLICATIONS: per-plot fertilizer history, per-fertilizer usage reports
CREATE NONCLUSTERED INDEX IX_FERTILIZER_APPLICATIONS_PlotID      ON dbo.FERTILIZER_APPLICATIONS (PlotID, ApplicationDate DESC);
CREATE NONCLUSTERED INDEX IX_FERTILIZER_APPLICATIONS_FertilizerID ON dbo.FERTILIZER_APPLICATIONS (FertilizerID);
GO

CREATE NONCLUSTERED INDEX IX_PLOT_DISEASE_ASSESSMENTS_PlotID ON dbo.PLOT_DISEASE_ASSESSMENTS (PlotID, AssessmentDate DESC);
CREATE NONCLUSTERED INDEX IX_PLOT_DISEASE_ASSESSMENTS_DiseaseID ON dbo.PLOT_DISEASE_ASSESSMENTS (DiseaseID);
CREATE NONCLUSTERED INDEX IX_PLOT_PEST_ASSESSMENTS_PlotID ON dbo.PLOT_PEST_ASSESSMENTS (PlotID, AssessmentDate DESC);
CREATE NONCLUSTERED INDEX IX_PLOT_PEST_ASSESSMENTS_PestID ON dbo.PLOT_PEST_ASSESSMENTS (PestID);
GO

-- HARVEST_RECORDS: harvesting queue / schedule query (server.js GET /api/harvesting/schedule)
CREATE NONCLUSTERED INDEX IX_HARVEST_RECORDS_PlotID ON dbo.HARVEST_RECORDS (PlotID);
CREATE NONCLUSTERED INDEX IX_HARVEST_RECORDS_ConfirmedDate ON dbo.HARVEST_RECORDS (ConfirmedDate);
GO

CREATE NONCLUSTERED INDEX IX_YIELD_HISTORY_PlotID ON dbo.YIELD_HISTORY (PlotID, SeasonYear DESC);
CREATE NONCLUSTERED INDEX IX_YIELD_PREDICTIONS_PlotID ON dbo.YIELD_PREDICTIONS (PlotID, PredictionDate DESC);
GO

-- SUITABILITY_ASSESSMENTS: latest-assessment-per-plot + dashboard breakdown by level
CREATE NONCLUSTERED INDEX IX_SUITABILITY_ASSESSMENTS_PlotID ON dbo.SUITABILITY_ASSESSMENTS (PlotID, AssessmentDate DESC);
CREATE NONCLUSTERED INDEX IX_SUITABILITY_ASSESSMENTS_Level  ON dbo.SUITABILITY_ASSESSMENTS (SuitabilityLevel);
GO

CREATE NONCLUSTERED INDEX IX_RECOMMENDATIONS_AssessmentID ON dbo.RECOMMENDATIONS (SuitabilityAssessmentID);
CREATE NONCLUSTERED INDEX IX_RECOMMENDATIONS_Status        ON dbo.RECOMMENDATIONS (Status);
GO

CREATE NONCLUSTERED INDEX IX_ACTIVITIES_PlotID     ON dbo.ACTIVITIES (PlotID);
CREATE NONCLUSTERED INDEX IX_CROP_LOSSES_PlotID    ON dbo.CROP_LOSSES (PlotID);
CREATE NONCLUSTERED INDEX IX_PLOT_FINANCIALS_PlotID ON dbo.PLOT_FINANCIALS (PlotID);
GO

-- SUITABILITY_RULES: engine reads active rules per factor
CREATE NONCLUSTERED INDEX IX_SUITABILITY_RULES_Factor_Active ON dbo.SUITABILITY_RULES (Factor, Active) INCLUDE (Operator, MinValue, MaxValue, Score, Level, Priority);
GO

-- Staging: speed up validation/transform scans
CREATE NONCLUSTERED INDEX IX_stg_SugarcaneRaw_PlotCode  ON dbo.stg_SugarcaneRaw (PlotCodeIntech);
CREATE NONCLUSTERED INDEX IX_stg_SugarcaneRaw_QuotaCode ON dbo.stg_SugarcaneRaw (QuotaCodeRaw);
CREATE NONCLUSTERED INDEX IX_stg_SugarcaneRaw_IsValid   ON dbo.stg_SugarcaneRaw (IsValid, ProcessedAt);
GO

PRINT 'Indexes created. Proceed with 05_InsertMasterData.sql.';
GO
