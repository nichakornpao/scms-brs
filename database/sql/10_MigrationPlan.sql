/* ============================================================================
   10_MigrationPlan.sql
   SCMS-BRS — Transform validated staging rows (stg_SugarcaneRaw, IsValid = 1)
   into the normalized production tables. Run against SCMS_BRS_DEV, after
   09_DataValidation.sql has stamped IsValid on every staging row.

   SAFETY
   ------
   - This script only INSERTs into the new SCMS_BRS_DEV tables created by
     02_CreateTables.sql. It never touches the existing SCMS_BRS database.
   - It is safe to re-run: every INSERT is guarded by "WHERE NOT EXISTS" or a
     get-or-create pattern, so running it twice does not duplicate rows.
   - Only rows with IsValid = 1 are transformed. Rejected rows stay in
     stg_SugarcaneRaw with their ValidationErrors intact for manual review —
     nothing is silently dropped.

   HOW STAGING GETS POPULATED (not executed by this file)
   --------------------------------------------------------
   This script assumes stg_SugarcaneRaw already has rows in it. Loading it
   from "New Microsoft Excel Worksheet (6).xlsx" is a Phase 3 concern (the
   task explicitly excludes touching backend/database/import.js in this
   DATABASE PHASE), but the intended replacement flow is:
     Excel (xlsx package, already a project dependency)
       -> row-by-row INSERT INTO stg_SugarcaneRaw (all *Raw columns as text,
          NamedFertilizerUsageJson = JSON.stringify of the ~24 branded
          fertilizer-product columns for that row)
     instead of today's database/import.js, which inserts straight into
     production tables with no validation step and DROPs them on every run.

   ALTERNATIVE PATH — migrating data already sitting in the OLD SCMS_BRS
   database (loaded previously by the existing database/import.js) straight
   into the new schema, without re-reading the Excel file, is documented at
   the bottom of this script (PART D) since both databases can live on the
   same SQL Server instance.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

/* ============================================================================
   PART A — CORE ENTITIES
   ============================================================================ */

-- A1. FARMERS — dedupe by QuotaCode, first row wins (matches the Map()
--     dedup behaviour of the existing database/import.js).
INSERT INTO dbo.FARMERS (QuotaCode, FullName, ZoneCode, SectionCode, RouteNo, NosCode, NosFarmerCode, FarmerStatus)
SELECT
    d.QuotaCodeRaw,
    d.FullNameRaw,
    d.ZoneCodeRaw,
    d.SectionCodeRaw,
    TRY_CONVERT(INT, d.RouteNoRaw),
    d.NosCodeRaw,
    d.NosFarmerCodeRaw,
    TRY_CONVERT(INT, d.FarmerStatusRaw)
FROM (
    SELECT s.*, ROW_NUMBER() OVER (PARTITION BY s.QuotaCodeRaw ORDER BY s.StagingID) AS rn
    FROM dbo.stg_SugarcaneRaw s
    WHERE s.IsValid = 1
) d
WHERE d.rn = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.FARMERS f WHERE f.QuotaCode = d.QuotaCodeRaw);
GO

-- A2. FARM_PLOTS — one row per valid staging row. PlotCode is UNIQUE, and the
--     real source data has exactly ONE duplicate plot code (02-0000256433-9003,
--     confirmed by 09_DataValidation.sql A1). A plain NOT EXISTS guard is not
--     enough here — SQL Server evaluates it once against FARM_PLOTS' state
--     BEFORE this statement runs, so both duplicate rows would pass the
--     filter and the statement would abort entirely on the UNIQUE violation
--     (this is exactly what happened on first execution). ROW_NUMBER() below
--     keeps only the FIRST occurrence per PlotCode within the batch itself;
--     the skipped duplicate stays visible in stg_SugarcaneRaw for review —
--     nothing is silently dropped, it is just not the row this run picked.
INSERT INTO dbo.FARM_PLOTS (
    PlotCode, FarmerID, Ownership, Village, Subdistrict, District, Province,
    Latitude, Longitude, DistanceFromFactoryKm, ElevationLevel, ElevationName,
    AreaRai, RemainingAreaRai, DamagedAreaRai, PlotStatus
)
SELECT
    d.PlotCodeIntech, f.FarmerID, d.OwnershipRaw, d.VillageRaw, d.SubdistrictRaw, d.DistrictRaw, d.ProvinceRaw,
    TRY_CONVERT(DECIMAL(9,6), d.LatRaw), TRY_CONVERT(DECIMAL(9,6), d.LongRaw), TRY_CONVERT(DECIMAL(6,2), d.DistanceKmRaw),
    TRY_CONVERT(INT, d.ElevationLevelRaw), d.ElevationNameRaw,
    TRY_CONVERT(DECIMAL(10,2), d.AreaRaiRaw), TRY_CONVERT(DECIMAL(10,2), d.RemainingAreaRaiRaw), TRY_CONVERT(DECIMAL(10,2), d.DamagedAreaRaiRaw),
    d.PlotStatusRaw
