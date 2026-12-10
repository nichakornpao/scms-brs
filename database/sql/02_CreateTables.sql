/* ============================================================================
   02_CreateTables.sql
   SCMS-BRS — Table creation (PRIMARY KEY only; FK/UNIQUE/CHECK in 03,
   indexes in 04). Run against SCMS_BRS_DEV.

   Design principles applied throughout:
   - Every Thai-language text column uses NVARCHAR (never VARCHAR).
   - Surrogate INT IDENTITY primary keys on every table (existing FARMERS /
     FARM_PLOTS surrogate-key pattern is kept and extended).
   - FARM_PLOTS is reused as the parcel-level table (location, ownership,
     area) as it exists today; season/crop-cycle specific attributes that
     used to live on the same row move to the new CULTIVATIONS child table
     (1 plot : N cultivation cycles over time).
   - Fertilizer formulas are NOT stored as fert1/fert2/fert3/fert4 columns.
     FERTILIZERS (master) + FERTILIZER_APPLICATIONS (transaction) replace
     that pattern entirely (see PART 4 requirement).
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

/* ============================================================================
   RE-RUN SAFETY — drop every FK constraint first so this script can be run
   again after 03_CreateConstraints.sql has already executed (e.g. while
   iterating on the design) without "DROP TABLE" failing on a referenced
   parent. Same technique already used in database/import.js.
   ============================================================================ */
DECLARE @dropFkSql NVARCHAR(MAX) = N'';
SELECT @dropFkSql += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(parent_object_id))
                    + N' DROP CONSTRAINT ' + QUOTENAME(name) + N';'
FROM sys.foreign_keys;
EXEC sp_executesql @dropFkSql;
GO

/* ============================================================================
   SECTION 0 — STAGING (raw Excel landing zone)
   stg_SugarcaneRaw intentionally mirrors the source workbook ("สำเนา" sheet,
   30,364 rows / ~150 columns) as loosely-typed NVARCHAR so a bad Excel row
   never blocks the load. Validation (09) and transform (10) happen after.
   ============================================================================ */
