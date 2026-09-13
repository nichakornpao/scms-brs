/**
 * database/load_staging.js
 *
 * Loads "New Microsoft Excel Worksheet (6).xlsx" (sheet "สำเนา") into
 * SCMS_BRS_DEV.dbo.stg_SugarcaneRaw AS-IS — every cell becomes a raw
 * NVARCHAR staging value, nothing is validated or normalized here (that is
 * 09_DataValidation.sql and 10_MigrationPlan.sql's job).
 *
 * SAFETY: connects ONLY to SCMS_BRS_DEV. Never touches SCMS_BRS.
 * This is a standalone Phase-1 database-loading script — it does not import
 * from or modify backend/server.js, database/import.js, or the frontend.
 *
 * Usage: node database/load_staging.js
 */
const path = require('path');
const xlsx = require(path.join(__dirname, '..', 'node_modules', 'xlsx'));
const sql = require(path.join(__dirname, '..', 'backend', 'node_modules', 'mssql', 'msnodesqlv8'));

const DEV_DB_CONFIG = {
  connectionString:
    process.env.DEV_DB_CONNECTION_STRING ||
    'Driver={ODBC Driver 18 for SQL Server};Server=localhost;Database=SCMS_BRS_DEV;Trusted_Connection=yes;TrustServerCertificate=yes;',
};

