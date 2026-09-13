/* ============================================================================
   11_RollbackPlan.sql
   SCMS-BRS — Rollback for SCMS_BRS_DEV only.

   HARD SAFETY GUARD: every destructive statement below is wrapped in an
   explicit check that DB_NAME() = 'SCMS_BRS_DEV'. If you have somehow
   connected to SCMS_BRS (the read-only source) when running this script,
   every section below raises an error and does nothing, instead of
   silently operating on the wrong database.

   This file offers two independent rollback levels — run only the one you
   need, not both:
     LEVEL 1 (default / safe)  — truncate all data, keep schema (tables,
                                  views, procs, rules) intact. Use this after
                                  a bad migration run when you want to
                                  re-validate/re-transform from staging again.
     LEVEL 2 (full teardown)   — drop the entire SCMS_BRS_DEV database. Use
                                  this only if the whole design needs to be
                                  rebuilt from 01_CreateDatabase.sql onward.
   ============================================================================ */

SET NOCOUNT ON;
GO

IF DB_NAME() <> N'SCMS_BRS_DEV'
BEGIN
    RAISERROR(N'Refusing to run 11_RollbackPlan.sql: current database is "%s", expected "SCMS_BRS_DEV". Run "USE [SCMS_BRS_DEV];" first.', 16, 1, DB_NAME());
    RETURN;
END
GO

/* ============================================================================
   LEVEL 1 — Data-only rollback (schema preserved)
   Deletes in FK-safe (child-first) order. Master/reference tables
   (ROLES, SUGARCANE_TYPES, SUGARCANE_VARIETIES, PLANT_DISEASES, PESTS,
   FERTILIZERS, SUITABILITY_RULES, USERS) are NOT touched — only
   transactional/imported data is cleared, since master data should survive
   a re-migration.
   ============================================================================ */
IF DB_NAME() = N'SCMS_BRS_DEV'
BEGIN
    DELETE FROM dbo.RECOMMENDATIONS;
    DELETE FROM dbo.SUITABILITY_ASSESSMENTS;
    DELETE FROM dbo.YIELD_PREDICTIONS;
    DELETE FROM dbo.YIELD_HISTORY;
    DELETE FROM dbo.HARVEST_RECORDS;
    DELETE FROM dbo.CROP_LOSSES;
    DELETE FROM dbo.PLOT_PEST_ASSESSMENTS;
    DELETE FROM dbo.PLOT_DISEASE_ASSESSMENTS;
    DELETE FROM dbo.FERTILIZER_APPLICATIONS;
    DELETE FROM dbo.SOIL_MANAGEMENT;
    DELETE FROM dbo.SOIL_TESTS;
    DELETE FROM dbo.ACTIVITIES;
    DELETE FROM dbo.PLOT_FINANCIALS;
    DELETE FROM dbo.CULTIVATIONS;
    DELETE FROM dbo.FARM_PLOTS;
    DELETE FROM dbo.FARMERS;
    -- stg_SugarcaneRaw is intentionally left alone here — it holds the raw
    -- load and its own validation flags; clear it explicitly if needed:
    -- DELETE FROM dbo.stg_SugarcaneRaw;

    DBCC CHECKIDENT ('dbo.FARMERS', RESEED, 0);
    DBCC CHECKIDENT ('dbo.FARM_PLOTS', RESEED, 0);
    DBCC CHECKIDENT ('dbo.CULTIVATIONS', RESEED, 0);

    PRINT 'LEVEL 1 rollback complete: transactional data cleared, schema and master data intact.';
END
GO

/* ============================================================================
   LEVEL 2 — Full teardown (commented out on purpose; uncomment deliberately)
   Drops the entire SCMS_BRS_DEV database. This does NOT and CANNOT affect
   SCMS_BRS: DROP DATABASE only ever accepts the current/named database, and
   the guard above already refused to run anywhere except SCMS_BRS_DEV.
   ============================================================================ */
-- USE [master];
-- GO
-- IF DB_ID(N'SCMS_BRS_DEV') IS NOT NULL
-- BEGIN
--     ALTER DATABASE [SCMS_BRS_DEV] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
--     DROP DATABASE [SCMS_BRS_DEV];
--     PRINT 'LEVEL 2 rollback complete: SCMS_BRS_DEV dropped. Re-run 01_CreateDatabase.sql onward to rebuild.';
-- END
-- GO