IF OBJECT_ID('dbo.stg_SugarcaneRaw', 'U') IS NOT NULL DROP TABLE dbo.stg_SugarcaneRaw;
GO
CREATE TABLE dbo.stg_SugarcaneRaw (
    StagingID               INT IDENTITY(1,1) NOT NULL,
    SourceRowNumber         INT NULL,                       -- row index in the source sheet, for traceability
    LoadedAt                DATETIME2(0) NOT NULL CONSTRAINT DF_stg_LoadedAt DEFAULT (SYSDATETIME()),
    BatchId                 NVARCHAR(50) NULL,              -- identifies which import run produced the row

    -- ── Plot / farmer identity ─────────────────────────────────────────
    PlotCodeIntech          NVARCHAR(50)  NULL,             -- เลขแปลงintech
    SeasonYearRaw           NVARCHAR(20)  NULL,             -- ปี
    PlotStatusRaw           NVARCHAR(100) NULL,             -- สถานะแปลง
    SugarcaneTypeCodeRaw    NVARCHAR(20)  NULL,             -- ประเภทอ้อย
    SugarcaneTypeNameRaw    NVARCHAR(200) NULL,             -- ชื่อประเภทอ้อย
    AreaRaiRaw              NVARCHAR(50)  NULL,             -- พื้นที่
    RemainingAreaRaiRaw     NVARCHAR(50)  NULL,             -- พื้นที่คงเหลือ
    DamagedAreaRaiRaw       NVARCHAR(50)  NULL,             -- พื้นที่เสียหาย
    QuotaCodeRaw            NVARCHAR(50)  NULL,             -- เลขโควตา
    FullNameRaw             NVARCHAR(200) NULL,             -- ชื่อ
    NosCodeRaw              NVARCHAR(50)  NULL,             -- นอส.
    NosFarmerCodeRaw        NVARCHAR(50)  NULL,             -- นอส_ชาวไร่
    ZoneCodeRaw             NVARCHAR(20)  NULL,             -- โซน
    SectionCodeRaw          NVARCHAR(20)  NULL,             -- ส่วน
    RouteNoRaw              NVARCHAR(20)  NULL,             -- รูท
    SeqNoRaw                NVARCHAR(20)  NULL,             -- ลำดับ
    OwnershipRaw            NVARCHAR(50)  NULL,             -- กรรมสิทธิ์
    FarmerStatusRaw         NVARCHAR(20)  NULL,             -- status
    MillingStatusRaw        NVARCHAR(50)  NULL,             -- เก็บหีบ
    PlantingDateRaw         NVARCHAR(50)  NULL,             -- วันปลูก (Excel serial or date text)
    CaneAgeDaysRaw          NVARCHAR(20)  NULL,             -- อายุอ้อย
    PlantingDoneRaw         NVARCHAR(10)  NULL,             -- ปลูกเสร็จ
    CutGroupRaw             NVARCHAR(50)  NULL,             -- กลุ่มตัด
    QueueTypeRaw            NVARCHAR(100) NULL,             -- ประเภทคิว
    GroupLeaderQuotaRaw     NVARCHAR(50)  NULL,             -- โควตาหัวหน้ากลุ่มตัด
    GroupLeaderNameRaw      NVARCHAR(200) NULL,             -- หัวหน้ากลุ่มตัด
    CareGroupRaw            NVARCHAR(50)  NULL,             -- กลุ่มบำรุง
    LatRaw                  NVARCHAR(50)  NULL,             -- Lat
    LongRaw                 NVARCHAR(50)  NULL,             -- Long
    DistanceKmRaw           NVARCHAR(50)  NULL,             -- ระยะห่างจากโรงงาน
    ElevationLevelRaw       NVARCHAR(20)  NULL,             -- ระดับพื้นที่
    ElevationNameRaw        NVARCHAR(50)  NULL,             -- ชื่อระดับพื้นที่
    VillageRaw              NVARCHAR(150) NULL,             -- หมู่บ้าน
    SubdistrictRaw          NVARCHAR(150) NULL,             -- ตำบล
    DistrictRaw             NVARCHAR(150) NULL,             -- อำเภอ
    ProvinceRaw             NVARCHAR(150) NULL,             -- จังหวัด
    TargetYieldRaw          NVARCHAR(50)  NULL,             -- เป้าหมายyield
    TargetTonsRaw           NVARCHAR(50)  NULL,             -- เป้าหมายปริมาณตัน

    -- ── 3-level pre-harvest assessment (LD manager / section / farmer) ─
    MgrAssessDateRaw        NVARCHAR(50)  NULL,             -- วันที่ประเมิน_LDผจก
    MgrAssessCodeRaw        NVARCHAR(50)  NULL,             -- รหัส_LDผจก
    MgrAssessYieldRaw       NVARCHAR(50)  NULL,             -- ประเมิน_LDผจก
    MgrAssessTonsRaw        NVARCHAR(50)  NULL,             -- ปริมาณตัน_LDผจก
    SectionAssessDateRaw    NVARCHAR(50)  NULL,             -- วันที่ประเมิน_LDส่วน
    SectionAssessCodeRaw    NVARCHAR(50)  NULL,             -- รหัส_LDส่วน
    SectionAssessYieldRaw   NVARCHAR(50)  NULL,             -- ประเมิน_LDส่วน
    SectionAssessTonsRaw    NVARCHAR(50)  NULL,             -- ปริมาณตัน_LDส่วน
    FarmerAssessDateRaw     NVARCHAR(50)  NULL,             -- วันที่ประเมิน_ชาวไร่
    FarmerAssessCodeRaw     NVARCHAR(50)  NULL,             -- รหัส_ชาวไร่_ประเมิน
    FarmerAssessYieldRaw    NVARCHAR(50)  NULL,             -- ประเมิน_ชาวไร่
    FarmerAssessTonsRaw     NVARCHAR(50)  NULL,             -- ปริมาณตัน_ชาวไร่

    -- ── Confirmed harvest ────────────────────────────────────────────
    ConfirmedDateRaw        NVARCHAR(50)  NULL,             -- วันที่ยืนยัน
    ConfirmedYieldRaw       NVARCHAR(50)  NULL,             -- ยืนยันประเมิน
    ConfirmedTonsRaw        NVARCHAR(50)  NULL,             -- ยืนยันปริมาณตัน
    ActualInputTonsRaw      NVARCHAR(50)  NULL,             -- ยืนยันเข้าหีบจริง
    FreshCaneTonsRaw        NVARCHAR(50)  NULL,             -- อ้อยสด
    BurntCaneTonsRaw        NVARCHAR(50)  NULL,             -- อ้อยไฟ
    CcsValueRaw             NVARCHAR(50)  NULL,             -- CCS
    CutStatusFarmerRaw      NVARCHAR(20)  NULL,             -- สถานะการตัดชาวไร่
    CutStatusNssRaw         NVARCHAR(20)  NULL,             -- สถานะการตัดนสส
    StartCuttingDateRaw     NVARCHAR(50)  NULL,             -- วันเริ่มตัด
    FinishCuttingDateRaw    NVARCHAR(50)  NULL,             -- วันตัดเสร็จ
    ActualVarietyCutQtyRaw  NVARCHAR(50)  NULL,             -- ตัดพันธุ์จริง (numeric qty, NOT boolean)

    -- ── Activity metadata ────────────────────────────────────────────
    ItidRaw                 NVARCHAR(50)  NULL,             -- itid
    ActivityIdRaw           NVARCHAR(50)  NULL,             -- idกิจกรรม
    ActivityKeyedByCodeRaw  NVARCHAR(50)  NULL,             -- รหัสผู้คีย์กิจกรรม
    ActivityKeyedByNameRaw  NVARCHAR(200) NULL,             -- ชื่อผู้คีย์กิจกรรม
    ActivityCreatedAtRaw    NVARCHAR(50)  NULL,             -- วันที่สร้างกิจกรรม
    ActivityUpdatedAtRaw    NVARCHAR(50)  NULL,             -- วันที่อัปเดตกิจกรรม

    -- ── Cultivation / seed ───────────────────────────────────────────
    SeedCaneDeductedRaw     NVARCHAR(50)  NULL,             -- หักพันธุ์
    TonsLossRaw             NVARCHAR(50)  NULL,             -- ตันสูญเสีย
    EvaluationRaw           NVARCHAR(50)  NULL,             -- ประเมิน
    VolumeTonsRaw           NVARCHAR(50)  NULL,             -- ปริมาณตัน
    VolumeRemainingTonsRaw  NVARCHAR(50)  NULL,             -- ปริมาณตันคงเหลือ
    SeedSelectedRaw         NVARCHAR(20)  NULL,             -- คัดพันธ์
    VarietyNameRaw          NVARCHAR(100) NULL,             -- ชื่อพันธุ์
    GerminationPctRaw       NVARCHAR(50)  NULL,             -- %การงอก
    IsGradeARaw             NVARCHAR(10)  NULL,             -- แปลงเกรดA
    GradeASubsoilRaw        NVARCHAR(10)  NULL,             -- A_ระเบิดดินดาน
    GradeAOrganicRaw        NVARCHAR(10)  NULL,             -- A_อินทรีย์
    GradeADolomiteRaw       NVARCHAR(10)  NULL,             -- A_โดโลไมต์
    GradeAChemFertRaw       NVARCHAR(10)  NULL,             -- A_ปุ๋ยเคมี
    GradeAGerminationRaw    NVARCHAR(10)  NULL,             -- A_การงอก
    GradeAWeedFreeRaw       NVARCHAR(10)  NULL,             -- A_ไม่มีวัชพืช
    GradeAYieldRaw          NVARCHAR(10)  NULL,             -- A_ผลผลิต

    -- ── Soil management ──────────────────────────────────────────────
    UseDryHerbicideRaw      NVARCHAR(10)  NULL,             -- ใช้ยาคุมแห้ง
    DeepTillageRaw          NVARCHAR(10)  NULL,             -- ไถระเบิดดินดาน
    DeepTillageDepthRaw     NVARCHAR(20)  NULL,             -- ความลึกระเบิดดินดาน
    OrganicAppliedRaw       NVARCHAR(10)  NULL,             -- ใส่อินทรีย์
    OrganicTypeRaw          NVARCHAR(100) NULL,             -- ประเภทปุ๋ยอินทรีย์
    OrganicRateRaw          NVARCHAR(50)  NULL,             -- อัตราปุ๋ยอินทรีย์
    OrganicDateRaw          NVARCHAR(50)  NULL,             -- วันที่ใส่ปุ๋ยอินทรีย์
    DolomiteAppliedRaw      NVARCHAR(10)  NULL,             -- ใส่โดโลไมต์
    DolomiteRateRaw         NVARCHAR(50)  NULL,             -- อัตราโดโลไมต์
    DolomiteDateRaw         NVARCHAR(50)  NULL,             -- วันที่ใส่โดโลไมต์
    DrainageDoneRaw         NVARCHAR(10)  NULL,             -- ทำพื้นที่ระบายน้ำ
    DrainageNoFloodRaw      NVARCHAR(10)  NULL,             -- พื้นที่ระบายน้ำ_น้ำไม่ท่วม
    RowSpacingDoneRaw       NVARCHAR(10)  NULL,             -- จัดการระยะร่องปลูก
    RowSpacingRaw           NVARCHAR(50)  NULL,             -- ระยะร่องปลูก
    EarthingUpRaw           NVARCHAR(10)  NULL,             -- พูนโคน
    StoolSplitDoneRaw       NVARCHAR(10)  NULL,             -- ผ่ากอ
    StoolSplitFertRateRaw   NVARCHAR(50)  NULL,             -- ปุ๋ยผ่ากอ

    -- ── Weed / disease / pest ────────────────────────────────────────
    WeedStatusRaw           NVARCHAR(100) NULL,             -- วัชพืช
    DiseaseFlagRaw          NVARCHAR(20)  NULL,             -- ชื่อโรคพืช (ไม่มีโรค/มีโรค)
    Disease1Raw             NVARCHAR(100) NULL,             -- โรคพืช1
    Disease2Raw             NVARCHAR(100) NULL,             -- โรคพืช2
    Disease3Raw             NVARCHAR(100) NULL,             -- โรคพืช3
    DiseaseInfectionPctRaw  NVARCHAR(50)  NULL,             -- %ระบาดโรคพืช
    DiseaseManagementRaw    NVARCHAR(50)  NULL,             -- จัดการโรคพืช
    PestFlagRaw             NVARCHAR(20)  NULL,             -- แมลงศัตรูพืช (ไม่มีแมลง/มีแมลง)
    Pest1Raw                NVARCHAR(100) NULL,             -- แมลง1
    Pest2Raw                NVARCHAR(100) NULL,             -- แมลง2
    Pest3Raw                NVARCHAR(100) NULL,             -- แมลง3
    PestInfestationPctRaw   NVARCHAR(50)  NULL,             -- %ระบาดแมลง
    PestParasitismPctRaw    NVARCHAR(50)  NULL,             -- %เบียน
    PestManagementRaw       NVARCHAR(50)  NULL,             -- จัดการแมลงศัตรูพืช

    -- ── Crop loss ────────────────────────────────────────────────────
    DamageFlagRaw           NVARCHAR(50)  NULL,             -- ชื่อความเสียหายของพืช
    DamageQuantityRaw       NVARCHAR(50)  NULL,             -- ปริมาณความเสียหายของพืช (unit unconfirmed — see docs)
    CropLossId1Raw          NVARCHAR(20)  NULL,             -- crop_loss_id1
    DamagedArea1Raw         NVARCHAR(50)  NULL,             -- พื้นที่เสียหาย1
    CropLossId2Raw          NVARCHAR(20)  NULL,             -- crop_loss_id2
    DamagedArea2Raw         NVARCHAR(50)  NULL,             -- พื้นที่เสียหาย2
    CropLossId3Raw          NVARCHAR(20)  NULL,             -- crop_loss_id3
    DamagedArea3Raw         NVARCHAR(50)  NULL,             -- พื้นที่เสียหาย3

    -- ── Fertilizer rounds 1-4 (to be unpivoted into FERTILIZER_APPLICATIONS) ─
    Fert1FormulaRaw         NVARCHAR(50)  NULL,             -- สูตรปุ๋ยรอบ1
    Fert1DateRaw            NVARCHAR(50)  NULL,             -- วันที่สูตรปุ๋ยใส่1
    Fert1RateRaw            NVARCHAR(50)  NULL,             -- อัตราปุ๋ย1
    Fert2FormulaRaw         NVARCHAR(50)  NULL,             -- สูตรปุ๋ยรอบ2
    Fert2DateRaw            NVARCHAR(50)  NULL,             -- วันที่สูตรปุ๋ยใส่2
    Fert2RateRaw            NVARCHAR(50)  NULL,             -- อัตราปุ๋ย2
    Fert3FormulaRaw         NVARCHAR(50)  NULL,             -- สูตรปุ๋ยรอบ3
    Fert3DateRaw            NVARCHAR(50)  NULL,             -- วันที่สูตรปุ๋ยใส่3
    Fert3RateRaw            NVARCHAR(50)  NULL,             -- อัตราปุ๋ย3
    Fert4FormulaRaw         NVARCHAR(50)  NULL,             -- สูตรปุ๋ยรอบ4
    Fert4DateRaw            NVARCHAR(50)  NULL,             -- วันที่สูตรปุ๋ยใส่4
    Fert4RateRaw            NVARCHAR(50)  NULL,             -- อัตราปุ๋ย4

    -- ── Named/branded fertilizer product usage columns (wide pivot in the
    --    source — one column per commercial product, value = quantity used).
    --    Kept as NVARCHAR(MAX) name/value pairs instead of ~24 fixed columns
    --    so a new product next season does not require a schema change.
    --    See 10_MigrationPlan.sql for the JSON unpivot approach. ─────────
    NamedFertilizerUsageJson NVARCHAR(MAX) NULL,            -- {"<original column header>": <qty>, ...}

    -- ── Financial ────────────────────────────────────────────────────
    SubsidyApprovedRaw      NVARCHAR(50)  NULL,             -- เงินส่งเสริมที่อนุมัติ
    RentApprovedRaw         NVARCHAR(50)  NULL,             -- เงินค่าเช่าที่อนุมัติ
    ChemFertCostRaw         NVARCHAR(50)  NULL,             -- เงินค่าปุ๋ยเคมี
    OrgFertCostRaw          NVARCHAR(50)  NULL,             -- เงินค่าปุ๋ยอินทรีย์
    PesticideCostRaw        NVARCHAR(50)  NULL,             -- เงินค่ายา/สารเคมี
    DolomiteCostRaw         NVARCHAR(50)  NULL,             -- เงินค่าโดโลไมต์
    EquipmentCostRaw        NVARCHAR(50)  NULL,             -- เงินค่าอุปกรณ์

    -- ── Validation bookkeeping (filled in by 09_DataValidation.sql) ────
    IsValid                 BIT NOT NULL CONSTRAINT DF_stg_IsValid DEFAULT (0),
    ValidationErrors        NVARCHAR(MAX) NULL,
    ProcessedAt             DATETIME2(0) NULL,

    CONSTRAINT PK_stg_SugarcaneRaw PRIMARY KEY CLUSTERED (StagingID)
);
GO