FROM (
    SELECT s.*, ROW_NUMBER() OVER (PARTITION BY s.PlotCodeIntech ORDER BY s.StagingID) AS rn
    FROM dbo.stg_SugarcaneRaw s
    WHERE s.IsValid = 1
) d
JOIN dbo.FARMERS f ON f.QuotaCode = d.QuotaCodeRaw
WHERE d.rn = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.FARM_PLOTS p WHERE p.PlotCode = d.PlotCodeIntech);
GO

-- A3. Get-or-create any SUGARCANE_VARIETIES not already in the 17-row seed
--     (05_InsertMasterData.sql only seeded the varieties known at design
--     time — this catches anything new in a later data load).
INSERT INTO dbo.SUGARCANE_VARIETIES (VarietyName)
SELECT DISTINCT LTRIM(RTRIM(s.VarietyNameRaw))
FROM dbo.stg_SugarcaneRaw s
WHERE s.IsValid = 1 AND s.VarietyNameRaw IS NOT NULL AND LTRIM(RTRIM(s.VarietyNameRaw)) <> ''
  AND NOT EXISTS (SELECT 1 FROM dbo.SUGARCANE_VARIETIES v WHERE v.VarietyName = LTRIM(RTRIM(s.VarietyNameRaw)));
GO

-- A4. CULTIVATIONS — one row per FARM_PLOTS row just inserted.
INSERT INTO dbo.CULTIVATIONS (
    PlotID, SeasonYear, SugarcaneTypeID, VarietyID, PlantingDate, CaneAgeDays,
    PlantingDoneFlag, CutGroup, QueueType, GroupLeaderQuotaCode, GroupLeaderName, CareGroup,
    TargetYieldPerRai, TargetTons, GerminationPct, IsGradeA,
    GradeASubsoilBreaking, GradeAOrganic, GradeADolomite, GradeAChemFertilizer, GradeAGermination, GradeAWeedFree, GradeAYield,
    MillingStatus, CutStatusFarmer, CutStatusNss
)
SELECT
    p.PlotID, s.SeasonYearRaw, st.SugarcaneTypeID, v.VarietyID,
    TRY_CONVERT(DATE, s.PlantingDateRaw), TRY_CONVERT(INT, s.CaneAgeDaysRaw),
    s.PlantingDoneRaw, s.CutGroupRaw, s.QueueTypeRaw, s.GroupLeaderQuotaRaw, s.GroupLeaderNameRaw, s.CareGroupRaw,
    TRY_CONVERT(DECIMAL(10,2), s.TargetYieldRaw), TRY_CONVERT(DECIMAL(12,2), s.TargetTonsRaw),
    TRY_CONVERT(DECIMAL(5,2), s.GerminationPctRaw),
    CASE WHEN s.IsGradeARaw = '1' THEN 1 ELSE 0 END,
    CASE WHEN s.GradeASubsoilRaw   = '1' THEN 1 WHEN s.GradeASubsoilRaw   = '0' THEN 0 ELSE NULL END,
    CASE WHEN s.GradeAOrganicRaw   = '1' THEN 1 WHEN s.GradeAOrganicRaw   = '0' THEN 0 ELSE NULL END,
    CASE WHEN s.GradeADolomiteRaw  = '1' THEN 1 WHEN s.GradeADolomiteRaw  = '0' THEN 0 ELSE NULL END,
    CASE WHEN s.GradeAChemFertRaw  = '1' THEN 1 WHEN s.GradeAChemFertRaw  = '0' THEN 0 ELSE NULL END,
    CASE WHEN s.GradeAGerminationRaw = '1' THEN 1 WHEN s.GradeAGerminationRaw = '0' THEN 0 ELSE NULL END,
    CASE WHEN s.GradeAWeedFreeRaw  = '1' THEN 1 WHEN s.GradeAWeedFreeRaw  = '0' THEN 0 ELSE NULL END,
    CASE WHEN s.GradeAYieldRaw     = '1' THEN 1 WHEN s.GradeAYieldRaw     = '0' THEN 0 ELSE NULL END,
    s.MillingStatusRaw, s.CutStatusFarmerRaw, s.CutStatusNssRaw
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
LEFT JOIN dbo.SUGARCANE_TYPES st ON st.TypeCode = s.SugarcaneTypeCodeRaw
LEFT JOIN dbo.SUGARCANE_VARIETIES v ON v.VarietyName = LTRIM(RTRIM(s.VarietyNameRaw))
WHERE s.IsValid = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.CULTIVATIONS c WHERE c.PlotID = p.PlotID AND c.SeasonYear = s.SeasonYearRaw);
GO

