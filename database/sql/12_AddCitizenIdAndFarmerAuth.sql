/* ============================================================================
   12_AddCitizenIdAndFarmerAuth.sql
   SCMS-BRS — Add Thai National ID (CitizenID, 13 digits) to dbo.FARMERS
   so registered Buriram Sugar (BRR) sugarcane farmers can log in directly:
     - Username: 13-digit CitizenID
     - Password: Last 5 digits of CitizenID (stored as bcrypt hash in USERS)
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

IF COL_LENGTH('dbo.FARMERS', 'CitizenID') IS NULL
BEGIN
    ALTER TABLE dbo.FARMERS
        ADD CitizenID NVARCHAR(13) NULL;
    PRINT 'Added CitizenID NVARCHAR(13) NULL to dbo.FARMERS';
END
ELSE
BEGIN
    PRINT 'Column dbo.FARMERS.CitizenID already exists';
END
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UX_FARMERS_CitizenID'
      AND object_id = OBJECT_ID('dbo.FARMERS')
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_FARMERS_CitizenID
        ON dbo.FARMERS (CitizenID)
        WHERE CitizenID IS NOT NULL;
    PRINT 'Created filtered unique index UX_FARMERS_CitizenID';
END
GO

IF OBJECT_ID('dbo.stg_SugarcaneRaw', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.stg_SugarcaneRaw', 'CitizenIDRaw') IS NULL
BEGIN
    ALTER TABLE dbo.stg_SugarcaneRaw
        ADD CitizenIDRaw NVARCHAR(50) NULL;
    PRINT 'Added CitizenIDRaw NVARCHAR(50) NULL to dbo.stg_SugarcaneRaw';
END
GO