// staging column -> Excel header, exact 1:1 copy of the comments in
// database/sql/02_CreateTables.sql (Section 0). Do not retype from memory.
const COLUMN_MAP = {
  PlotCodeIntech: 'เลขแปลงintech',
  SeasonYearRaw: 'ปี',
  PlotStatusRaw: 'สถานะแปลง',
  SugarcaneTypeCodeRaw: 'ประเภทอ้อย',
  SugarcaneTypeNameRaw: 'ชื่อประเภทอ้อย',
  AreaRaiRaw: 'พื้นที่',
  RemainingAreaRaiRaw: 'พื้นที่คงเหลือ',
  DamagedAreaRaiRaw: 'พื้นที่เสียหาย',
  QuotaCodeRaw: 'เลขโควตา',
  FullNameRaw: 'ชื่อ',
  NosCodeRaw: 'นอส.',
  NosFarmerCodeRaw: 'นอส_ชาวไร่',
  ZoneCodeRaw: 'โซน',
  SectionCodeRaw: 'ส่วน',
  RouteNoRaw: 'รูท',
  SeqNoRaw: 'ลำดับ',
  OwnershipRaw: 'กรรมสิทธิ์',
  FarmerStatusRaw: 'status',
  MillingStatusRaw: 'เก็บหีบ',
  PlantingDateRaw: 'วันปลูก',
  CaneAgeDaysRaw: 'อายุอ้อย',
  PlantingDoneRaw: 'ปลูกเสร็จ',
  CutGroupRaw: 'กลุ่มตัด',
  QueueTypeRaw: 'ประเภทคิว',
  GroupLeaderQuotaRaw: 'โควตาหัวหน้ากลุ่มตัด',
  GroupLeaderNameRaw: 'หัวหน้ากลุ่มตัด',
  CareGroupRaw: 'กลุ่มบำรุง',
  LatRaw: 'Lat',
  LongRaw: 'Long',
  DistanceKmRaw: 'ระยะห่างจากโรงงาน',
  ElevationLevelRaw: 'ระดับพื้นที่',
  ElevationNameRaw: 'ชื่อระดับพื้นที่',
  VillageRaw: 'หมู่บ้าน',
  SubdistrictRaw: 'ตำบล',
  DistrictRaw: 'อำเภอ',
  ProvinceRaw: 'จังหวัด',
  TargetYieldRaw: 'เป้าหมายyield',
  TargetTonsRaw: 'เป้าหมายปริมาณตัน',

  MgrAssessDateRaw: 'วันที่ประเมิน_LDผจก',
  MgrAssessCodeRaw: 'รหัส_LDผจก',
  MgrAssessYieldRaw: 'ประเมิน_LDผจก',
  MgrAssessTonsRaw: 'ปริมาณตัน_LDผจก',
  SectionAssessDateRaw: 'วันที่ประเมิน_LDส่วน',
  SectionAssessCodeRaw: 'รหัส_LDส่วน',
  SectionAssessYieldRaw: 'ประเมิน_LDส่วน',
  SectionAssessTonsRaw: 'ปริมาณตัน_LDส่วน',
  FarmerAssessDateRaw: 'วันที่ประเมิน_ชาวไร่',
  FarmerAssessCodeRaw: 'รหัส_ชาวไร่_ประเมิน',
  FarmerAssessYieldRaw: 'ประเมิน_ชาวไร่',
  FarmerAssessTonsRaw: 'ปริมาณตัน_ชาวไร่',

  ConfirmedDateRaw: 'วันที่ยืนยัน',
  ConfirmedYieldRaw: 'ยืนยันประเมิน',
  ConfirmedTonsRaw: 'ยืนยันปริมาณตัน',
  ActualInputTonsRaw: 'ยืนยันเข้าหีบจริง',
  FreshCaneTonsRaw: 'อ้อยสด',
  BurntCaneTonsRaw: 'อ้อยไฟ',
  CcsValueRaw: 'CCS',
  CutStatusFarmerRaw: 'สถานะการตัดชาวไร่',
  CutStatusNssRaw: 'สถานะการตัดนสส',
  StartCuttingDateRaw: 'วันเริ่มตัด',
  FinishCuttingDateRaw: 'วันตัดเสร็จ',
  ActualVarietyCutQtyRaw: 'ตัดพันธุ์จริง',

  ItidRaw: 'itid',
  ActivityIdRaw: 'idกิจกรรม',
  ActivityKeyedByCodeRaw: 'รหัสผู้คีย์กิจกรรม',
  ActivityKeyedByNameRaw: 'ชื่อผู้คีย์กิจกรรม',
  ActivityCreatedAtRaw: 'วันที่สร้างกิจกรรม',
  ActivityUpdatedAtRaw: 'วันที่อัปเดตกิจกรรม',

  SeedCaneDeductedRaw: 'หักพันธุ์',
  TonsLossRaw: 'ตันสูญเสีย',
  EvaluationRaw: 'ประเมิน',
  VolumeTonsRaw: 'ปริมาณตัน',
  VolumeRemainingTonsRaw: 'ปริมาณตันคงเหลือ',
  SeedSelectedRaw: 'คัดพันธ์',
  VarietyNameRaw: 'ชื่อพันธุ์',
  GerminationPctRaw: '%การงอก',
  IsGradeARaw: 'แปลงเกรดA',
  GradeASubsoilRaw: 'A_ระเบิดดินดาน',
  GradeAOrganicRaw: 'A_อินทรีย์',
  GradeADolomiteRaw: 'A_โดโลไมต์',
  GradeAChemFertRaw: 'A_ปุ๋ยเคมี',
  GradeAGerminationRaw: 'A_การงอก',
  GradeAWeedFreeRaw: 'A_ไม่มีวัชพืช',
  GradeAYieldRaw: 'A_ผลผลิต',

  UseDryHerbicideRaw: 'ใช้ยาคุมแห้ง',
  DeepTillageRaw: 'ไถระเบิดดินดาน',
  DeepTillageDepthRaw: 'ความลึกระเบิดดินดาน',
  OrganicAppliedRaw: 'ใส่อินทรีย์',
  OrganicTypeRaw: 'ประเภทปุ๋ยอินทรีย์',
  OrganicRateRaw: 'อัตราปุ๋ยอินทรีย์',
  OrganicDateRaw: 'วันที่ใส่ปุ๋ยอินทรีย์',
  DolomiteAppliedRaw: 'ใส่โดโลไมต์',
  DolomiteRateRaw: 'อัตราโดโลไมต์',
  DolomiteDateRaw: 'วันที่ใส่โดโลไมต์',
  DrainageDoneRaw: 'ทำพื้นที่ระบายน้ำ',
  DrainageNoFloodRaw: 'พื้นที่ระบายน้ำ_น้ำไม่ท่วม',
  RowSpacingDoneRaw: 'จัดการระยะร่องปลูก',
  RowSpacingRaw: 'ระยะร่องปลูก',
  EarthingUpRaw: 'พูนโคน',
  StoolSplitDoneRaw: 'ผ่ากอ',
  StoolSplitFertRateRaw: 'ปุ๋ยผ่ากอ',

  WeedStatusRaw: 'วัชพืช',
  DiseaseFlagRaw: 'ชื่อโรคพืช',
  Disease1Raw: 'โรคพืช1',
  Disease2Raw: 'โรคพืช2',
  Disease3Raw: 'โรคพืช3',
  DiseaseInfectionPctRaw: '%ระบาดโรคพืช',
  DiseaseManagementRaw: 'จัดการโรคพืช',
  PestFlagRaw: 'แมลงศัตรูพืช',
  Pest1Raw: 'แมลง1',
  Pest2Raw: 'แมลง2',
  Pest3Raw: 'แมลง3',
  PestInfestationPctRaw: '%ระบาดแมลง',
  PestParasitismPctRaw: '%เบียน',
  PestManagementRaw: 'จัดการแมลงศัตรูพืช',

  DamageFlagRaw: 'ชื่อความเสียหายของพืช',
  DamageQuantityRaw: 'ปริมาณความเสียหายของพืช',
  CropLossId1Raw: 'crop_loss_id1',
  DamagedArea1Raw: 'พื้นที่เสียหาย1',
  CropLossId2Raw: 'crop_loss_id2',
  DamagedArea2Raw: 'พื้นที่เสียหาย2',
  CropLossId3Raw: 'crop_loss_id3',
  DamagedArea3Raw: 'พื้นที่เสียหาย3',

  Fert1FormulaRaw: 'สูตรปุ๋ยรอบ1',
  Fert1DateRaw: 'วันที่สูตรปุ๋ยใส่1',
  Fert1RateRaw: 'อัตราปุ๋ย1',
  Fert2FormulaRaw: 'สูตรปุ๋ยรอบ2',
  Fert2DateRaw: 'วันที่สูตรปุ๋ยใส่2',
  Fert2RateRaw: 'อัตราปุ๋ย2',
  Fert3FormulaRaw: 'สูตรปุ๋ยรอบ3',
  Fert3DateRaw: 'วันที่สูตรปุ๋ยใส่3',
  Fert3RateRaw: 'อัตราปุ๋ย3',
  Fert4FormulaRaw: 'สูตรปุ๋ยรอบ4',
  Fert4DateRaw: 'วันที่สูตรปุ๋ยใส่4',
  Fert4RateRaw: 'อัตราปุ๋ย4',

  SubsidyApprovedRaw: 'เงินส่งเสริมที่อนุมัติ',
  RentApprovedRaw: 'เงินค่าเช่าที่อนุมัติ',
  ChemFertCostRaw: 'เงินค่าปุ๋ยเคมี',
  OrgFertCostRaw: 'เงินค่าปุ๋ยอินทรีย์',
  PesticideCostRaw: 'เงินค่ายา/สารเคมี',
  DolomiteCostRaw: 'เงินค่าโดโลไมต์',
  EquipmentCostRaw: 'เงินค่าอุปกรณ์',
};