/* ============================================================================
   PART B — SOIL MANAGEMENT, FERTILIZER, DISEASE, PEST, CROP LOSS
   ============================================================================ */

-- B1. SOIL_MANAGEMENT — one row per plot.
INSERT INTO dbo.SOIL_MANAGEMENT (
    PlotID, UseDryHerbicide, DeepTillageDone, DeepTillageDepthCm,
    OrganicFertilizerApplied, OrganicFertilizerType, OrganicFertilizerRate, OrganicFertilizerDate,
    DolomiteApplied, DolomiteRate, DolomiteDate,
    DrainageManaged, RowSpacingManaged, RowSpacing, EarthingUpDone, StoolSplitDone, StoolSplitFertilizerRate,
    WeedStatus
)
SELECT
    p.PlotID, s.UseDryHerbicideRaw, s.DeepTillageRaw, TRY_CONVERT(INT, s.DeepTillageDepthRaw),
    s.OrganicAppliedRaw, s.OrganicTypeRaw, TRY_CONVERT(DECIMAL(10,2), s.OrganicRateRaw), TRY_CONVERT(DATE, s.OrganicDateRaw),
    s.DolomiteAppliedRaw, TRY_CONVERT(DECIMAL(10,2), s.DolomiteRateRaw), TRY_CONVERT(DATE, s.DolomiteDateRaw),
    COALESCE(s.DrainageDoneRaw, s.DrainageNoFloodRaw), s.RowSpacingDoneRaw, s.RowSpacingRaw, s.EarthingUpRaw,
    s.StoolSplitDoneRaw, TRY_CONVERT(DECIMAL(10,2), s.StoolSplitFertRateRaw),
    s.WeedStatusRaw
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
WHERE s.IsValid = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.SOIL_MANAGEMENT sm WHERE sm.PlotID = p.PlotID);
GO