/* ============================================================================
   SECTION 1 — MASTER TABLES
   ============================================================================ */

IF OBJECT_ID('dbo.ROLES', 'U') IS NOT NULL DROP TABLE dbo.ROLES;
GO
CREATE TABLE dbo.ROLES (
    RoleID          INT IDENTITY(1,1) NOT NULL,
    RoleCode        NVARCHAR(20)  NOT NULL,          -- ADMIN / MANAGER / STAFF / FARMER
    RoleName        NVARCHAR(100) NOT NULL,
    Description     NVARCHAR(255) NULL,
    CreatedAt       DATETIME2(0)  NOT NULL CONSTRAINT DF_ROLES_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_ROLES PRIMARY KEY CLUSTERED (RoleID)
);
GO

IF OBJECT_ID('dbo.USERS', 'U') IS NOT NULL DROP TABLE dbo.USERS;
GO
CREATE TABLE dbo.USERS (
    UserID          INT IDENTITY(1,1) NOT NULL,
    Username        NVARCHAR(50)  NOT NULL,
    PasswordHash    NVARCHAR(255) NOT NULL,
    FullName        NVARCHAR(200) NOT NULL,
    RoleID          INT NOT NULL,
    FarmerID        INT NULL,                        -- populated only for RoleCode = FARMER
    Email           NVARCHAR(200) NULL,
    Phone           NVARCHAR(20)  NULL,
    IsActive        BIT NOT NULL CONSTRAINT DF_USERS_IsActive DEFAULT (1),
    CreatedAt       DATETIME2(0)  NOT NULL CONSTRAINT DF_USERS_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt       DATETIME2(0)  NULL,
    CONSTRAINT PK_USERS PRIMARY KEY CLUSTERED (UserID)
);
GO