const MAPPED_HEADERS = new Set(Object.values(COLUMN_MAP));

function excelDateToIsoIfNumeric(val) {
  // Keep as raw text for TRY_CONVERT to handle downstream, but Excel serial
  // dates need converting first since TRY_CONVERT(DATE, '45123') is not a
  // valid date string in SQL Server.
  if (typeof val === 'number' && val > 20000 && val < 60000) {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return d.toISOString().split('T')[0];
  }
  return val;
}

const DATE_COLUMNS = new Set([
  'PlantingDateRaw', 'MgrAssessDateRaw', 'SectionAssessDateRaw', 'FarmerAssessDateRaw',
  'ConfirmedDateRaw', 'StartCuttingDateRaw', 'FinishCuttingDateRaw',
  'OrganicDateRaw', 'DolomiteDateRaw', 'ActivityCreatedAtRaw', 'ActivityUpdatedAtRaw',
  'Fert1DateRaw', 'Fert2DateRaw', 'Fert3DateRaw', 'Fert4DateRaw',
]);

function safeStr(val, maxLen) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (s === '') return null;
  return maxLen ? s.substring(0, maxLen) : s;
}

async function run() {
  const startedAt = Date.now();
  console.log('Reading Excel file...');
  const wb = xlsx.readFile(path.join(__dirname, '..', 'New Microsoft Excel Worksheet (6).xlsx'));
  let rows = xlsx.utils.sheet_to_json(wb.Sheets['สำเนา'], { defval: null });
  console.log(`Loaded ${rows.length} source rows from sheet "สำเนา".`);
  if (process.env.LOAD_LIMIT) {
    rows = rows.slice(0, Number.parseInt(process.env.LOAD_LIMIT, 10));
    console.log(`LOAD_LIMIT set — restricting this run to the first ${rows.length} rows (smoke test).`);
  }

  console.log('Connecting to SCMS_BRS_DEV...');
  const pool = await new sql.ConnectionPool(DEV_DB_CONFIG).connect();
  console.log('Connected.');

  const batchId = `load_${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const stagingCols = ['SourceRowNumber', 'BatchId', ...Object.keys(COLUMN_MAP), 'NamedFertilizerUsageJson'];

  // Inline SQL literals (not parameterized) — deliberate choice: 150+ raw
  // columns per row means a parameterized batch hits SQL Server's ~2100
  // parameter ceiling at barely 10 rows/batch, which made this load
  // impractically slow (measured: ~1.65s/batch at batch=10, ~83 min total).
  // Every value here is local Excel data from a trusted source file (not
  // untrusted user input), and every string is escaped by doubling single
  // quotes before being embedded in an N'...' literal, so this is safe for
  // this one-time local migration script.
  function sqlLiteral(val) {
    if (val === null || val === undefined) return 'NULL';
    return `N'${String(val).replace(/'/g, "''")}'`;
  }

  const BATCH_SIZE = 1000;
  let inserted = 0;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const valueClauses = batch.map((row, idx) => {
      const namedFertUsage = {};
      for (const key of Object.keys(row)) {
        if (!MAPPED_HEADERS.has(key) && row[key] !== null && row[key] !== undefined && row[key] !== '') {
          namedFertUsage[key] = row[key];
        }
      }
      const values = [String(i + idx + 2), sqlLiteral(batchId)]; // +2: header row + 1-based

      for (const [stagingCol, header] of Object.entries(COLUMN_MAP)) {
        let val = row[header];
        if (DATE_COLUMNS.has(stagingCol)) val = excelDateToIsoIfNumeric(val);
        values.push(sqlLiteral(safeStr(val, 4000)));
      }

      values.push(sqlLiteral(Object.keys(namedFertUsage).length ? JSON.stringify(namedFertUsage) : null));

      return `(${values.join(',')})`;
    });

    const insertSql = `INSERT INTO dbo.stg_SugarcaneRaw (${stagingCols.join(',')}) VALUES ${valueClauses.join(',')}`;
    await pool.request().query(insertSql);
    inserted += batch.length;
    if (inserted % 1000 < BATCH_SIZE || inserted === rows.length) {
      process.stdout.write(`\r  -> ${inserted}/${rows.length} rows staged`);
    }
  }

  console.log(`\nDone. ${inserted} rows inserted into stg_SugarcaneRaw (BatchId = ${batchId}).`);
  const check = await pool.request().query('SELECT COUNT(*) AS StagingCount FROM dbo.stg_SugarcaneRaw');
  console.log('stg_SugarcaneRaw total row count (all batches):', check.recordset[0].StagingCount);
  console.log(`Elapsed: ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);

  await pool.close();
}

run().catch((err) => {
  console.error('Staging load failed:', err.message);
  process.exit(1);
});
