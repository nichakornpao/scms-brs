/* ============================================================================
   01_CreateDatabase.sql
   SCMS-BRS — Sugarcane Cultivation Management System (Buriram Sugar)
   Purpose : Create the DEVELOPMENT database only.
   Engine  : Microsoft SQL Server (run in SSMS 22)

   SAFETY
   ------
   - This script NEVER touches the existing SCMS_BRS production database.
   - It creates a brand-new, separate database: SCMS_BRS_DEV.
   - All later scripts (02-10) are written to run against SCMS_BRS_DEV.
   - Do not change the :SETVAR below to SCMS_BRS to run this against
     production — that is an explicit decision the team must make later,
     with a verified backup in hand (see 10_MigrationPlan.sql, section 5).
   ============================================================================ */

SET NOCOUNT ON;
GO

:SETVAR TargetDatabase "SCMS_BRS_DEV"
GO

IF DB_ID(N'$(TargetDatabase)') IS NOT NULL
BEGIN
    PRINT 'Database $(TargetDatabase) already exists — skipping CREATE DATABASE.';
END
ELSE
BEGIN
    PRINT 'Creating database $(TargetDatabase)...';
    EXEC (N'CREATE DATABASE [$(TargetDatabase)]');
END
GO

ALTER DATABASE [$(TargetDatabase)] SET RECOVERY SIMPLE;
GO

-- Collation matches the EXISTING SCMS_BRS database exactly (verified via
-- SELECT collation_name FROM sys.databases WHERE name = 'SCMS_BRS' ->
-- SQL_Latin1_General_CP1_CI_AS), not guessed. Using the same collation as
-- the source database avoids collation-conflict errors on any cross-database
-- comparison between SCMS_BRS (read-only source) and SCMS_BRS_DEV, e.g. the
-- optional PART D queries in 10_MigrationPlan.sql.
ALTER DATABASE [$(TargetDatabase)] COLLATE SQL_Latin1_General_CP1_CI_AS;
GO

-- Match the source database's compatibility level (170, confirmed via
-- sys.databases on this instance) so behavior is identical between the two.
ALTER DATABASE [$(TargetDatabase)] SET COMPATIBILITY_LEVEL = 170;
GO

USE [$(TargetDatabase)];
GO

PRINT 'SCMS_BRS_DEV ready. Proceed with 02_CreateTables.sql.';
GO
