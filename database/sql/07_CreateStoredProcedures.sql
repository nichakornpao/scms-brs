/* ============================================================================
   07_CreateStoredProcedures.sql
   SCMS-BRS — Database-side procedures for the suitability engine and
   migration helpers. This does NOT replace backend/server.js in this phase
   (no server.js changes are made here) — it gives Phase 3 a tested,
   rule-driven building block to call once the API layer is ready.
   Run against SCMS_BRS_DEV, after 06_CreateViews.sql.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO

/* ---------------------------------------------------------------------------
   usp_EvaluateSuitability
   Re-implements the "most-limiting factor" logic from
   backend/utils/soil/assess.js and backend/utils/soil/criteria.js, but reads
   thresholds from SUITABILITY_RULES instead of a hard-coded JS module
   (PART 7 requirement). Reads the plot's latest SOIL_TESTS row plus
   FARM_PLOTS area/distance and the latest YIELD_HISTORY row, matches each
   available factor against SUITABILITY_RULES, and records the worst
   (most-limiting) level as the overall SuitabilityLevel.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_EvaluateSuitability
    @PlotID     INT,
    @CreatedBy  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.FARM_PLOTS WHERE PlotID = @PlotID)
    BEGIN
        RAISERROR(N'PlotID %d ไม่มีอยู่ในระบบ', 16, 1, @PlotID);
        RETURN;
    END

    DECLARE @PH DECIMAL(4,2), @OM DECIMAL(5,2), @P DECIMAL(6,2), @K DECIMAL(6,2);
    SELECT TOP 1 @PH = PH, @OM = OM, @P = PhosphorusP, @K = PotassiumK
    FROM dbo.SOIL_TESTS
    WHERE PlotID = @PlotID
    ORDER BY TestDate DESC, SoilTestID DESC;

    DECLARE @AreaRai DECIMAL(10,2), @DistanceKm DECIMAL(6,2);
    SELECT @AreaRai = AreaRai, @DistanceKm = DistanceFromFactoryKm
    FROM dbo.FARM_PLOTS WHERE PlotID = @PlotID;

    DECLARE @LastYieldTons DECIMAL(12,2);
    SELECT TOP 1 @LastYieldTons = ActualTons
    FROM dbo.YIELD_HISTORY
    WHERE PlotID = @PlotID
    ORDER BY SeasonYear DESC, YieldHistoryID DESC;

    IF OBJECT_ID('tempdb..#Factors') IS NOT NULL DROP TABLE #Factors;
    CREATE TABLE #Factors (Factor NVARCHAR(30) NOT NULL, Value DECIMAL(12,3) NULL);
    INSERT INTO #Factors (Factor, Value) VALUES
        (N'ph', @PH), (N'om', @OM), (N'phosphorus', @P), (N'potassium', @K),
        (N'area', @AreaRai), (N'distance', @DistanceKm), (N'yield', @LastYieldTons);

    IF OBJECT_ID('tempdb..#Matched') IS NOT NULL DROP TABLE #Matched;
    CREATE TABLE #Matched (Factor NVARCHAR(30), Score DECIMAL(5,2), Level NVARCHAR(5), Recommendation NVARCHAR(500));

    ;WITH RankedRules AS (
        SELECT
            f.Factor, f.Value, r.Score, r.Level, r.Recommendation,
            ROW_NUMBER() OVER (
                PARTITION BY f.Factor
                ORDER BY CASE r.Level WHEN 'S1' THEN 1 WHEN 'S2' THEN 2 WHEN 'S3' THEN 3 ELSE 4 END, r.Priority
            ) AS rn
        FROM #Factors f
        JOIN dbo.SUITABILITY_RULES r
          ON r.Factor = f.Factor AND r.Active = 1 AND r.Operator = N'BETWEEN'
         AND f.Value IS NOT NULL
         AND (r.MinValue IS NULL OR f.Value >= r.MinValue)
         AND (r.MaxValue IS NULL OR f.Value <= r.MaxValue)
    )
    INSERT INTO #Matched (Factor, Score, Level, Recommendation)
    SELECT Factor, Score, Level, Recommendation FROM RankedRules WHERE rn = 1;

    IF NOT EXISTS (SELECT 1 FROM #Matched)
    BEGIN
        RAISERROR(N'ไม่มีข้อมูลดิน/แปลงเพียงพอสำหรับประเมิน suitability ของ PlotID %d (ต้องมี SOIL_TESTS อย่างน้อย 1 รายการ)', 16, 1, @PlotID);
        RETURN;
    END

    DECLARE @OverallLevel NVARCHAR(5);
    SELECT TOP 1 @OverallLevel = Level
    FROM #Matched
    ORDER BY CASE Level WHEN 'S1' THEN 1 WHEN 'S2' THEN 2 WHEN 'S3' THEN 3 ELSE 4 END DESC;

    DECLARE @TotalScore DECIMAL(6,2) = (SELECT AVG(Score) FROM #Matched);
    DECLARE @AssessmentID INT;

    INSERT INTO dbo.SUITABILITY_ASSESSMENTS (
        PlotID, PHScore, OMScore, PScore, KScore, AreaScore, DistanceScore, YieldScore,
        TotalScore, SuitabilityLevel, CreatedBy
    )
    VALUES (
        @PlotID,
        (SELECT Score FROM #Matched WHERE Factor = N'ph'),
        (SELECT Score FROM #Matched WHERE Factor = N'om'),
        (SELECT Score FROM #Matched WHERE Factor = N'phosphorus'),
        (SELECT Score FROM #Matched WHERE Factor = N'potassium'),
        (SELECT Score FROM #Matched WHERE Factor = N'area'),
        (SELECT Score FROM #Matched WHERE Factor = N'distance'),
        (SELECT Score FROM #Matched WHERE Factor = N'yield'),
        @TotalScore, @OverallLevel, @CreatedBy
    );
    SET @AssessmentID = SCOPE_IDENTITY();

    -- One recommendation per non-S1 (limiting) factor, using SUITABILITY_RULES.Recommendation
    INSERT INTO dbo.RECOMMENDATIONS (SuitabilityAssessmentID, RecommendationType, RecommendationText, Priority)
    SELECT
        @AssessmentID, m.Factor, m.Recommendation,
        CASE m.Level WHEN 'N' THEN 1 WHEN 'S3' THEN 2 WHEN 'S2' THEN 3 ELSE 4 END
    FROM #Matched m
    WHERE m.Level <> 'S1' AND m.Recommendation IS NOT NULL;

    SELECT * FROM dbo.SUITABILITY_ASSESSMENTS WHERE AssessmentID = @AssessmentID;
END
GO

/* ---------------------------------------------------------------------------
   usp_GetOrCreateFertilizer
   Idempotent lookup-or-insert used by 10_MigrationPlan.sql (and, later, by
   any manual data-entry screen) so the same fertilizer name is never
   duplicated in the FERTILIZERS master table.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_GetOrCreateFertilizer
    @FertilizerName NVARCHAR(300),
    @FertilizerType NVARCHAR(20) = N'Chemical',
    @Formula        NVARCHAR(50) = NULL,
    @FertilizerID   INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT @FertilizerID = FertilizerID
    FROM dbo.FERTILIZERS
    WHERE FertilizerName = @FertilizerName;

    IF @FertilizerID IS NULL
    BEGIN
        INSERT INTO dbo.FERTILIZERS (FertilizerName, FertilizerType, Formula)
        VALUES (@FertilizerName, @FertilizerType, @Formula);
        SET @FertilizerID = SCOPE_IDENTITY();
    END
END
GO

/* ---------------------------------------------------------------------------
   usp_RecalculateFarmerTotalArea
   Same aggregation the current database/import.js does inline after loading
   FARM_PLOTS (UPDATE FARMERS.total_area_rai FROM SUM(FARM_PLOTS.area_rai)),
   exposed as a reusable procedure so future edits to a single plot's area
   can refresh just that farmer instead of a full-table rescan.
   --------------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.usp_RecalculateFarmerTotalArea
    @FarmerID INT = NULL   -- NULL = recalculate for every farmer
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE f
    SET f.TotalAreaRai = agg.Total,
        f.UpdatedAt = SYSDATETIME()
    FROM dbo.FARMERS f
    JOIN (
        SELECT FarmerID, SUM(AreaRai) AS Total
        FROM dbo.FARM_PLOTS
        GROUP BY FarmerID
    ) agg ON agg.FarmerID = f.FarmerID
    WHERE @FarmerID IS NULL OR f.FarmerID = @FarmerID;
END
GO

PRINT 'Stored procedures created. Proceed with 08_CreateSuitabilityRules.sql.';
GO