IF OBJECT_ID('dbo.SUGARCANE_TYPES', 'U') IS NOT NULL DROP TABLE dbo.SUGARCANE_TYPES;
GO
CREATE TABLE dbo.SUGARCANE_TYPES (
    SugarcaneTypeID INT IDENTITY(1,1) NOT NULL,
    TypeCode        NVARCHAR(10)  NOT NULL,          -- ER, SR, ST1, ST2, ST3, ST>, STR, ERO
    TypeName        NVARCHAR(100) NOT NULL,          -- ปลายฝนขยาย, ต้นฝน, ตอ1, ...
    Active          BIT NOT NULL CONSTRAINT DF_SUGARCANE_TYPES_Active DEFAULT (1),
    CONSTRAINT PK_SUGARCANE_TYPES PRIMARY KEY CLUSTERED (SugarcaneTypeID)
);
GO

IF OBJECT_ID('dbo.SUGARCANE_VARIETIES', 'U') IS NOT NULL DROP TABLE dbo.SUGARCANE_VARIETIES;
GO
CREATE TABLE dbo.SUGARCANE_VARIETIES (
    VarietyID       INT IDENTITY(1,1) NOT NULL,
    VarietyName     NVARCHAR(100) NOT NULL,          -- ขอนแก่น 3, LK92-11, K88-92, ...
    Active          BIT NOT NULL CONSTRAINT DF_SUGARCANE_VARIETIES_Active DEFAULT (1),
    CONSTRAINT PK_SUGARCANE_VARIETIES PRIMARY KEY CLUSTERED (VarietyID)
);
GO

IF OBJECT_ID('dbo.FERTILIZERS', 'U') IS NOT NULL DROP TABLE dbo.FERTILIZERS;
GO
CREATE TABLE dbo.FERTILIZERS (
    FertilizerID    INT IDENTITY(1,1) NOT NULL,
    FertilizerName  NVARCHAR(300) NOT NULL,          -- e.g. "15-5-30" or a branded product name
    FertilizerType  NVARCHAR(20)  NOT NULL,          -- Chemical / Organic / Dolomite / Other
    Formula         NVARCHAR(50)  NULL,              -- N-P-K ratio when applicable, e.g. "15-5-30"
    Unit            NVARCHAR(20)  NOT NULL CONSTRAINT DF_FERTILIZERS_Unit DEFAULT (N'กก.'),
    Active          BIT NOT NULL CONSTRAINT DF_FERTILIZERS_Active DEFAULT (1),
    CreatedAt       DATETIME2(0)  NOT NULL CONSTRAINT DF_FERTILIZERS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_FERTILIZERS PRIMARY KEY CLUSTERED (FertilizerID)
);
GO

IF OBJECT_ID('dbo.PLANT_DISEASES', 'U') IS NOT NULL DROP TABLE dbo.PLANT_DISEASES;
GO
CREATE TABLE dbo.PLANT_DISEASES (
    DiseaseID       INT IDENTITY(1,1) NOT NULL,
    DiseaseName     NVARCHAR(200) NOT NULL,          -- ใบขาว, แส้ดำ, เหี่ยวเน่า, อื่นๆ
    Active          BIT NOT NULL CONSTRAINT DF_PLANT_DISEASES_Active DEFAULT (1),
    CONSTRAINT PK_PLANT_DISEASES PRIMARY KEY CLUSTERED (DiseaseID)
);
GO

IF OBJECT_ID('dbo.PESTS', 'U') IS NOT NULL DROP TABLE dbo.PESTS;
GO
CREATE TABLE dbo.PESTS (
    PestID          INT IDENTITY(1,1) NOT NULL,
    PestName        NVARCHAR(200) NOT NULL,          -- หนอนกอลายจุดเล็ก, ด้วงหนวดยาวอ้อย, ...
    Active          BIT NOT NULL CONSTRAINT DF_PESTS_Active DEFAULT (1),
    CONSTRAINT PK_PESTS PRIMARY KEY CLUSTERED (PestID)
);
GO

IF OBJECT_ID('dbo.SUITABILITY_RULES', 'U') IS NOT NULL DROP TABLE dbo.SUITABILITY_RULES;
GO
CREATE TABLE dbo.SUITABILITY_RULES (
    RuleID          INT IDENTITY(1,1) NOT NULL,
    Factor          NVARCHAR(30)  NOT NULL,          -- ph, om, phosphorus, potassium, ec, depth, slope, drainage, texture, area, distance, yield
    Operator        NVARCHAR(10)  NOT NULL CONSTRAINT DF_SUITABILITY_RULES_Operator DEFAULT (N'BETWEEN'), -- BETWEEN / EQ / GTE / LTE
    MinValue        DECIMAL(10,3) NULL,
    MaxValue        DECIMAL(10,3) NULL,
    CategoricalValue NVARCHAR(50) NULL,              -- for categorical factors (drainage option key, texture option key)
    Score           DECIMAL(5,2)  NOT NULL,
    Level           NVARCHAR(5)   NOT NULL,          -- S1 / S2 / S3 / N
    Recommendation  NVARCHAR(500) NULL,
    Priority        INT NOT NULL CONSTRAINT DF_SUITABILITY_RULES_Priority DEFAULT (0),
    Active          BIT NOT NULL CONSTRAINT DF_SUITABILITY_RULES_Active DEFAULT (1),
    SourceRef       NVARCHAR(100) NULL,              -- e.g. LDD-FRAME, LDD-CHEM (see criteria.js citations)
    CreatedAt       DATETIME2(0)  NOT NULL CONSTRAINT DF_SUITABILITY_RULES_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt       DATETIME2(0)  NULL,
    CONSTRAINT PK_SUITABILITY_RULES PRIMARY KEY CLUSTERED (RuleID)
);
GO

/* ============================================================================
   SECTION 2 — CORE TABLES
   ============================================================================ */