-- B2. FERTILIZERS — get-or-create every distinct NPK formula string found in
--     the four "สูตรปุ๋ยรอบ1-4" columns (~150 distinct values in the real
--     data). This is deliberately NOT hand-typed in 05_InsertMasterData.sql
--     (see that file's header comment) — it is generated here, byte-exact,
--     from the real staging data.
INSERT INTO dbo.FERTILIZERS (FertilizerName, FertilizerType, Formula)
SELECT DISTINCT formula, N'Chemical', formula
FROM (
    SELECT Fert1FormulaRaw AS formula FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1
    UNION SELECT Fert2FormulaRaw FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1
    UNION SELECT Fert3FormulaRaw FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1
    UNION SELECT Fert4FormulaRaw FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1
) x
WHERE formula IS NOT NULL AND LTRIM(RTRIM(formula)) <> ''
  AND NOT EXISTS (SELECT 1 FROM dbo.FERTILIZERS ft WHERE ft.FertilizerName = x.formula);
GO

-- B3. FERTILIZER_APPLICATIONS — one row per non-empty round (1-4).
INSERT INTO dbo.FERTILIZER_APPLICATIONS (PlotID, FertilizerID, RoundNo, ApplicationDate, Rate)
SELECT p.PlotID, ft.FertilizerID, r.RoundNo, TRY_CONVERT(DATE, r.ApplicationDateRaw), TRY_CONVERT(DECIMAL(10,2), r.RateRaw)
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
CROSS APPLY (VALUES
    (1, s.Fert1FormulaRaw, s.Fert1DateRaw, s.Fert1RateRaw),
    (2, s.Fert2FormulaRaw, s.Fert2DateRaw, s.Fert2RateRaw),
    (3, s.Fert3FormulaRaw, s.Fert3DateRaw, s.Fert3RateRaw),
    (4, s.Fert4FormulaRaw, s.Fert4DateRaw, s.Fert4RateRaw)
) r(RoundNo, FormulaRaw, ApplicationDateRaw, RateRaw)
JOIN dbo.FERTILIZERS ft ON ft.FertilizerName = r.FormulaRaw
WHERE s.IsValid = 1 AND r.FormulaRaw IS NOT NULL AND LTRIM(RTRIM(r.FormulaRaw)) <> ''
  AND NOT EXISTS (
      SELECT 1 FROM dbo.FERTILIZER_APPLICATIONS fa
      WHERE fa.PlotID = p.PlotID AND fa.FertilizerID = ft.FertilizerID AND fa.RoundNo = r.RoundNo
  );
GO

-- B4. Named/branded fertilizer products — unpivoted from the JSON blob
--     captured per row (see 02_CreateTables.sql, NamedFertilizerUsageJson).
--     Only usages with a non-zero quantity become a FERTILIZER_APPLICATIONS
--     row; the product itself is get-or-created in FERTILIZERS the first
--     time it is seen, using its exact original column header as the name.
-- NOTE: OPENJSON's [key]/[value] columns always come back in
-- Latin1_General_BIN2 collation regardless of the database's collation (a
-- documented SQL Server behavior) — every comparison/join against them
-- needs an explicit COLLATE DATABASE_DEFAULT or SQL Server raises
-- "Cannot resolve the collation conflict" (confirmed by real execution).
INSERT INTO dbo.FERTILIZERS (FertilizerName, FertilizerType)
SELECT DISTINCT j.[key] COLLATE DATABASE_DEFAULT,
       CASE
           WHEN j.[key] COLLATE DATABASE_DEFAULT LIKE N'%โดโลไม%' THEN N'Dolomite'
           WHEN j.[key] COLLATE DATABASE_DEFAULT LIKE N'%อินทรีย์%' THEN N'Organic'
           ELSE N'Chemical'
       END
FROM dbo.stg_SugarcaneRaw s
CROSS APPLY OPENJSON(s.NamedFertilizerUsageJson) j
WHERE s.IsValid = 1 AND s.NamedFertilizerUsageJson IS NOT NULL
  AND TRY_CONVERT(DECIMAL(10,2), j.value) > 0
  AND NOT EXISTS (SELECT 1 FROM dbo.FERTILIZERS ft WHERE ft.FertilizerName = j.[key] COLLATE DATABASE_DEFAULT);
GO

INSERT INTO dbo.FERTILIZER_APPLICATIONS (PlotID, FertilizerID, RoundNo, Rate)
SELECT p.PlotID, ft.FertilizerID, NULL, TRY_CONVERT(DECIMAL(10,2), j.value)
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
CROSS APPLY OPENJSON(s.NamedFertilizerUsageJson) j
JOIN dbo.FERTILIZERS ft ON ft.FertilizerName = j.[key] COLLATE DATABASE_DEFAULT
WHERE s.IsValid = 1 AND s.NamedFertilizerUsageJson IS NOT NULL
  AND TRY_CONVERT(DECIMAL(10,2), j.value) > 0
  AND NOT EXISTS (
      SELECT 1 FROM dbo.FERTILIZER_APPLICATIONS fa
      WHERE fa.PlotID = p.PlotID AND fa.FertilizerID = ft.FertilizerID AND fa.RoundNo IS NULL
  );
GO

