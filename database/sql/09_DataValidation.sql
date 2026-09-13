/* ============================================================================
   09_DataValidation.sql
   SCMS-BRS — Validation queries that run against dbo.stg_SugarcaneRaw
   BEFORE any row is transformed into the production tables (PART 6 flow:
   Excel -> staging -> validate -> transform -> production).

   How to use this file:
     1) Load the raw Excel rows into stg_SugarcaneRaw first (see
        10_MigrationPlan.sql, section 1, for the loading approach).
     2) Run PART A queries below to SEE the problems (read-only, safe to run
        any time, changes nothing).
     3) Run the single UPDATE at PART B to stamp IsValid / ValidationErrors
        on every staging row. 10_MigrationPlan.sql only transforms rows
        where IsValid = 1.
   Run against SCMS_BRS_DEV.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

/* ============================================================================
   PART A — DIAGNOSTIC QUERIES (read-only)
   ============================================================================ */

-- A1. Duplicate plot code (เลขแปลงintech). The real source file has exactly
--     ONE such duplicate (30,364 rows / 30,363 distinct plot codes, verified
--     2026 against the actual workbook) — FARM_PLOTS.PlotCode is UNIQUE, so
--     whichever duplicate row is NOT kept must be reconciled by hand, not
--     silently dropped.
SELECT PlotCodeIntech, COUNT(*) AS DuplicateCount
FROM dbo.stg_SugarcaneRaw
WHERE PlotCodeIntech IS NOT NULL AND LTRIM(RTRIM(PlotCodeIntech)) <> ''
GROUP BY PlotCodeIntech
HAVING COUNT(*) > 1;
GO

-- A2. Duplicate/inconsistent quota code: the SAME quota code appearing with
--     DIFFERENT farmer name/zone/section across rows. A quota code repeating
--     with the SAME farmer details is expected (many plots per farmer) and
--     is not an error by itself.
SELECT QuotaCodeRaw,
       COUNT(DISTINCT LTRIM(RTRIM(FullNameRaw)))  AS DistinctNames,
       COUNT(DISTINCT LTRIM(RTRIM(ZoneCodeRaw)))  AS DistinctZones
FROM dbo.stg_SugarcaneRaw
WHERE QuotaCodeRaw IS NOT NULL AND LTRIM(RTRIM(QuotaCodeRaw)) <> ''
GROUP BY QuotaCodeRaw
HAVING COUNT(DISTINCT LTRIM(RTRIM(FullNameRaw))) > 1
    OR COUNT(DISTINCT LTRIM(RTRIM(ZoneCodeRaw))) > 1;
GO

-- A3. NULL / blank required values (a row cannot become a FARM_PLOTS /
--     FARMERS record without these).
SELECT StagingID, PlotCodeIntech, QuotaCodeRaw, LatRaw, LongRaw
FROM dbo.stg_SugarcaneRaw
WHERE PlotCodeIntech IS NULL OR LTRIM(RTRIM(PlotCodeIntech)) = ''
   OR QuotaCodeRaw   IS NULL OR LTRIM(RTRIM(QuotaCodeRaw))   = '';
GO

-- A4. Invalid area: non-numeric, negative, or remaining/damaged area that
--     exceeds the plot's total area (logically inconsistent).
SELECT StagingID, PlotCodeIntech, AreaRaiRaw, RemainingAreaRaiRaw, DamagedAreaRaiRaw
FROM dbo.stg_SugarcaneRaw
WHERE (AreaRaiRaw IS NOT NULL AND TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw) IS NULL)
   OR (RemainingAreaRaiRaw IS NOT NULL AND TRY_CONVERT(DECIMAL(10,2), RemainingAreaRaiRaw) IS NULL)
   OR (DamagedAreaRaiRaw IS NOT NULL AND TRY_CONVERT(DECIMAL(10,2), DamagedAreaRaiRaw) IS NULL)
   OR TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw) < 0
   OR TRY_CONVERT(DECIMAL(10,2), RemainingAreaRaiRaw) < 0
   OR TRY_CONVERT(DECIMAL(10,2), DamagedAreaRaiRaw) < 0
   OR TRY_CONVERT(DECIMAL(10,2), RemainingAreaRaiRaw) > TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw)
   OR TRY_CONVERT(DECIMAL(10,2), DamagedAreaRaiRaw)   > TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw);
GO