IF OBJECT_ID('dbo.FARMERS', 'U') IS NOT NULL DROP TABLE dbo.FARMERS;
GO
CREATE TABLE dbo.FARMERS (
    FarmerID        INT IDENTITY(1,1) NOT NULL,
    QuotaCode       NVARCHAR(20)  NOT NULL,          -- เลขโควตา
    CitizenID       NVARCHAR(13)  NULL,              -- เลขบัตรประชาชน 13 หลัก (ใช้เป็น Username เข้าระบบ)
    FullName        NVARCHAR(200) NULL,              -- ชื่อ
    ZoneCode        NVARCHAR(10)  NULL,              -- โซน
    SectionCode     NVARCHAR(10)  NULL,              -- ส่วน
    RouteNo         INT NULL,                        -- รูท
    NosCode         NVARCHAR(20)  NULL,              -- นอส.
    NosFarmerCode   NVARCHAR(20)  NULL,              -- นอส_ชาวไร่
    FarmerStatus    INT NULL,                        -- status
    TotalAreaRai    DECIMAL(10,2) NULL CONSTRAINT DF_FARMERS_TotalAreaRai DEFAULT (0),
    CreatedAt       DATETIME2(0)  NOT NULL CONSTRAINT DF_FARMERS_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt       DATETIME2(0)  NULL,
    CONSTRAINT PK_FARMERS PRIMARY KEY CLUSTERED (FarmerID)
);
GO

IF OBJECT_ID('dbo.FARM_PLOTS', 'U') IS NOT NULL DROP TABLE dbo.FARM_PLOTS;
GO
CREATE TABLE dbo.FARM_PLOTS (
    PlotID                  INT IDENTITY(1,1) NOT NULL,
    PlotCode                NVARCHAR(30)  NOT NULL,  -- เลขแปลงintech
    FarmerID                INT NOT NULL,
    Ownership               NVARCHAR(20)  NULL,      -- กรรมสิทธิ์ (เช่า/ตนเอง)
    Village                 NVARCHAR(150) NULL,      -- หมู่บ้าน
    Subdistrict             NVARCHAR(150) NULL,      -- ตำบล
    District                NVARCHAR(150) NULL,      -- อำเภอ
    Province                NVARCHAR(150) NULL,      -- จังหวัด
    Latitude                DECIMAL(9,6)  NULL,      -- Lat
    Longitude               DECIMAL(9,6)  NULL,      -- Long
    DistanceFromFactoryKm   DECIMAL(6,2)  NULL,      -- ระยะห่างจากโรงงาน
    ElevationLevel          INT NULL,                -- ระดับพื้นที่ (1-5)
    ElevationName           NVARCHAR(50)  NULL,      -- ชื่อระดับพื้นที่ (ลุ่ม/สูง/ปกติ/...)
    AreaRai                 DECIMAL(10,2) NULL,      -- พื้นที่
    RemainingAreaRai        DECIMAL(10,2) NULL,      -- พื้นที่คงเหลือ
    DamagedAreaRai          DECIMAL(10,2) NULL,      -- พื้นที่เสียหาย
    PlotStatus              NVARCHAR(50)  NULL,      -- สถานะแปลง (แปลงปกติ/ได้รับผลกระทบ/แปลงเสียหาย)
    CreatedAt               DATETIME2(0)  NOT NULL CONSTRAINT DF_FARM_PLOTS_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt               DATETIME2(0)  NULL,
    CONSTRAINT PK_FARM_PLOTS PRIMARY KEY CLUSTERED (PlotID)
);
GO

IF OBJECT_ID('dbo.CULTIVATIONS', 'U') IS NOT NULL DROP TABLE dbo.CULTIVATIONS;
GO
CREATE TABLE dbo.CULTIVATIONS (
    CultivationID           INT IDENTITY(1,1) NOT NULL,
    PlotID                  INT NOT NULL,
    SeasonYear              NVARCHAR(10)  NULL,      -- ปี
    SugarcaneTypeID         INT NULL,                -- ประเภทอ้อย / ชื่อประเภทอ้อย
    VarietyID               INT NULL,                -- ชื่อพันธุ์
    PlantingDate            DATE NULL,               -- วันปลูก
    CaneAgeDays             INT NULL,                -- อายุอ้อย
    PlantingDoneFlag        NVARCHAR(5)   NULL,      -- ปลูกเสร็จ (Y/P)
    CutGroup                NVARCHAR(20)  NULL,      -- กลุ่มตัด
    QueueType               NVARCHAR(50)  NULL,      -- ประเภทคิว
    GroupLeaderQuotaCode    NVARCHAR(20)  NULL,      -- โควตาหัวหน้ากลุ่มตัด
    GroupLeaderName         NVARCHAR(200) NULL,      -- หัวหน้ากลุ่มตัด
    CareGroup               NVARCHAR(20)  NULL,      -- กลุ่มบำรุง
    TargetYieldPerRai       DECIMAL(10,2) NULL,      -- เป้าหมายyield
    TargetTons              DECIMAL(12,2) NULL,      -- เป้าหมายปริมาณตัน
    GerminationPct          DECIMAL(5,2)  NULL,      -- %การงอก
    IsGradeA                BIT NOT NULL CONSTRAINT DF_CULTIVATIONS_IsGradeA DEFAULT (0),  -- แปลงเกรดA
    GradeASubsoilBreaking   BIT NULL,                -- A_ระเบิดดินดาน
    GradeAOrganic           BIT NULL,                -- A_อินทรีย์
    GradeADolomite          BIT NULL,                -- A_โดโลไมต์
    GradeAChemFertilizer    BIT NULL,                -- A_ปุ๋ยเคมี
    GradeAGermination       BIT NULL,                -- A_การงอก
    GradeAWeedFree          BIT NULL,                -- A_ไม่มีวัชพืช
    GradeAYield             BIT NULL,                -- A_ผลผลิต
    MillingStatus           NVARCHAR(20)  NULL,      -- เก็บหีบ
    CutStatusFarmer         NVARCHAR(10)  NULL,      -- สถานะการตัดชาวไร่ (F/Y/S/N/X)
    CutStatusNss            NVARCHAR(10)  NULL,      -- สถานะการตัดนสส
    CreatedAt               DATETIME2(0)  NOT NULL CONSTRAINT DF_CULTIVATIONS_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt               DATETIME2(0)  NULL,
    CONSTRAINT PK_CULTIVATIONS PRIMARY KEY CLUSTERED (CultivationID)
);
GO

/* ============================================================================
   SECTION 3 — SOIL TABLES
   ============================================================================ */