-- B5. PLANT_DISEASES — get-or-create anything beyond the 4-row seed.
INSERT INTO dbo.PLANT_DISEASES (DiseaseName)
SELECT DISTINCT name FROM (
    SELECT LTRIM(RTRIM(Disease1Raw)) AS name FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1 AND DiseaseFlagRaw = N'มีโรค'
    UNION SELECT LTRIM(RTRIM(Disease2Raw)) FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1 AND DiseaseFlagRaw = N'มีโรค'
    UNION SELECT LTRIM(RTRIM(Disease3Raw)) FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1 AND DiseaseFlagRaw = N'มีโรค'
) x
WHERE name IS NOT NULL AND name <> ''
  AND NOT EXISTS (SELECT 1 FROM dbo.PLANT_DISEASES d WHERE d.DiseaseName = x.name);
GO

-- B6. PLOT_DISEASE_ASSESSMENTS — unpivot Disease1/2/3. The single
--     %ระบาดโรคพืช (InfectionPct) and จัดการโรคพืช (ManagementStatus) values
--     on the source row apply to the WHOLE row, not to one specific disease
--     — they are duplicated across each disease found on that row. This is
--     a known source-data limitation (see design notes), not a fabrication.
INSERT INTO dbo.PLOT_DISEASE_ASSESSMENTS (PlotID, DiseaseID, InfectionPct, ManagementStatus, HasDisease)
SELECT p.PlotID, d.DiseaseID, TRY_CONVERT(DECIMAL(5,2), s.DiseaseInfectionPctRaw), s.DiseaseManagementRaw, 1
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
CROSS APPLY (VALUES (s.Disease1Raw), (s.Disease2Raw), (s.Disease3Raw)) x(DiseaseNameRaw)
JOIN dbo.PLANT_DISEASES d ON d.DiseaseName = LTRIM(RTRIM(x.DiseaseNameRaw))
WHERE s.IsValid = 1 AND s.DiseaseFlagRaw = N'มีโรค' AND x.DiseaseNameRaw IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM dbo.PLOT_DISEASE_ASSESSMENTS a WHERE a.PlotID = p.PlotID AND a.DiseaseID = d.DiseaseID
  );
GO

-- B7. PESTS — get-or-create anything beyond the 9-row seed ("ไม่มีแมลง" is
--     the "no pest" flag value and is intentionally excluded).
INSERT INTO dbo.PESTS (PestName)
SELECT DISTINCT name FROM (
    SELECT LTRIM(RTRIM(Pest1Raw)) AS name FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1 AND PestFlagRaw = N'มีแมลง'
    UNION SELECT LTRIM(RTRIM(Pest2Raw)) FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1 AND PestFlagRaw = N'มีแมลง'
    UNION SELECT LTRIM(RTRIM(Pest3Raw)) FROM dbo.stg_SugarcaneRaw WHERE IsValid = 1 AND PestFlagRaw = N'มีแมลง'
) x
WHERE name IS NOT NULL AND name <> '' AND name <> N'ไม่มีแมลง'
  AND NOT EXISTS (SELECT 1 FROM dbo.PESTS pe WHERE pe.PestName = x.name);
GO

-- B8. PLOT_PEST_ASSESSMENTS — unpivot Pest1/2/3 (same InfestationPct/
--     ParasitismPct-apply-to-whole-row caveat as B6).
INSERT INTO dbo.PLOT_PEST_ASSESSMENTS (PlotID, PestID, InfestationPct, ParasitismPct, ManagementStatus, HasPest)
SELECT p.PlotID, pe.PestID, TRY_CONVERT(DECIMAL(5,2), s.PestInfestationPctRaw), TRY_CONVERT(DECIMAL(5,2), s.PestParasitismPctRaw), s.PestManagementRaw, 1
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
CROSS APPLY (VALUES (s.Pest1Raw), (s.Pest2Raw), (s.Pest3Raw)) x(PestNameRaw)
JOIN dbo.PESTS pe ON pe.PestName = LTRIM(RTRIM(x.PestNameRaw))
WHERE s.IsValid = 1 AND s.PestFlagRaw = N'มีแมลง' AND x.PestNameRaw IS NOT NULL AND x.PestNameRaw <> N'ไม่มีแมลง'
  AND NOT EXISTS (
      SELECT 1 FROM dbo.PLOT_PEST_ASSESSMENTS a WHERE a.PlotID = p.PlotID AND a.PestID = pe.PestID
  );
