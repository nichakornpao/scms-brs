/* ============================================================================
   00_PreflightCheck.sql
   SCMS-BRS — Read-only sanity checks to run BEFORE 01_CreateDatabase.sql.
   Every check is SELECT/catalog-view only — nothing here creates, alters,
   or deletes anything, in SCMS_BRS or anywhere else. Run once per environment
   (a new machine, a new SQL Server instance) before starting the pipeline.

   Reads results as PASS / WARNING / FAIL from the #Checks temp table printed
   at the end. A FAIL means stop and resolve it before running 01-10.
   ============================================================================ */

SET NOCOUNT ON;
GO

IF OBJECT_ID('tempdb..#Checks') IS NOT NULL DROP TABLE #Checks;
CREATE TABLE #Checks (CheckName NVARCHAR(100), Status NVARCHAR(10), Detail NVARCHAR(400));
GO

-- 1. SQL Server version / edition
INSERT INTO #Checks (CheckName, Status, Detail)
SELECT 'SQL Server version', 'INFO', CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(50)) + N' / ' + CAST(SERVERPROPERTY('Edition') AS NVARCHAR(100));
GO

-- 2. Does the SOURCE database (SCMS_BRS) exist and is it reachable?
IF DB_ID(N'SCMS_BRS') IS NOT NULL
    INSERT INTO #Checks VALUES ('SCMS_BRS exists', 'PASS', 'Source database found — will be treated as READ ONLY throughout.');
ELSE
    INSERT INTO #Checks VALUES ('SCMS_BRS exists', 'WARNING', 'Source database not found on this instance — migration (10_MigrationPlan.sql Part D) will have nothing to read from.');
GO

-- 3. Does the TARGET database (SCMS_BRS_DEV) already exist? (informational —
--    01_CreateDatabase.sql is idempotent and will not drop it either way)
IF DB_ID(N'SCMS_BRS_DEV') IS NOT NULL
    INSERT INTO #Checks VALUES ('SCMS_BRS_DEV exists', 'WARNING', 'Target database already exists. 01_CreateDatabase.sql will NOT drop it; 02_CreateTables.sql DROPs and recreates individual tables inside it.');
ELSE
    INSERT INTO #Checks VALUES ('SCMS_BRS_DEV exists', 'PASS', 'Target database does not exist yet — a clean CREATE DATABASE will run.');
GO

-- 4. Current login's server-level permission to create a database
IF HAS_PERMS_BY_NAME(NULL, NULL, 'CREATE ANY DATABASE') = 1
    INSERT INTO #Checks VALUES ('CREATE DATABASE permission', 'PASS', 'Current login can create databases on this instance.');
ELSE
    INSERT INTO #Checks VALUES ('CREATE DATABASE permission', 'FAIL', 'Current login cannot create databases — run as an account with dbcreator/sysadmin, or ask a DBA to run 01_CreateDatabase.sql.');
GO

-- 5. Expected SOURCE tables present in SCMS_BRS (read-only check via
--    sys.tables on that database — no USE/ALTER, just a 3-part name query)
IF DB_ID(N'SCMS_BRS') IS NOT NULL
BEGIN
    DECLARE @missing NVARCHAR(MAX) = N'';
    SELECT @missing = @missing + expected + N'; '
    FROM (VALUES ('FARMERS'), ('FARM_PLOTS'), ('FIELD_ACTIVITIES'), ('HARVEST_RECORDS'),
                 ('PLOT_FINANCIALS'), ('YIELD_HISTORY'), ('SOIL_ASSESSMENTS')) AS e(expected)
    WHERE NOT EXISTS (
        SELECT 1 FROM SCMS_BRS.sys.tables t WHERE t.name = e.expected
    );
    IF @missing = N''
        INSERT INTO #Checks VALUES ('SCMS_BRS core tables present', 'PASS', 'FARMERS, FARM_PLOTS, FIELD_ACTIVITIES, HARVEST_RECORDS, PLOT_FINANCIALS, YIELD_HISTORY, SOIL_ASSESSMENTS all found.');
    ELSE
        INSERT INTO #Checks VALUES ('SCMS_BRS core tables present', 'WARNING', N'Missing: ' + @missing);

    -- Additional tables confirmed present beyond database/import.js's own CREATE TABLE list
    DECLARE @extra NVARCHAR(MAX) = N'';
    SELECT @extra = @extra + t.name + N'; '
    FROM SCMS_BRS.sys.tables t
    WHERE t.name IN ('ANALYSIS_RECOMMENDATION', 'INVESTMENT', 'SOIL_DATA', 'USERS');
    IF @extra <> N''
        INSERT INTO #Checks VALUES ('SCMS_BRS extra tables found', 'WARNING', N'Present but NOT created by database/import.js: ' + @extra + N'— see design notes for reuse mapping.');
END
GO

-- 6. xlsx/mssql Node dependencies present (informational — confirms the
--    staging loader in Phase work has what it needs; checked via xp_cmdshell
--    is avoided on purpose — this is left as a manual note instead)
INSERT INTO #Checks VALUES ('Node dependencies', 'INFO', 'Verify manually: root package.json has "xlsx" + "mssql"; backend/package.json has "mssql" + "msnodesqlv8".');
GO

SELECT
    CheckName, Status, Detail,
    CASE Status WHEN 'FAIL' THEN 1 WHEN 'WARNING' THEN 2 WHEN 'PASS' THEN 3 ELSE 4 END AS SortOrder
FROM #Checks
ORDER BY SortOrder, CheckName;
GO

IF EXISTS (SELECT 1 FROM #Checks WHERE Status = 'FAIL')
    PRINT '*** PREFLIGHT FAILED — resolve FAIL rows above before running 01_CreateDatabase.sql ***';
ELSE
    PRINT 'Preflight complete — no FAIL rows. Review WARNING rows, then proceed with 01_CreateDatabase.sql.';
GO