-- NOTE: the live SCMS_BRS database already has a dbo.SOIL_DATA table
-- (soil_id, plot_id, sample_date, ph_value DECIMAL(4,2), organic_matter_pct
-- DECIMAL(5,2), nitrogen_ppm/phosphorus_ppm/potassium_ppm DECIMAL(8,2),
-- moisture_pct DECIMAL(5,2), sample_depth_cm DECIMAL(5,2), notes,
-- created_at — confirmed via sys.columns, currently 0 rows, no FK on
-- plot_id). It is a well-typed table nobody wired into database/import.js
-- or backend/server.js yet. Per the reuse-before-recreate rule, SOIL_TESTS
-- below is modeled directly on it (same precisions/units), not invented,
-- with CultivationID added (source table lacks a season link) and a proper
-- FK on PlotID (source table has none).
IF OBJECT_ID('dbo.SOIL_TESTS', 'U') IS NOT NULL DROP TABLE dbo.SOIL_TESTS;
GO
CREATE TABLE dbo.SOIL_TESTS (
    SoilTestID      INT IDENTITY(1,1) NOT NULL,
    PlotID          INT NOT NULL,
    CultivationID   INT NULL,                        -- set when the test is tied to a specific cultivation cycle
    TestDate        DATE NOT NULL CONSTRAINT DF_SOIL_TESTS_TestDate DEFAULT (CAST(SYSDATETIME() AS DATE)),
    PH              DECIMAL(4,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.ph_value
    OM              DECIMAL(5,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.organic_matter_pct
    NitrogenN       DECIMAL(8,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.nitrogen_ppm
    PhosphorusP     DECIMAL(8,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.phosphorus_ppm
    PotassiumK      DECIMAL(8,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.potassium_ppm
    MoisturePct     DECIMAL(5,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.moisture_pct
    SampleDepthCm   DECIMAL(5,2) NULL,                -- matches SCMS_BRS.dbo.SOIL_DATA.sample_depth_cm
    Notes           NVARCHAR(1000) NULL,              -- matches SCMS_BRS.dbo.SOIL_DATA.notes
    Source          NVARCHAR(50) NOT NULL CONSTRAINT DF_SOIL_TESTS_Source DEFAULT (N'Farmer Wizard Manual Entry'),
    CreatedAt       DATETIME2(0) NOT NULL CONSTRAINT DF_SOIL_TESTS_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt       DATETIME2(0) NULL,
    CONSTRAINT PK_SOIL_TESTS PRIMARY KEY CLUSTERED (SoilTestID)
);
GO

IF OBJECT_ID('dbo.SOIL_MANAGEMENT', 'U') IS NOT NULL DROP TABLE dbo.SOIL_MANAGEMENT;
GO
CREATE TABLE dbo.SOIL_MANAGEMENT (
    SoilManagementID        INT IDENTITY(1,1) NOT NULL,
    PlotID                  INT NOT NULL,
    UseDryHerbicide         NVARCHAR(10)  NULL,      -- ใช้ยาคุมแห้ง
    DeepTillageDone         NVARCHAR(10)  NULL,      -- ไถระเบิดดินดาน
    DeepTillageDepthCm      INT NULL,                -- ความลึกระเบิดดินดาน
    OrganicFertilizerApplied NVARCHAR(10) NULL,      -- ใส่อินทรีย์
    OrganicFertilizerType   NVARCHAR(100) NULL,      -- ประเภทปุ๋ยอินทรีย์
    OrganicFertilizerRate   DECIMAL(10,2) NULL,      -- อัตราปุ๋ยอินทรีย์
    OrganicFertilizerDate   DATE NULL,               -- วันที่ใส่ปุ๋ยอินทรีย์
    DolomiteApplied         NVARCHAR(10)  NULL,      -- ใส่โดโลไมต์
    DolomiteRate            DECIMAL(10,2) NULL,      -- อัตราโดโลไมต์
    DolomiteDate            DATE NULL,               -- วันที่ใส่โดโลไมต์
    DrainageManaged         NVARCHAR(10)  NULL,      -- ทำพื้นที่ระบายน้ำ / พื้นที่ระบายน้ำ_น้ำไม่ท่วม
    RowSpacingManaged       NVARCHAR(10)  NULL,      -- จัดการระยะร่องปลูก
    RowSpacing              NVARCHAR(50)  NULL,      -- ระยะร่องปลูก
    EarthingUpDone          NVARCHAR(10)  NULL,      -- พูนโคน
    StoolSplitDone          NVARCHAR(10)  NULL,      -- ผ่ากอ
    StoolSplitFertilizerRate DECIMAL(10,2) NULL,     -- ปุ๋ยผ่ากอ (numeric rate, not text)
    WeedStatus              NVARCHAR(100) NULL,      -- วัชพืช
    CreatedAt               DATETIME2(0)  NOT NULL CONSTRAINT DF_SOIL_MANAGEMENT_CreatedAt DEFAULT (SYSDATETIME()),
    UpdatedAt               DATETIME2(0)  NULL,
    CONSTRAINT PK_SOIL_MANAGEMENT PRIMARY KEY CLUSTERED (SoilManagementID)
);
GO

/* ============================================================================
   SECTION 4 — FERTILIZER TRANSACTION TABLE
   ============================================================================ */

IF OBJECT_ID('dbo.FERTILIZER_APPLICATIONS', 'U') IS NOT NULL DROP TABLE dbo.FERTILIZER_APPLICATIONS;
GO
CREATE TABLE dbo.FERTILIZER_APPLICATIONS (
    ApplicationID   INT IDENTITY(1,1) NOT NULL,
    PlotID          INT NOT NULL,
    FertilizerID    INT NOT NULL,
    RoundNo         INT NULL,                        -- 1-4, matches original สูตรปุ๋ยรอบ1-4 when known
    ApplicationDate DATE NULL,
    Rate            DECIMAL(10,2) NULL,
    Unit            NVARCHAR(20) NOT NULL CONSTRAINT DF_FERTILIZER_APPLICATIONS_Unit DEFAULT (N'กก.'),
    Notes           NVARCHAR(300) NULL,
    CreatedAt       DATETIME2(0) NOT NULL CONSTRAINT DF_FERTILIZER_APPLICATIONS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_FERTILIZER_APPLICATIONS PRIMARY KEY CLUSTERED (ApplicationID)
);
GO

/* ============================================================================
   SECTION 5 — DISEASE / PEST ASSESSMENT TABLES
   ============================================================================ */

IF OBJECT_ID('dbo.PLOT_DISEASE_ASSESSMENTS', 'U') IS NOT NULL DROP TABLE dbo.PLOT_DISEASE_ASSESSMENTS;
GO
CREATE TABLE dbo.PLOT_DISEASE_ASSESSMENTS (
    AssessmentID    INT IDENTITY(1,1) NOT NULL,
    PlotID          INT NOT NULL,
    DiseaseID       INT NULL,
    AssessmentDate  DATE NULL,
    InfectionPct    DECIMAL(5,2) NULL,               -- %ระบาดโรคพืช (applies to the whole assessment row; see docs)
    ManagementStatus NVARCHAR(50) NULL,              -- จัดการโรคพืช (จัดการแล้ว/ยังไม่จัดการ)
    HasDisease      BIT NOT NULL CONSTRAINT DF_PLOT_DISEASE_ASSESSMENTS_HasDisease DEFAULT (0), -- ชื่อโรคพืช flag
    CreatedAt       DATETIME2(0) NOT NULL CONSTRAINT DF_PLOT_DISEASE_ASSESSMENTS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_PLOT_DISEASE_ASSESSMENTS PRIMARY KEY CLUSTERED (AssessmentID)
);
GO

IF OBJECT_ID('dbo.PLOT_PEST_ASSESSMENTS', 'U') IS NOT NULL DROP TABLE dbo.PLOT_PEST_ASSESSMENTS;
GO
CREATE TABLE dbo.PLOT_PEST_ASSESSMENTS (
    AssessmentID    INT IDENTITY(1,1) NOT NULL,
    PlotID          INT NOT NULL,
    PestID          INT NULL,
    AssessmentDate  DATE NULL,
    InfestationPct  DECIMAL(5,2) NULL,               -- %ระบาดแมลง
    ParasitismPct   DECIMAL(5,2) NULL,               -- %เบียน
    ManagementStatus NVARCHAR(50) NULL,              -- จัดการแมลงศัตรูพืช
    HasPest         BIT NOT NULL CONSTRAINT DF_PLOT_PEST_ASSESSMENTS_HasPest DEFAULT (0),      -- แมลงศัตรูพืช flag
    CreatedAt       DATETIME2(0) NOT NULL CONSTRAINT DF_PLOT_PEST_ASSESSMENTS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_PLOT_PEST_ASSESSMENTS PRIMARY KEY CLUSTERED (AssessmentID)
);
GO

/* ============================================================================
   SECTION 6 — PRODUCTION TABLES
   ============================================================================ */

IF OBJECT_ID('dbo.HARVEST_RECORDS', 'U') IS NOT NULL DROP TABLE dbo.HARVEST_RECORDS;
GO
CREATE TABLE dbo.HARVEST_RECORDS (
    HarvestID               INT IDENTITY(1,1) NOT NULL,
    PlotID                  INT NOT NULL,

    -- 3-level pre-harvest assessment, preserved distinctly (source had 3 parallel sets)
    ManagerAssessmentDate       DATE NULL,           -- วันที่ประเมิน_LDผจก
    ManagerAssessmentCode       NVARCHAR(20) NULL,   -- รหัส_LDผจก
    ManagerAssessedYieldPerRai  DECIMAL(10,2) NULL,  -- ประเมิน_LDผจก
    ManagerAssessedTons         DECIMAL(12,2) NULL,  -- ปริมาณตัน_LDผจก
    SectionAssessmentDate       DATE NULL,           -- วันที่ประเมิน_LDส่วน
    SectionAssessmentCode       NVARCHAR(20) NULL,   -- รหัส_LDส่วน
    SectionAssessedYieldPerRai  DECIMAL(10,2) NULL,  -- ประเมิน_LDส่วน
    SectionAssessedTons         DECIMAL(12,2) NULL,  -- ปริมาณตัน_LDส่วน
    FarmerAssessmentDate        DATE NULL,           -- วันที่ประเมิน_ชาวไร่
    FarmerAssessmentCode        NVARCHAR(20) NULL,   -- รหัส_ชาวไร่_ประเมิน
    FarmerAssessedYieldPerRai   DECIMAL(10,2) NULL,  -- ประเมิน_ชาวไร่
    FarmerAssessedTons          DECIMAL(12,2) NULL,  -- ปริมาณตัน_ชาวไร่

    -- Confirmed harvest
    ConfirmedDate           DATE NULL,               -- วันที่ยืนยัน
    ConfirmedYieldPerRai    DECIMAL(10,2) NULL,      -- ยืนยันประเมิน
    ConfirmedTons           DECIMAL(12,2) NULL,      -- ยืนยันปริมาณตัน
    ActualInputTons         DECIMAL(12,2) NULL,      -- ยืนยันเข้าหีบจริง
    FreshCaneTons           DECIMAL(12,2) NULL,      -- อ้อยสด
    BurntCaneTons           DECIMAL(12,2) NULL,      -- อ้อยไฟ
    CcsValue                DECIMAL(6,2) NULL,       -- CCS
    StartCuttingDate        DATE NULL,               -- วันเริ่มตัด
    FinishCuttingDate       DATE NULL,               -- วันตัดเสร็จ
    ActualVarietyCutQty     DECIMAL(10,2) NULL,      -- ตัดพันธุ์จริง — numeric quantity (import.js incorrectly cast this to BIT; see PART "Existing bug")
    SeedCaneLossTons        DECIMAL(10,2) NULL,      -- ตันสูญเสีย
    HarvestStatus           NVARCHAR(50) NULL,       -- derived: Pending / In Progress / Completed
    KeyedByCode             NVARCHAR(20)  NULL,      -- รหัสผู้คีย์กิจกรรม
    KeyedByName             NVARCHAR(200) NULL,      -- ชื่อผู้คีย์กิจกรรม
    ActivityID              INT NULL,                -- optional link back to ACTIVITIES(ActivityID)
    CreatedAt               DATETIME2(0) NOT NULL CONSTRAINT DF_HARVEST_RECORDS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_HARVEST_RECORDS PRIMARY KEY CLUSTERED (HarvestID)
);
GO

IF OBJECT_ID('dbo.YIELD_HISTORY', 'U') IS NOT NULL DROP TABLE dbo.YIELD_HISTORY;
GO
CREATE TABLE dbo.YIELD_HISTORY (
    YieldHistoryID  INT IDENTITY(1,1) NOT NULL,
    PlotID          INT NOT NULL,
    SeasonYear      NVARCHAR(10) NULL,
    ActualTons      DECIMAL(12,2) NULL,
    CcsValue        DECIMAL(6,2) NULL,
    CreatedAt       DATETIME2(0) NOT NULL CONSTRAINT DF_YIELD_HISTORY_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_YIELD_HISTORY PRIMARY KEY CLUSTERED (YieldHistoryID)
);
GO

IF OBJECT_ID('dbo.YIELD_PREDICTIONS', 'U') IS NOT NULL DROP TABLE dbo.YIELD_PREDICTIONS;
GO
CREATE TABLE dbo.YIELD_PREDICTIONS (
    PredictionID            INT IDENTITY(1,1) NOT NULL,
    PlotID                  INT NOT NULL,
    CultivationID           INT NULL,
    SuitabilityAssessmentID INT NULL,
    TargetYieldPerRai       DECIMAL(10,2) NULL,      -- ผลผลิตเป้าหมาย
    PredictedYieldPerRai    DECIMAL(10,2) NULL,      -- ผลผลิตคาดการณ์
    PredictedTons           DECIMAL(12,2) NULL,
    ActualYieldPerRai       DECIMAL(10,2) NULL,      -- ผลผลิตจริง
    ActualTons              DECIMAL(12,2) NULL,
    PredictionMethod        NVARCHAR(50) NULL,       -- e.g. 'suitability-multiplier-v1' (structure only in this phase)
    PredictionDate          DATE NOT NULL CONSTRAINT DF_YIELD_PREDICTIONS_PredictionDate DEFAULT (CAST(SYSDATETIME() AS DATE)),
    CreatedAt               DATETIME2(0) NOT NULL CONSTRAINT DF_YIELD_PREDICTIONS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_YIELD_PREDICTIONS PRIMARY KEY CLUSTERED (PredictionID)
);
GO

/* ============================================================================
   SECTION 7 — ANALYSIS TABLES
   ============================================================================ */

IF OBJECT_ID('dbo.SUITABILITY_ASSESSMENTS', 'U') IS NOT NULL DROP TABLE dbo.SUITABILITY_ASSESSMENTS;
GO
CREATE TABLE dbo.SUITABILITY_ASSESSMENTS (
    AssessmentID    INT IDENTITY(1,1) NOT NULL,
    PlotID          INT NOT NULL,
    AssessmentDate  DATE NOT NULL CONSTRAINT DF_SUITABILITY_ASSESSMENTS_AssessmentDate DEFAULT (CAST(SYSDATETIME() AS DATE)),
    PHScore         DECIMAL(5,2) NULL,
    OMScore         DECIMAL(5,2) NULL,
    NScore          DECIMAL(5,2) NULL,
    PScore          DECIMAL(5,2) NULL,
    KScore          DECIMAL(5,2) NULL,
    AreaScore       DECIMAL(5,2) NULL,
    DistanceScore   DECIMAL(5,2) NULL,
    YieldScore      DECIMAL(5,2) NULL,
    TotalScore      DECIMAL(6,2) NULL,
    SuitabilityLevel NVARCHAR(5) NOT NULL,           -- S1 / S2 / S3 / N
    AssessmentMethod NVARCHAR(50) NOT NULL CONSTRAINT DF_SUITABILITY_ASSESSMENTS_Method DEFAULT (N'Rule-based (most-limiting factor)'),
    CreatedBy       INT NULL,                        -- USERS(UserID)
    CreatedAt       DATETIME2(0) NOT NULL CONSTRAINT DF_SUITABILITY_ASSESSMENTS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_SUITABILITY_ASSESSMENTS PRIMARY KEY CLUSTERED (AssessmentID)
);
GO

IF OBJECT_ID('dbo.RECOMMENDATIONS', 'U') IS NOT NULL DROP TABLE dbo.RECOMMENDATIONS;
GO
CREATE TABLE dbo.RECOMMENDATIONS (
    RecommendationID        INT IDENTITY(1,1) NOT NULL,
    SuitabilityAssessmentID INT NOT NULL,
    RecommendationType      NVARCHAR(50) NOT NULL,   -- pH / OM / N / P / K / Drainage / Subsoil / Disease / Pest / ...
    RecommendationText      NVARCHAR(1000) NOT NULL,
    Priority                INT NOT NULL CONSTRAINT DF_RECOMMENDATIONS_Priority DEFAULT (0),
    Status                  NVARCHAR(20) NOT NULL CONSTRAINT DF_RECOMMENDATIONS_Status DEFAULT (N'Open'),
    CreatedAt               DATETIME2(0) NOT NULL CONSTRAINT DF_RECOMMENDATIONS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_RECOMMENDATIONS PRIMARY KEY CLUSTERED (RecommendationID)
);
GO

/* ============================================================================
   SECTION 8 — ACTIVITY TABLES
   ============================================================================ */

IF OBJECT_ID('dbo.ACTIVITIES', 'U') IS NOT NULL DROP TABLE dbo.ACTIVITIES;
GO
CREATE TABLE dbo.ACTIVITIES (
    ActivityID          INT IDENTITY(1,1) NOT NULL,
    PlotID              INT NOT NULL,
    SourceActivityId    NVARCHAR(50)  NULL,          -- idกิจกรรม (kept as text: source values are not guaranteed numeric-only)
    Itid                NVARCHAR(50)  NULL,          -- itid
    CreatedByCode       NVARCHAR(20)  NULL,          -- รหัสผู้คีย์กิจกรรม
    CreatedByName       NVARCHAR(200) NULL,          -- ชื่อผู้คีย์กิจกรรม
    SourceCreatedAt     DATETIME2(0)  NULL,          -- วันที่สร้างกิจกรรม
    SourceUpdatedAt     DATETIME2(0)  NULL,          -- วันที่อัปเดตกิจกรรม
    CreatedAt           DATETIME2(0)  NOT NULL CONSTRAINT DF_ACTIVITIES_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_ACTIVITIES PRIMARY KEY CLUSTERED (ActivityID)
);
GO

IF OBJECT_ID('dbo.CROP_LOSSES', 'U') IS NOT NULL DROP TABLE dbo.CROP_LOSSES;
GO
CREATE TABLE dbo.CROP_LOSSES (
    CropLossID          INT IDENTITY(1,1) NOT NULL,
    PlotID              INT NOT NULL,
    CropLossTypeCode    INT NULL,                    -- crop_loss_id1/2/3 raw code (1-7); text label not present in source (see docs)
    DamageName          NVARCHAR(200) NULL,          -- ชื่อความเสียหายของพืช — populated once the code→name lookup is confirmed
    DamagedAreaRai      DECIMAL(10,2) NULL,           -- พื้นที่เสียหาย1/2/3
    DamagePercentage    DECIMAL(5,2) NULL,            -- ปริมาณความเสียหายของพืช — unit (%/rai) unconfirmed, see docs
    Notes               NVARCHAR(300) NULL,
    CreatedAt           DATETIME2(0) NOT NULL CONSTRAINT DF_CROP_LOSSES_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_CROP_LOSSES PRIMARY KEY CLUSTERED (CropLossID)
);
GO

/* ============================================================================
   SECTION 9 — FINANCIAL TABLE
   ============================================================================ */

IF OBJECT_ID('dbo.PLOT_FINANCIALS', 'U') IS NOT NULL DROP TABLE dbo.PLOT_FINANCIALS;
GO
CREATE TABLE dbo.PLOT_FINANCIALS (
    FinanceID           INT IDENTITY(1,1) NOT NULL,
    PlotID              INT NOT NULL,
    SubsidyApproved     DECIMAL(12,2) NULL,          -- เงินส่งเสริมที่อนุมัติ
    RentApproved        DECIMAL(12,2) NULL,          -- เงินค่าเช่าที่อนุมัติ
    ChemFertCost        DECIMAL(12,2) NULL,          -- เงินค่าปุ๋ยเคมี
    OrgFertCost         DECIMAL(12,2) NULL,          -- เงินค่าปุ๋ยอินทรีย์
    PesticideCost       DECIMAL(12,2) NULL,          -- เงินค่ายา/สารเคมี
    DolomiteCost        DECIMAL(12,2) NULL,          -- เงินค่าโดโลไมต์
    EquipmentCost       DECIMAL(12,2) NULL,          -- เงินค่าอุปกรณ์
    CreatedAt           DATETIME2(0) NOT NULL CONSTRAINT DF_PLOT_FINANCIALS_CreatedAt DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_PLOT_FINANCIALS PRIMARY KEY CLUSTERED (FinanceID)
);
GO

PRINT 'All tables created. Proceed with 03_CreateConstraints.sql.';
GO