-- A5. Invalid latitude (must parse as a number AND fall within Thailand's
--     bounding box — same bound already enforced client-side in
--     frontend/src/app/features/map/map.ts, TH_BOUNDS).
SELECT StagingID, PlotCodeIntech, LatRaw
FROM dbo.stg_SugarcaneRaw
WHERE LatRaw IS NOT NULL
  AND (TRY_CONVERT(DECIMAL(9,6), LatRaw) IS NULL
       OR TRY_CONVERT(DECIMAL(9,6), LatRaw) NOT BETWEEN 5.5 AND 20.5);
GO

-- A6. Invalid longitude (same bounding-box rule as A5).
SELECT StagingID, PlotCodeIntech, LongRaw
FROM dbo.stg_SugarcaneRaw
WHERE LongRaw IS NOT NULL
  AND (TRY_CONVERT(DECIMAL(9,6), LongRaw) IS NULL
       OR TRY_CONVERT(DECIMAL(9,6), LongRaw) NOT BETWEEN 97.3 AND 105.7);
GO

-- A7. Invalid dates: unparseable, or a cutting window where FinishCuttingDate
--     precedes StartCuttingDate, or any date implausibly far in the future
--     (more than 1 year ahead of today, which would indicate an Excel
--     serial-number conversion error rather than a real planned date).
SELECT StagingID, PlotCodeIntech,
       PlantingDateRaw, StartCuttingDateRaw, FinishCuttingDateRaw
FROM dbo.stg_SugarcaneRaw
WHERE (PlantingDateRaw IS NOT NULL AND TRY_CONVERT(DATE, PlantingDateRaw) IS NULL)
   OR (StartCuttingDateRaw IS NOT NULL AND TRY_CONVERT(DATE, StartCuttingDateRaw) IS NULL)
   OR (FinishCuttingDateRaw IS NOT NULL AND TRY_CONVERT(DATE, FinishCuttingDateRaw) IS NULL)
   OR (TRY_CONVERT(DATE, StartCuttingDateRaw) IS NOT NULL AND TRY_CONVERT(DATE, FinishCuttingDateRaw) IS NOT NULL
       AND TRY_CONVERT(DATE, FinishCuttingDateRaw) < TRY_CONVERT(DATE, StartCuttingDateRaw))
   OR (TRY_CONVERT(DATE, PlantingDateRaw) IS NOT NULL AND TRY_CONVERT(DATE, PlantingDateRaw) > DATEADD(YEAR, 1, CAST(SYSDATETIME() AS DATE)));
GO

-- A8. Invalid numeric data: percentages outside 0-100, negative tonnages,
--     negative financial figures.
SELECT StagingID, PlotCodeIntech,
       GerminationPctRaw, DiseaseInfectionPctRaw, PestInfestationPctRaw, PestParasitismPctRaw,
       CcsValueRaw, ActualInputTonsRaw
FROM dbo.stg_SugarcaneRaw
WHERE (GerminationPctRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(5,2), GerminationPctRaw) IS NULL
        OR TRY_CONVERT(DECIMAL(5,2), GerminationPctRaw) NOT BETWEEN 0 AND 100))
   OR (DiseaseInfectionPctRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(5,2), DiseaseInfectionPctRaw) IS NULL
        OR TRY_CONVERT(DECIMAL(5,2), DiseaseInfectionPctRaw) NOT BETWEEN 0 AND 100))
   OR (PestInfestationPctRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(5,2), PestInfestationPctRaw) IS NULL
        OR TRY_CONVERT(DECIMAL(5,2), PestInfestationPctRaw) NOT BETWEEN 0 AND 100))
   OR (PestParasitismPctRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(5,2), PestParasitismPctRaw) IS NULL
        OR TRY_CONVERT(DECIMAL(5,2), PestParasitismPctRaw) NOT BETWEEN 0 AND 100))
   OR (CcsValueRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(6,2), CcsValueRaw) IS NULL OR TRY_CONVERT(DECIMAL(6,2), CcsValueRaw) < 0))
   OR (ActualInputTonsRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(12,2), ActualInputTonsRaw) IS NULL OR TRY_CONVERT(DECIMAL(12,2), ActualInputTonsRaw) < 0));
GO