GO

-- B9. CROP_LOSSES — normalize crop_loss_id1/2/3 + พื้นที่เสียหาย1/2/3 into
--     rows instead of columns (PART "CROP LOSS" requirement). DamageName is
--     left NULL: the source workbook never carries a text label for these
--     numeric codes (1-7) — see design notes, "data that cannot be imported".
INSERT INTO dbo.CROP_LOSSES (PlotID, CropLossTypeCode, DamageName, DamagedAreaRai, DamagePercentage)
SELECT p.PlotID, TRY_CONVERT(INT, x.CodeRaw), NULL, TRY_CONVERT(DECIMAL(10,2), x.AreaRaw),
       CASE WHEN x.slot = 1 THEN TRY_CONVERT(DECIMAL(5,2), s.DamageQuantityRaw) ELSE NULL END
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
CROSS APPLY (VALUES
    (1, s.CropLossId1Raw, s.DamagedArea1Raw),
    (2, s.CropLossId2Raw, s.DamagedArea2Raw),
    (3, s.CropLossId3Raw, s.DamagedArea3Raw)
) x(slot, CodeRaw, AreaRaw)
WHERE s.IsValid = 1 AND s.DamageFlagRaw = N'มีพื้นที่สูญเสีย' AND x.CodeRaw IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM dbo.CROP_LOSSES cl WHERE cl.PlotID = p.PlotID AND cl.CropLossTypeCode = TRY_CONVERT(INT, x.CodeRaw)
  );
GO

/* ============================================================================
   PART C — HARVEST, YIELD, ACTIVITIES, FINANCIALS
   ============================================================================ */

-- C1. HARVEST_RECORDS — one row per plot, all 3 assessment levels preserved.
INSERT INTO dbo.HARVEST_RECORDS (
    PlotID,
    ManagerAssessmentDate, ManagerAssessmentCode, ManagerAssessedYieldPerRai, ManagerAssessedTons,
    SectionAssessmentDate, SectionAssessmentCode, SectionAssessedYieldPerRai, SectionAssessedTons,
    FarmerAssessmentDate, FarmerAssessmentCode, FarmerAssessedYieldPerRai, FarmerAssessedTons,
    ConfirmedDate, ConfirmedYieldPerRai, ConfirmedTons, ActualInputTons, FreshCaneTons, BurntCaneTons, CcsValue,
    StartCuttingDate, FinishCuttingDate, ActualVarietyCutQty, SeedCaneLossTons,
    KeyedByCode, KeyedByName
)
SELECT
    p.PlotID,
    TRY_CONVERT(DATE, s.MgrAssessDateRaw), s.MgrAssessCodeRaw, TRY_CONVERT(DECIMAL(10,2), s.MgrAssessYieldRaw), TRY_CONVERT(DECIMAL(12,2), s.MgrAssessTonsRaw),
    TRY_CONVERT(DATE, s.SectionAssessDateRaw), s.SectionAssessCodeRaw, TRY_CONVERT(DECIMAL(10,2), s.SectionAssessYieldRaw), TRY_CONVERT(DECIMAL(12,2), s.SectionAssessTonsRaw),
    TRY_CONVERT(DATE, s.FarmerAssessDateRaw), s.FarmerAssessCodeRaw, TRY_CONVERT(DECIMAL(10,2), s.FarmerAssessYieldRaw), TRY_CONVERT(DECIMAL(12,2), s.FarmerAssessTonsRaw),
    TRY_CONVERT(DATE, s.ConfirmedDateRaw), TRY_CONVERT(DECIMAL(10,2), s.ConfirmedYieldRaw), TRY_CONVERT(DECIMAL(12,2), s.ConfirmedTonsRaw),
    TRY_CONVERT(DECIMAL(12,2), s.ActualInputTonsRaw), TRY_CONVERT(DECIMAL(12,2), s.FreshCaneTonsRaw), TRY_CONVERT(DECIMAL(12,2), s.BurntCaneTonsRaw), TRY_CONVERT(DECIMAL(6,2), s.CcsValueRaw),
    -- 6 real rows in the source data have FinishCuttingDate < StartCuttingDate
    -- (both individually valid dates, just logically inconsistent — verified
    -- via 09_DataValidation.sql section A7, e.g. StagingID 23756: start
    -- 2025-12-20, finish 2025-12-19). CK_HARVEST_RECORDS_CuttingDates would
    -- reject the whole batch insert otherwise. Per instruction not to guess
    -- a "corrected" date, BOTH dates are set to NULL for just those rows —
    -- documented as unknown/conflicting rather than fabricated.
    CASE WHEN TRY_CONVERT(DATE, s.FinishCuttingDateRaw) IS NOT NULL AND TRY_CONVERT(DATE, s.StartCuttingDateRaw) IS NOT NULL
              AND TRY_CONVERT(DATE, s.FinishCuttingDateRaw) < TRY_CONVERT(DATE, s.StartCuttingDateRaw)
         THEN NULL ELSE TRY_CONVERT(DATE, s.StartCuttingDateRaw) END,
    CASE WHEN TRY_CONVERT(DATE, s.FinishCuttingDateRaw) IS NOT NULL AND TRY_CONVERT(DATE, s.StartCuttingDateRaw) IS NOT NULL
              AND TRY_CONVERT(DATE, s.FinishCuttingDateRaw) < TRY_CONVERT(DATE, s.StartCuttingDateRaw)
         THEN NULL ELSE TRY_CONVERT(DATE, s.FinishCuttingDateRaw) END,
    TRY_CONVERT(DECIMAL(10,2), s.ActualVarietyCutQtyRaw),  -- numeric, NOT boolean — corrects the import.js bit-cast bug
    TRY_CONVERT(DECIMAL(10,2), s.TonsLossRaw),
    s.ActivityKeyedByCodeRaw, s.ActivityKeyedByNameRaw
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
WHERE s.IsValid = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.HARVEST_RECORDS h WHERE h.PlotID = p.PlotID);
GO

