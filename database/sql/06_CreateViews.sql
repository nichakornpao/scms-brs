/* ============================================================================
   06_CreateViews.sql
   SCMS-BRS — Read-oriented views. These do NOT change or replace any
   backend/server.js endpoint in this phase (that is explicitly out of scope
   for this DATABASE PHASE) — they exist so Phase 3 (API layer) has ready-made,
   tested projections to build the Decision Support Dashboard (PART 2, Level 5)
   and Plot Detail page (PART 9) on top of, without re-deriving the same joins
   in application code.
   Run against SCMS_BRS_DEV, after 05_InsertMasterData.sql.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO

/* ---------------------------------------------------------------------------
   vw_FarmPlotOverview — one row per plot: farmer, latest cultivation cycle,
   latest soil test, latest suitability result. Backbone for the Plot Detail
   page and for the Farmers overview screen.
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_FarmPlotOverview
AS
SELECT
    p.PlotID,
    p.PlotCode,
    p.FarmerID,
    f.QuotaCode,
    f.FullName        AS FarmerName,
    f.ZoneCode,
    f.SectionCode,
    p.Province, p.District, p.Subdistrict, p.Village,
    p.Latitude, p.Longitude, p.DistanceFromFactoryKm,
    p.AreaRai, p.RemainingAreaRai, p.DamagedAreaRai, p.PlotStatus,
    lc.CultivationID   AS LatestCultivationID,
    lc.SeasonYear      AS LatestSeasonYear,
    st.TypeName        AS LatestSugarcaneType,
    v.VarietyName      AS LatestVariety,
    lc.TargetYieldPerRai, lc.TargetTons, lc.PlantingDate, lc.CaneAgeDays,
    soil.TestDate       AS LatestSoilTestDate,
    soil.PH             AS LatestPH,
    soil.OM             AS LatestOM,
    soil.NitrogenN      AS LatestN,
    soil.PhosphorusP    AS LatestP,
    soil.PotassiumK     AS LatestK,
    sa.AssessmentDate    AS LatestSuitabilityDate,
    sa.SuitabilityLevel  AS LatestSuitabilityLevel,
    sa.TotalScore        AS LatestSuitabilityScore
FROM dbo.FARM_PLOTS p
JOIN dbo.FARMERS f ON f.FarmerID = p.FarmerID
OUTER APPLY (
    SELECT TOP 1 c.*
    FROM dbo.CULTIVATIONS c
    WHERE c.PlotID = p.PlotID
    ORDER BY c.SeasonYear DESC, c.CultivationID DESC
) lc
LEFT JOIN dbo.SUGARCANE_TYPES st ON st.SugarcaneTypeID = lc.SugarcaneTypeID
LEFT JOIN dbo.SUGARCANE_VARIETIES v ON v.VarietyID = lc.VarietyID
OUTER APPLY (
    SELECT TOP 1 s.*
    FROM dbo.SOIL_TESTS s
    WHERE s.PlotID = p.PlotID
    ORDER BY s.TestDate DESC, s.SoilTestID DESC
) soil
OUTER APPLY (
    SELECT TOP 1 a.*
    FROM dbo.SUITABILITY_ASSESSMENTS a
    WHERE a.PlotID = p.PlotID
    ORDER BY a.AssessmentDate DESC, a.AssessmentID DESC
) sa;
GO

/* ---------------------------------------------------------------------------
   vw_SuitabilitySummaryByZone — plot counts + area by suitability level,
   grouped by zone. Backs Dashboard KPI "พื้นที่ตาม Suitability Level".
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_SuitabilitySummaryByZone
AS
SELECT
    f.ZoneCode,
    p.Province, p.District,
    COALESCE(sa.SuitabilityLevel, N'Unassessed') AS SuitabilityLevel,
    COUNT(DISTINCT p.PlotID)   AS PlotCount,
    SUM(p.AreaRai)             AS TotalAreaRai
FROM dbo.FARM_PLOTS p
JOIN dbo.FARMERS f ON f.FarmerID = p.FarmerID
OUTER APPLY (
    SELECT TOP 1 a.SuitabilityLevel
    FROM dbo.SUITABILITY_ASSESSMENTS a
    WHERE a.PlotID = p.PlotID
    ORDER BY a.AssessmentDate DESC, a.AssessmentID DESC
) sa
GROUP BY f.ZoneCode, p.Province, p.District, sa.SuitabilityLevel;
GO

/* ---------------------------------------------------------------------------
   vw_YieldSummary — target vs. predicted vs. actual yield per plot.
   Backs Dashboard KPIs "ผลผลิตเป้าหมาย / คาดการณ์ / จริง".
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_YieldSummary
AS
SELECT
    p.PlotID, p.PlotCode, f.ZoneCode,
    lc.SeasonYear,
    lc.TargetTons,
    yp.PredictedTons,
    yh.ActualTons
FROM dbo.FARM_PLOTS p
JOIN dbo.FARMERS f ON f.FarmerID = p.FarmerID
OUTER APPLY (
    SELECT TOP 1 c.* FROM dbo.CULTIVATIONS c
    WHERE c.PlotID = p.PlotID ORDER BY c.SeasonYear DESC, c.CultivationID DESC
) lc
OUTER APPLY (
    SELECT TOP 1 y.PredictedTons FROM dbo.YIELD_PREDICTIONS y
    WHERE y.PlotID = p.PlotID ORDER BY y.PredictionDate DESC, y.PredictionID DESC
) yp
OUTER APPLY (
    SELECT TOP 1 h.ActualTons FROM dbo.YIELD_HISTORY h
    WHERE h.PlotID = p.PlotID ORDER BY h.SeasonYear DESC, h.YieldHistoryID DESC
) yh;
GO

/* ---------------------------------------------------------------------------
   vw_PlotSoilProblems — plots whose latest soil test breaches the S2/S3/N
   thresholds defined in SUITABILITY_RULES (Factor = 'ph' / 'om' / 'phosphorus'
   / 'potassium'). Backs Dashboard "ปัญหาดิน".
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_PlotSoilProblems
AS
SELECT
    p.PlotID, p.PlotCode, f.ZoneCode,
    soil.TestDate, soil.PH, soil.OM, soil.NitrogenN, soil.PhosphorusP, soil.PotassiumK,
    CASE WHEN EXISTS (
        SELECT 1 FROM dbo.SUITABILITY_RULES r
        WHERE r.Factor = N'ph' AND r.Level IN (N'S3', N'N') AND r.Active = 1
          AND soil.PH IS NOT NULL
          AND ((r.MinValue IS NULL OR soil.PH >= r.MinValue) AND (r.MaxValue IS NULL OR soil.PH <= r.MaxValue))
    ) THEN 1 ELSE 0 END AS HasPhProblem,
    CASE WHEN EXISTS (
        SELECT 1 FROM dbo.SUITABILITY_RULES r
        WHERE r.Factor = N'om' AND r.Level IN (N'S3', N'N') AND r.Active = 1
          AND soil.OM IS NOT NULL
          AND ((r.MinValue IS NULL OR soil.OM >= r.MinValue) AND (r.MaxValue IS NULL OR soil.OM <= r.MaxValue))
    ) THEN 1 ELSE 0 END AS HasOmProblem
FROM dbo.FARM_PLOTS p
JOIN dbo.FARMERS f ON f.FarmerID = p.FarmerID
OUTER APPLY (
    SELECT TOP 1 s.* FROM dbo.SOIL_TESTS s
    WHERE s.PlotID = p.PlotID ORDER BY s.TestDate DESC, s.SoilTestID DESC
) soil
WHERE soil.SoilTestID IS NOT NULL;
GO

/* ---------------------------------------------------------------------------
   vw_PlotDiseasePestSummary — latest disease/pest assessment per plot.
   Backs Dashboard "ปัญหาโรค" / "ปัญหาแมลง".
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_PlotDiseasePestSummary
AS
SELECT
    p.PlotID, p.PlotCode, f.ZoneCode,
    d.AssessmentDate  AS LastDiseaseAssessmentDate,
    dis.DiseaseName,
    d.InfectionPct,
    d.ManagementStatus AS DiseaseManagementStatus,
    pe.AssessmentDate  AS LastPestAssessmentDate,
    pst.PestName,
    pe.InfestationPct,
    pe.ParasitismPct,
    pe.ManagementStatus AS PestManagementStatus
FROM dbo.FARM_PLOTS p
JOIN dbo.FARMERS f ON f.FarmerID = p.FarmerID
OUTER APPLY (
    SELECT TOP 1 * FROM dbo.PLOT_DISEASE_ASSESSMENTS x
    WHERE x.PlotID = p.PlotID AND x.HasDisease = 1
    ORDER BY x.AssessmentDate DESC, x.AssessmentID DESC
) d
LEFT JOIN dbo.PLANT_DISEASES dis ON dis.DiseaseID = d.DiseaseID
OUTER APPLY (
    SELECT TOP 1 * FROM dbo.PLOT_PEST_ASSESSMENTS x
    WHERE x.PlotID = p.PlotID AND x.HasPest = 1
    ORDER BY x.AssessmentDate DESC, x.AssessmentID DESC
) pe
LEFT JOIN dbo.PESTS pst ON pst.PestID = pe.PestID;
GO

/* ---------------------------------------------------------------------------
   vw_HarvestingQueue — same shape as the existing GET /api/harvesting/schedule
   query in backend/server.js, rebuilt on the new normalized schema so Phase 3
   can swap the query source without changing the API response shape.
   --------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_HarvestingQueue
AS
SELECT
    p.PlotID,
    p.PlotCode        AS PlotName,
    p.AreaRai,
    lc.TargetTons      AS EstimatedYield,
    f.FullName, f.QuotaCode, f.ZoneCode,
    DATEADD(YEAR, 1, lc.PlantingDate) AS EligibleHarvestDate,
    COALESCE(h.ConfirmedDate, DATEADD(YEAR, 1, lc.PlantingDate)) AS ScheduledDate,
    CASE
        WHEN COALESCE(h.ActualInputTons, 0) > 0 THEN N'Completed'
        WHEN h.ConfirmedDate IS NOT NULL THEN N'In Progress'
        ELSE N'Pending'
    END AS Status
FROM dbo.FARM_PLOTS p
JOIN dbo.FARMERS f ON f.FarmerID = p.FarmerID
OUTER APPLY (
    SELECT TOP 1 c.* FROM dbo.CULTIVATIONS c
    WHERE c.PlotID = p.PlotID ORDER BY c.SeasonYear DESC, c.CultivationID DESC
) lc
OUTER APPLY (
    SELECT TOP 1 hr.ConfirmedDate, hr.ActualInputTons
    FROM dbo.HARVEST_RECORDS hr
    WHERE hr.PlotID = p.PlotID
    ORDER BY hr.ConfirmedDate DESC, hr.HarvestID DESC
) h;
GO

PRINT 'Views created. Proceed with 07_CreateStoredProcedures.sql.';
GO