-- A9. Orphan records: a plot row whose GroupLeaderQuotaRaw does not match
--     ANY QuotaCodeRaw present in the staging batch (the referenced group
--     leader is missing from this load — informational, does not block the
--     plot itself since GroupLeaderQuotaRaw is descriptive, not a hard FK).
SELECT s.StagingID, s.PlotCodeIntech, s.GroupLeaderQuotaRaw
FROM dbo.stg_SugarcaneRaw s
WHERE s.GroupLeaderQuotaRaw IS NOT NULL AND LTRIM(RTRIM(s.GroupLeaderQuotaRaw)) <> ''
  AND NOT EXISTS (
      SELECT 1 FROM dbo.stg_SugarcaneRaw s2
      WHERE s2.QuotaCodeRaw = s.GroupLeaderQuotaRaw
  );
GO

/* ============================================================================
   PART B — STAMP VALIDATION RESULTS ONTO stg_SugarcaneRaw
   Run once after reviewing PART A. 10_MigrationPlan.sql only transforms rows
   where IsValid = 1; everything else stays in staging for manual review.
   ============================================================================ */
UPDATE dbo.stg_SugarcaneRaw
SET
    ValidationErrors = NULLIF(CONCAT(
        CASE WHEN PlotCodeIntech IS NULL OR LTRIM(RTRIM(PlotCodeIntech)) = '' THEN 'MISSING_PLOT_CODE;' ELSE '' END,
        CASE WHEN QuotaCodeRaw IS NULL OR LTRIM(RTRIM(QuotaCodeRaw)) = '' THEN 'MISSING_QUOTA_CODE;' ELSE '' END,
        CASE WHEN AreaRaiRaw IS NOT NULL AND TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw) IS NULL THEN 'INVALID_AREA;' ELSE '' END,
        CASE WHEN TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw) < 0 THEN 'NEGATIVE_AREA;' ELSE '' END,
        CASE WHEN LatRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(9,6), LatRaw) IS NULL OR TRY_CONVERT(DECIMAL(9,6), LatRaw) NOT BETWEEN 5.5 AND 20.5) THEN 'INVALID_LATITUDE;' ELSE '' END,
        CASE WHEN LongRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(9,6), LongRaw) IS NULL OR TRY_CONVERT(DECIMAL(9,6), LongRaw) NOT BETWEEN 97.3 AND 105.7) THEN 'INVALID_LONGITUDE;' ELSE '' END,
        CASE WHEN PlantingDateRaw IS NOT NULL AND TRY_CONVERT(DATE, PlantingDateRaw) IS NULL THEN 'INVALID_PLANTING_DATE;' ELSE '' END,
        CASE WHEN GerminationPctRaw IS NOT NULL AND (TRY_CONVERT(DECIMAL(5,2), GerminationPctRaw) IS NULL OR TRY_CONVERT(DECIMAL(5,2), GerminationPctRaw) NOT BETWEEN 0 AND 100) THEN 'INVALID_GERMINATION_PCT;' ELSE '' END
    ), ''),
    IsValid = CASE WHEN
        (PlotCodeIntech IS NOT NULL AND LTRIM(RTRIM(PlotCodeIntech)) <> '')
        AND (QuotaCodeRaw IS NOT NULL AND LTRIM(RTRIM(QuotaCodeRaw)) <> '')
        AND (AreaRaiRaw IS NULL OR (TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw) IS NOT NULL AND TRY_CONVERT(DECIMAL(10,2), AreaRaiRaw) >= 0))
        AND (LatRaw IS NULL OR (TRY_CONVERT(DECIMAL(9,6), LatRaw) IS NOT NULL AND TRY_CONVERT(DECIMAL(9,6), LatRaw) BETWEEN 5.5 AND 20.5))
        AND (LongRaw IS NULL OR (TRY_CONVERT(DECIMAL(9,6), LongRaw) IS NOT NULL AND TRY_CONVERT(DECIMAL(9,6), LongRaw) BETWEEN 97.3 AND 105.7))
        AND (PlantingDateRaw IS NULL OR TRY_CONVERT(DATE, PlantingDateRaw) IS NOT NULL)
        AND (GerminationPctRaw IS NULL OR (TRY_CONVERT(DECIMAL(5,2), GerminationPctRaw) IS NOT NULL AND TRY_CONVERT(DECIMAL(5,2), GerminationPctRaw) BETWEEN 0 AND 100))
        THEN 1 ELSE 0 END,
    ProcessedAt = SYSDATETIME();
GO

SELECT IsValid, COUNT(*) AS StagingRowCount FROM dbo.stg_SugarcaneRaw GROUP BY IsValid;
GO

PRINT 'Validation complete. Review any IsValid = 0 rows before running 10_MigrationPlan.sql.';
GO