-- C2. YIELD_HISTORY — same trigger condition as the existing
--     database/import.js (actual_input_tons > 0 OR ccs_value > 0).
INSERT INTO dbo.YIELD_HISTORY (PlotID, SeasonYear, ActualTons, CcsValue)
SELECT p.PlotID, c.SeasonYear, h.ActualInputTons, h.CcsValue
FROM dbo.FARM_PLOTS p
JOIN dbo.HARVEST_RECORDS h ON h.PlotID = p.PlotID
LEFT JOIN dbo.CULTIVATIONS c ON c.PlotID = p.PlotID
WHERE (h.ActualInputTons > 0 OR h.CcsValue > 0)
  AND NOT EXISTS (SELECT 1 FROM dbo.YIELD_HISTORY y WHERE y.PlotID = p.PlotID);
GO

-- C3. ACTIVITIES
INSERT INTO dbo.ACTIVITIES (PlotID, SourceActivityId, Itid, CreatedByCode, CreatedByName, SourceCreatedAt, SourceUpdatedAt)
SELECT p.PlotID, s.ActivityIdRaw, s.ItidRaw, s.ActivityKeyedByCodeRaw, s.ActivityKeyedByNameRaw,
       TRY_CONVERT(DATETIME2(0), s.ActivityCreatedAtRaw), TRY_CONVERT(DATETIME2(0), s.ActivityUpdatedAtRaw)
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
WHERE s.IsValid = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.ACTIVITIES a WHERE a.PlotID = p.PlotID AND a.SourceActivityId = s.ActivityIdRaw);
GO

-- C4. PLOT_FINANCIALS
INSERT INTO dbo.PLOT_FINANCIALS (PlotID, SubsidyApproved, RentApproved, ChemFertCost, OrgFertCost, PesticideCost, DolomiteCost, EquipmentCost)
SELECT p.PlotID,
       TRY_CONVERT(DECIMAL(12,2), s.SubsidyApprovedRaw), TRY_CONVERT(DECIMAL(12,2), s.RentApprovedRaw),
       TRY_CONVERT(DECIMAL(12,2), s.ChemFertCostRaw), TRY_CONVERT(DECIMAL(12,2), s.OrgFertCostRaw),
       TRY_CONVERT(DECIMAL(12,2), s.PesticideCostRaw), TRY_CONVERT(DECIMAL(12,2), s.DolomiteCostRaw), TRY_CONVERT(DECIMAL(12,2), s.EquipmentCostRaw)
FROM dbo.stg_SugarcaneRaw s
JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
WHERE s.IsValid = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.PLOT_FINANCIALS pf WHERE pf.PlotID = p.PlotID);
GO

-- C5. Refresh FARMERS.TotalAreaRai from the plots just loaded.
EXEC dbo.usp_RecalculateFarmerTotalArea;
GO

PRINT 'Migration from staging complete.';
SELECT 'FARMERS' AS TableName, COUNT(*) AS Rows FROM dbo.FARMERS
UNION ALL SELECT 'FARM_PLOTS', COUNT(*) FROM dbo.FARM_PLOTS
UNION ALL SELECT 'CULTIVATIONS', COUNT(*) FROM dbo.CULTIVATIONS
UNION ALL SELECT 'FERTILIZER_APPLICATIONS', COUNT(*) FROM dbo.FERTILIZER_APPLICATIONS
UNION ALL SELECT 'PLOT_DISEASE_ASSESSMENTS', COUNT(*) FROM dbo.PLOT_DISEASE_ASSESSMENTS
UNION ALL SELECT 'PLOT_PEST_ASSESSMENTS', COUNT(*) FROM dbo.PLOT_PEST_ASSESSMENTS
UNION ALL SELECT 'CROP_LOSSES', COUNT(*) FROM dbo.CROP_LOSSES
UNION ALL SELECT 'HARVEST_RECORDS', COUNT(*) FROM dbo.HARVEST_RECORDS
UNION ALL SELECT 'YIELD_HISTORY', COUNT(*) FROM dbo.YIELD_HISTORY;
GO

/* ============================================================================
   PART D — ALTERNATIVE: migrating from the OLD SCMS_BRS database instead of
   re-reading Excel (only relevant if SCMS_BRS already has data loaded by the
   CURRENT database/import.js). NOT executed automatically — uncomment and
   adapt if this path is chosen instead of Part A-C above.

   Old table -> New table column mapping (for reference — see the full
   design notes for the complete list):
     SCMS_BRS.dbo.FARMERS.quota_code        -> SCMS_BRS_DEV.dbo.FARMERS.QuotaCode
     SCMS_BRS.dbo.FARM_PLOTS.plot_code      -> SCMS_BRS_DEV.dbo.FARM_PLOTS.PlotCode
     SCMS_BRS.dbo.FARM_PLOTS.distance_km    -> SCMS_BRS_DEV.dbo.FARM_PLOTS.DistanceFromFactoryKm
     SCMS_BRS.dbo.FIELD_ACTIVITIES.*        -> split across SOIL_MANAGEMENT / FERTILIZER_APPLICATIONS /
                                                PLOT_DISEASE_ASSESSMENTS / PLOT_PEST_ASSESSMENTS / CROP_LOSSES
     SCMS_BRS.dbo.HARVEST_RECORDS.*         -> SCMS_BRS_DEV.dbo.HARVEST_RECORDS.* (direct rename, see notes)
     SCMS_BRS.dbo.PLOT_FINANCIALS.*         -> SCMS_BRS_DEV.dbo.PLOT_FINANCIALS.* (direct rename)
   Requires both databases on the same instance (true today: both use the
   same local SQL Server) so a three-part name (SCMS_BRS.dbo.FARMERS) works
   without a linked server.
   ============================================================================ */
-- INSERT INTO dbo.FARMERS (QuotaCode, FullName, ZoneCode, SectionCode, RouteNo, NosCode, NosFarmerCode, FarmerStatus, TotalAreaRai)
-- SELECT quota_code, full_name, zone_code, section_code, route_no, nos_code, nos_farmer, status, total_area_rai
-- FROM SCMS_BRS.dbo.FARMERS
-- WHERE NOT EXISTS (SELECT 1 FROM dbo.FARMERS f WHERE f.QuotaCode = SCMS_BRS.dbo.FARMERS.quota_code);
GO
