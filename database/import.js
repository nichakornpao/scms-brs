/**
 * SCMS-BRS Data Import Script — HISTORICAL / RETIRED
 *
 * This is the original script used, before this project's Phase 1-3
 * database redesign, to load "New Microsoft Excel Worksheet (6).xlsx"
 * (sheet "สำเนา", 30,364 rows) into an early, pre-normalization schema
 * (lowercase snake_case columns: farmer_id, quota_code, plot_code, ...).
 * It is kept only because database/sql/*.sql comments cite it by name as
 * design/mapping context (e.g. the ActualVarietyCutQty bit-cast bug this
 * script had, fixed in 02_CreateTables.sql). It is NOT part of the current
 * application or its tested SCMS_BRS_DEV schema, and load_staging.js
 * (the real Phase 3 loader) was explicitly written to never touch or
 * re-run it — see load_staging.js's own header comment.
 *
 * DO NOT RUN THIS SCRIPT. It drops and recreates FARMERS, FARM_PLOTS,
 * HARVEST_RECORDS, FIELD_ACTIVITIES, PLOT_FINANCIALS, SOIL_ASSESSMENTS,
 * YIELD_HISTORY and every foreign key in whatever database it connects to.
 * A hardcoded default connection string that pointed at the real
 * production SCMS_BRS database has been removed (Phase 13 release-safety
 * fix) — DB_CONNECTION_STRING must now be set explicitly, and it must
 * never be pointed at SCMS_BRS or SCMS_BRS_DEV.
 */

const xlsx = require('../node_modules/xlsx');
const sql = require('../backend/node_modules/mssql/msnodesqlv8');

if (!process.env.DB_CONNECTION_STRING) {
  throw new Error(
    'database/import.js is retired and destructive (DROP + recreate tables). ' +
    'DB_CONNECTION_STRING must be set explicitly to run it at all, and it must ' +
    'never target SCMS_BRS or SCMS_BRS_DEV. Refusing to use any default connection.'
  );
}

const config = {
  connectionString: process.env.DB_CONNECTION_STRING,
};

// Helper: Excel serial date to JS Date string
function excelDateToISO(serial) {
  if (!serial || typeof serial !== 'number') return null;
  const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
  return date.toISOString().split('T')[0];
}

function safeStr(val, maxLen = 255) {
  if (val === null || val === undefined) return null;
  return String(val).trim().substring(0, maxLen) || null;
}

function safeNum(val) {
  const n = parseFloat(val);
  return isNaN(n) ? null : n;
}

function safeInt(val) {
  const n = parseInt(val);
  return isNaN(n) ? null : n;
}

async function run() {
  console.log('📖 Reading Excel file...');
  const wb = xlsx.readFile('New Microsoft Excel Worksheet (6).xlsx');
  const rows = xlsx.utils.sheet_to_json(wb.Sheets['สำเนา']);
  console.log(`✅ Loaded ${rows.length} rows from สำเนา sheet`);

  console.log('🔌 Connecting to SQL Server...');
  const pool = await sql.connect(config);
  console.log('✅ Connected!');

  // ─────────────────────────────────────────────
  // 1. CREATE / RECREATE TABLES
  // ─────────────────────────────────────────────
  console.log('\n🏗️  Dropping all foreign keys...');
  await pool.request().query(`
    DECLARE @Sql NVARCHAR(MAX) = '';
    SELECT @Sql += 'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id)) + '.' + QUOTENAME(OBJECT_NAME(parent_object_id)) + ' DROP CONSTRAINT ' + QUOTENAME(name) + ';'
    FROM sys.foreign_keys;
    EXEC sp_executesql @Sql;
  `);

  console.log('🏗️  Dropping and creating tables...');

  await pool.request().query(`
    IF OBJECT_ID('SOIL_ASSESSMENTS', 'U') IS NOT NULL DROP TABLE SOIL_ASSESSMENTS;
    IF OBJECT_ID('YIELD_HISTORY', 'U') IS NOT NULL DROP TABLE YIELD_HISTORY;
    IF OBJECT_ID('PLOT_FINANCIALS', 'U') IS NOT NULL DROP TABLE PLOT_FINANCIALS;
    IF OBJECT_ID('FIELD_ACTIVITIES', 'U') IS NOT NULL DROP TABLE FIELD_ACTIVITIES;
    IF OBJECT_ID('HARVEST_RECORDS', 'U') IS NOT NULL DROP TABLE HARVEST_RECORDS;
    IF OBJECT_ID('FARM_PLOTS', 'U') IS NOT NULL DROP TABLE FARM_PLOTS;
    IF OBJECT_ID('FARMERS', 'U') IS NOT NULL DROP TABLE FARMERS;
  `);

  await pool.request().query(`
    CREATE TABLE FARMERS (
      farmer_id     INT IDENTITY(1,1) PRIMARY KEY,
      quota_code    NVARCHAR(20)  NOT NULL UNIQUE,
      full_name     NVARCHAR(200),
      zone_code     NVARCHAR(10),
      section_code  NVARCHAR(10),
      route_no      INT,
      nos_code      NVARCHAR(20),
      nos_farmer    NVARCHAR(20),
      status        INT,
      total_area_rai FLOAT,
      created_at    DATETIME DEFAULT GETDATE()
    );
  `);

  await pool.request().query(`
    CREATE TABLE FARM_PLOTS (
      plot_id             INT IDENTITY(1,1) PRIMARY KEY,
      plot_code           NVARCHAR(30) NOT NULL UNIQUE,
      farmer_id           INT REFERENCES FARMERS(farmer_id),
      season_year         NVARCHAR(10),
      plot_status         NVARCHAR(50),
      cane_type           NVARCHAR(10),
      cane_type_name      NVARCHAR(100),
      area_rai            FLOAT,
      remaining_area      FLOAT,
      damaged_area        FLOAT,
      ownership           NVARCHAR(20),
      planting_date       DATE,
      cane_age_days       INT,
      planting_done       NVARCHAR(5),
      cut_group           NVARCHAR(20),
      queue_type          NVARCHAR(50),
      group_leader_quota  NVARCHAR(20),
      group_leader_name   NVARCHAR(200),
      care_group          NVARCHAR(20),
      lat                 FLOAT,
      lng                 FLOAT,
      distance_km         FLOAT,
      elevation_level     INT,
      elevation_name      NVARCHAR(50),
      target_yield        FLOAT,
      target_tons         FLOAT,
      confirmed_yield     FLOAT,
      confirmed_tons      FLOAT,
      actual_tons         FLOAT,
      variety_name        NVARCHAR(100),
      germination_pct     FLOAT,
      is_grade_a          BIT,
      itid                NVARCHAR(50),
      created_at          DATETIME DEFAULT GETDATE()
    );
  `);

  await pool.request().query(`
    CREATE TABLE HARVEST_RECORDS (
      harvest_id          INT IDENTITY(1,1) PRIMARY KEY,
      plot_code           NVARCHAR(30) REFERENCES FARM_PLOTS(plot_code),
      activity_id         INT,
      keyed_by_code       NVARCHAR(20),
      keyed_by_name       NVARCHAR(200),
      confirmed_date      DATE,
      confirmed_yield     FLOAT,
      confirmed_tons      FLOAT,
      actual_input_tons   FLOAT,
      fresh_cane_tons     FLOAT,
      burnt_cane_tons     FLOAT,
      ccs_value           FLOAT,
      is_seed_cut         BIT,
      tons_loss           FLOAT,
      created_at          DATETIME DEFAULT GETDATE()
    );
  `);

  await pool.request().query(`
    CREATE TABLE FIELD_ACTIVITIES (
      activity_id         INT IDENTITY(1,1) PRIMARY KEY,
      plot_code           NVARCHAR(30) REFERENCES FARM_PLOTS(plot_code),
      subsoil_breaking    NVARCHAR(20),
      subsoil_depth       INT,
      organic_applied     NVARCHAR(10),
      organic_type        NVARCHAR(100),
      organic_rate        FLOAT,
      organic_date        DATE,
      dolomite_applied    NVARCHAR(10),
      dolomite_rate       FLOAT,
      dolomite_date       DATE,
      drainage_done       NVARCHAR(20),
      row_spacing_done    NVARCHAR(20),
      row_spacing         NVARCHAR(50),
      weed_status         NVARCHAR(100),
      disease_name        NVARCHAR(200),
      pest_name           NVARCHAR(200),
      hill_piling         NVARCHAR(10),
      damage_name         NVARCHAR(200),
      damage_area         FLOAT,
      fert1_formula       NVARCHAR(50),
      fert1_rate          FLOAT,
      fert1_date          DATE,
      fert2_formula       NVARCHAR(50),
      fert2_rate          FLOAT,
      fert2_date          DATE,
      created_at          DATETIME DEFAULT GETDATE()
    );
  `);

  await pool.request().query(`
    CREATE TABLE PLOT_FINANCIALS (
      finance_id          INT IDENTITY(1,1) PRIMARY KEY,
      plot_code           NVARCHAR(30) REFERENCES FARM_PLOTS(plot_code),
      subsidy_approved    FLOAT,
      rent_approved       FLOAT,
      chem_fert_cost      FLOAT,
      org_fert_cost       FLOAT,
      pesticide_cost      FLOAT,
      dolomite_cost       FLOAT,
      equipment_cost      FLOAT,
      created_at          DATETIME DEFAULT GETDATE()
    );
  `);

  await pool.request().query(`
    CREATE TABLE SOIL_ASSESSMENTS (
      assessment_id INT IDENTITY(1,1) PRIMARY KEY,
      plot_id INT REFERENCES FARM_PLOTS(plot_id),
      ph_value FLOAT,
      organic_matter FLOAT,
      phosphorus FLOAT,
      potassium FLOAT,
      suitability_score FLOAT,
      suitability_class VARCHAR(10),
      predicted_yield FLOAT,
      predicted_revenue FLOAT,
      total_cost FLOAT,
      net_profit FLOAT,
      roi_pct FLOAT,
      break_even_yield FLOAT,
      improvement_steps NVARCHAR(MAX),
      created_at DATETIME DEFAULT GETDATE()
    );
  `);

  await pool.request().query(`
    CREATE TABLE YIELD_HISTORY (
      yield_id INT IDENTITY(1,1) PRIMARY KEY,
      plot_id INT REFERENCES FARM_PLOTS(plot_id),
      season_year NVARCHAR(10),
      actual_tons FLOAT,
      ccs_value FLOAT,
      created_at DATETIME DEFAULT GETDATE()
    );
  `);

  console.log('✅ All tables created!');

  // ─────────────────────────────────────────────
  // 2. DEDUPLICATE & INSERT FARMERS
  // ─────────────────────────────────────────────
  console.log('\n👥 Inserting FARMERS...');
  const farmerMap = new Map();
  for (const r of rows) {
    const qc = safeStr(r['เลขโควตา'], 20);
    if (!qc || farmerMap.has(qc)) continue;
    farmerMap.set(qc, {
      quota_code:   qc,
      full_name:    safeStr(r['ชื่อ'], 200),
      zone_code:    safeStr(r['โซน'], 10),
      section_code: safeStr(r['ส่วน'], 10),
      route_no:     safeInt(r['รูท']),
      nos_code:     safeStr(r['นอส.'], 20),
      nos_farmer:   safeStr(r['นอส_ชาวไร่'], 20),
      status:       safeInt(r['status']),
    });
  }

  const farmers = [...farmerMap.values()];
  let fCount = 0;
  const BATCH = 50;
  for (let i = 0; i < farmers.length; i += BATCH) {
    const batch = farmers.slice(i, i + BATCH);
    const req = pool.request();
    const values = batch.map((f, idx) => {
      req.input(`qc${idx}`,  sql.NVarChar, f.quota_code);
      req.input(`fn${idx}`,  sql.NVarChar, f.full_name);
      req.input(`zc${idx}`,  sql.NVarChar, f.zone_code);
      req.input(`sc${idx}`,  sql.NVarChar, f.section_code);
      req.input(`rn${idx}`,  sql.Int,      f.route_no);
      req.input(`nc${idx}`,  sql.NVarChar, f.nos_code);
      req.input(`nf${idx}`,  sql.NVarChar, f.nos_farmer);
      req.input(`st${idx}`,  sql.Int,      f.status);
      return `(@qc${idx},@fn${idx},@zc${idx},@sc${idx},@rn${idx},@nc${idx},@nf${idx},@st${idx})`;
    }).join(',');
    await req.query(`INSERT INTO FARMERS (quota_code,full_name,zone_code,section_code,route_no,nos_code,nos_farmer,status) VALUES ${values}`);
    fCount += batch.length;
    process.stdout.write(`\r  → ${fCount}/${farmers.length} farmers`);
  }
  console.log(`\n✅ ${fCount} FARMERS inserted`);

  // Build farmer lookup
  const fRes = await pool.request().query(`SELECT farmer_id, quota_code FROM FARMERS`);
  const farmerIdMap = new Map(fRes.recordset.map(r => [r.quota_code, r.farmer_id]));

  // ─────────────────────────────────────────────
  // 3. INSERT FARM_PLOTS
  // ─────────────────────────────────────────────
  console.log('\n🌾 Inserting FARM_PLOTS...');
  const plotCodes = new Set();
  let pCount = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH).filter(r => {
      const pc = safeStr(r['เลขแปลงintech'], 30);
      if (!pc || plotCodes.has(pc)) return false;
      plotCodes.add(pc);
      return true;
    });
    if (batch.length === 0) continue;

    const req = pool.request();
    const values = batch.map((r, idx) => {
      const pc = safeStr(r['เลขแปลงintech'], 30);
      const qc = safeStr(r['เลขโควตา'], 20);
      const fid = farmerIdMap.get(qc) || null;
      req.input(`pc${idx}`,   sql.NVarChar, pc);
      req.input(`fid${idx}`,  sql.Int,      fid);
      req.input(`sy${idx}`,   sql.NVarChar, safeStr(r['ปี'], 10));
      req.input(`ps${idx}`,   sql.NVarChar, safeStr(r['สถานะแปลง'], 50));
      req.input(`ct${idx}`,   sql.NVarChar, safeStr(r['ประเภทอ้อย'], 10));
      req.input(`ctn${idx}`,  sql.NVarChar, safeStr(r['ชื่อประเภทอ้อย'], 100));
      req.input(`ar${idx}`,   sql.Float,    safeNum(r['พื้นที่']));
      req.input(`ra${idx}`,   sql.Float,    safeNum(r['พื้นที่คงเหลือ']));
      req.input(`da${idx}`,   sql.Float,    safeNum(r['พื้นที่เสียหาย']));
      req.input(`ow${idx}`,   sql.NVarChar, safeStr(r['กรรมสิทธิ์'], 20));
      req.input(`pd${idx}`,   sql.Date,     excelDateToISO(r['วันปลูก']));
      req.input(`ca${idx}`,   sql.Int,      safeInt(r['อายุอ้อย']));
      req.input(`pdn${idx}`,  sql.NVarChar, safeStr(r['ปลูกเสร็จ'], 5));
      req.input(`cg${idx}`,   sql.NVarChar, safeStr(r['กลุ่มตัด'], 20));
      req.input(`qt${idx}`,   sql.NVarChar, safeStr(r['ประเภทคิว'], 50));
      req.input(`glq${idx}`,  sql.NVarChar, safeStr(r['โควตาหัวหน้ากลุ่มตัด'], 20));
      req.input(`gln${idx}`,  sql.NVarChar, safeStr(r['หัวหน้ากลุ่มตัด'], 200));
      req.input(`cgr${idx}`,  sql.NVarChar, safeStr(r['กลุ่มบำรุง'], 20));
      req.input(`lat${idx}`,  sql.Float,    safeNum(r['Lat']));
      req.input(`lng${idx}`,  sql.Float,    safeNum(r['Long']));
      req.input(`dk${idx}`,   sql.Float,    safeNum(r['ระยะห่างจากโรงงาน']));
      req.input(`el${idx}`,   sql.Int,      safeInt(r['ระดับพื้นที่']));
      req.input(`en${idx}`,   sql.NVarChar, safeStr(r['ชื่อระดับพื้นที่'], 50));
      req.input(`ty${idx}`,   sql.Float,    safeNum(r['เป้าหมายyield']));
      req.input(`tt${idx}`,   sql.Float,    safeNum(r['เป้าหมายปริมาณตัน']));
      req.input(`cy${idx}`,   sql.Float,    safeNum(r['ยืนยันประเมิน']));
      req.input(`cn${idx}`,   sql.Float,    safeNum(r['ยืนยันปริมาณตัน']));
      req.input(`at${idx}`,   sql.Float,    safeNum(r['ยืนยันเข้าหีบจริง']));
      req.input(`vn${idx}`,   sql.NVarChar, safeStr(r['ชื่อพันธุ์'], 100));
      req.input(`gp${idx}`,   sql.Float,    safeNum(r['%การงอก']));
      req.input(`ga${idx}`,   sql.Bit,      r['แปลงเกรดA'] ? 1 : 0);
      req.input(`it${idx}`,   sql.NVarChar, safeStr(r['itid'], 50));
      return `(@pc${idx},@fid${idx},@sy${idx},@ps${idx},@ct${idx},@ctn${idx},@ar${idx},@ra${idx},@da${idx},@ow${idx},@pd${idx},@ca${idx},@pdn${idx},@cg${idx},@qt${idx},@glq${idx},@gln${idx},@cgr${idx},@lat${idx},@lng${idx},@dk${idx},@el${idx},@en${idx},@ty${idx},@tt${idx},@cy${idx},@cn${idx},@at${idx},@vn${idx},@gp${idx},@ga${idx},@it${idx})`;
    }).join(',');

    const queryStr = `INSERT INTO FARM_PLOTS (plot_code,farmer_id,season_year,plot_status,cane_type,cane_type_name,area_rai,remaining_area,damaged_area,ownership,planting_date,cane_age_days,planting_done,cut_group,queue_type,group_leader_quota,group_leader_name,care_group,lat,lng,distance_km,elevation_level,elevation_name,target_yield,target_tons,confirmed_yield,confirmed_tons,actual_tons,variety_name,germination_pct,is_grade_a,itid) VALUES ${values}`;
    try {
      await req.query(queryStr);
    } catch (e) {
      console.error('FAILED QUERY:', queryStr);
      throw e;
    }
    pCount += batch.length;
    process.stdout.write(`\r  → ${pCount} plots`);
  }
  console.log(`\n✅ ${pCount} FARM_PLOTS inserted`);

  // ─────────────────────────────────────────────
  // 4. INSERT HARVEST_RECORDS
  // ─────────────────────────────────────────────
  console.log('\n🚜 Inserting HARVEST_RECORDS...');
  let hCount = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const req = pool.request();
    const values = batch.map((r, idx) => {
      req.input(`hpc${idx}`,  sql.NVarChar, safeStr(r['เลขแปลงintech'], 30));
      req.input(`haid${idx}`, sql.Int,      safeInt(r['idกิจกรรม']));
      req.input(`hkc${idx}`,  sql.NVarChar, safeStr(r['รหัสผู้คีย์กิจกรรม'], 20));
      req.input(`hkn${idx}`,  sql.NVarChar, safeStr(r['ชื่อผู้คีย์กิจกรรม'], 200));
      req.input(`hcd${idx}`,  sql.Date,     excelDateToISO(r['วันที่ยืนยัน']));
      req.input(`hcy${idx}`,  sql.Float,    safeNum(r['ยืนยันประเมิน']));
      req.input(`hct${idx}`,  sql.Float,    safeNum(r['ยืนยันปริมาณตัน']));
      req.input(`hat${idx}`,  sql.Float,    safeNum(r['ยืนยันเข้าหีบจริง']));
      req.input(`hft${idx}`,  sql.Float,    safeNum(r['อ้อยสด']));
      req.input(`hbt${idx}`,  sql.Float,    safeNum(r['อ้อยไฟ']));
      req.input(`hcs${idx}`,  sql.Float,    safeNum(r['CCS']));
      req.input(`hsc${idx}`,  sql.Bit,      r['ตัดพันธุ์จริง'] ? 1 : 0);
      req.input(`htl${idx}`,  sql.Float,    safeNum(r['ตันสูญเสีย']));
      return `(@hpc${idx},@haid${idx},@hkc${idx},@hkn${idx},@hcd${idx},@hcy${idx},@hct${idx},@hat${idx},@hft${idx},@hbt${idx},@hcs${idx},@hsc${idx},@htl${idx})`;
    }).join(',');
    await req.query(`INSERT INTO HARVEST_RECORDS (plot_code,activity_id,keyed_by_code,keyed_by_name,confirmed_date,confirmed_yield,confirmed_tons,actual_input_tons,fresh_cane_tons,burnt_cane_tons,ccs_value,is_seed_cut,tons_loss) VALUES ${values}`);
    hCount += batch.length;
    process.stdout.write(`\r  → ${hCount} records`);
  }
  console.log(`\n✅ ${hCount} HARVEST_RECORDS inserted`);

  // ─────────────────────────────────────────────
  // 5. INSERT FIELD_ACTIVITIES
  // ─────────────────────────────────────────────
  console.log('\n🌱 Inserting FIELD_ACTIVITIES...');
  let aCount = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const req = pool.request();
    const values = batch.map((r, idx) => {
      req.input(`apc${idx}`,  sql.NVarChar, safeStr(r['เลขแปลงintech'], 30));
      req.input(`asb${idx}`,  sql.NVarChar, safeStr(r['ไถระเบิดดินดาน'], 20));
      req.input(`asd${idx}`,  sql.Int,      safeInt(r['ความลึกระเบิดดินดาน']));
      req.input(`aoa${idx}`,  sql.NVarChar, safeStr(r['ใส่อินทรีย์'], 10));
      req.input(`aot${idx}`,  sql.NVarChar, safeStr(r['ประเภทปุ๋ยอินทรีย์'], 100));
      req.input(`aor${idx}`,  sql.Float,    safeNum(r['อัตราปุ๋ยอินทรีย์']));
      req.input(`aod${idx}`,  sql.Date,     excelDateToISO(r['วันที่ใส่ปุ๋ยอินทรีย์']));
      req.input(`ada${idx}`,  sql.NVarChar, safeStr(r['ใส่โดโลไมต์'], 10));
      req.input(`adr${idx}`,  sql.Float,    safeNum(r['อัตราโดโลไมต์']));
      req.input(`add${idx}`,  sql.Date,     excelDateToISO(r['วันที่ใส่โดโลไมต์']));
      req.input(`adn${idx}`,  sql.NVarChar, safeStr(r['ทำพื้นที่ระบายน้ำ'], 20));
      req.input(`ars${idx}`,  sql.NVarChar, safeStr(r['จัดการระยะร่องปลูก'], 20));
      req.input(`arsp${idx}`, sql.NVarChar, safeStr(r['ระยะร่องปลูก'], 50));
      req.input(`aws${idx}`,  sql.NVarChar, safeStr(r['วัชพืช'], 100));
      req.input(`adsn${idx}`, sql.NVarChar, safeStr(r['ชื่อโรคพืช'], 200));
      req.input(`apn${idx}`,  sql.NVarChar, safeStr(r['แมลงศัตรูพืช'], 200));
      req.input(`ahp${idx}`,  sql.NVarChar, safeStr(r['พูนโคน'], 10));
      req.input(`adm${idx}`,  sql.NVarChar, safeStr(r['ชื่อความเสียหายของพืช'], 200));
      req.input(`adma${idx}`, sql.Float,    safeNum(r['ปริมาณความเสียหายของพืช']));
      req.input(`af1${idx}`,  sql.NVarChar, safeStr(r['สูตรปุ๋ยรอบ1'], 50));
      req.input(`af1r${idx}`, sql.Float,    safeNum(r['อัตราปุ๋ย1']));
      req.input(`af1d${idx}`, sql.Date,     excelDateToISO(r['วันที่สูตรปุ๋ยใส่1']));
      req.input(`af2${idx}`,  sql.NVarChar, safeStr(r['สูตรปุ๋ยรอบ2'], 50));
      req.input(`af2r${idx}`, sql.Float,    safeNum(r['อัตราปุ๋ย2']));
      req.input(`af2d${idx}`, sql.Date,     excelDateToISO(r['วันที่สูตรปุ๋ยใส่2']));
      return `(@apc${idx},@asb${idx},@asd${idx},@aoa${idx},@aot${idx},@aor${idx},@aod${idx},@ada${idx},@adr${idx},@add${idx},@adn${idx},@ars${idx},@arsp${idx},@aws${idx},@adsn${idx},@apn${idx},@ahp${idx},@adm${idx},@adma${idx},@af1${idx},@af1r${idx},@af1d${idx},@af2${idx},@af2r${idx},@af2d${idx})`;
    }).join(',');
    await req.query(`INSERT INTO FIELD_ACTIVITIES (plot_code,subsoil_breaking,subsoil_depth,organic_applied,organic_type,organic_rate,organic_date,dolomite_applied,dolomite_rate,dolomite_date,drainage_done,row_spacing_done,row_spacing,weed_status,disease_name,pest_name,hill_piling,damage_name,damage_area,fert1_formula,fert1_rate,fert1_date,fert2_formula,fert2_rate,fert2_date) VALUES ${values}`);
    aCount += batch.length;
    process.stdout.write(`\r  → ${aCount} activities`);
  }
  console.log(`\n✅ ${aCount} FIELD_ACTIVITIES inserted`);

  // ─────────────────────────────────────────────
  // 6. INSERT PLOT_FINANCIALS
  // ─────────────────────────────────────────────
  console.log('\n💰 Inserting PLOT_FINANCIALS...');
  let finCount = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const req = pool.request();
    const values = batch.map((r, idx) => {
      req.input(`fpc${idx}`,  sql.NVarChar, safeStr(r['เลขแปลงintech'], 30));
      req.input(`fsa${idx}`,  sql.Float,    safeNum(r['เงินส่งเสริมที่อนุมัติ']));
      req.input(`fra${idx}`,  sql.Float,    safeNum(r['เงินค่าเช่าที่อนุมัติ']));
      req.input(`fcf${idx}`,  sql.Float,    safeNum(r['เงินค่าปุ๋ยเคมี']));
      req.input(`fof${idx}`,  sql.Float,    safeNum(r['เงินค่าปุ๋ยอินทรีย์']));
      req.input(`fps${idx}`,  sql.Float,    safeNum(r['เงินค่ายา/สารเคมี']));
      req.input(`fdc${idx}`,  sql.Float,    safeNum(r['เงินค่าโดโลไมต์']));
      req.input(`fec${idx}`,  sql.Float,    safeNum(r['เงินค่าอุปกรณ์']));
      return `(@fpc${idx},@fsa${idx},@fra${idx},@fcf${idx},@fof${idx},@fps${idx},@fdc${idx},@fec${idx})`;
    }).join(',');
    await req.query(`INSERT INTO PLOT_FINANCIALS (plot_code,subsidy_approved,rent_approved,chem_fert_cost,org_fert_cost,pesticide_cost,dolomite_cost,equipment_cost) VALUES ${values}`);
    finCount += batch.length;
    process.stdout.write(`\r  → ${finCount} records`);
  }
  console.log(`\n✅ ${finCount} PLOT_FINANCIALS inserted`);

  // ─────────────────────────────────────────────
  // 7. UPDATE FARMERS.total_area_rai
  // ─────────────────────────────────────────────
  await pool.request().query(`
    UPDATE f SET f.total_area_rai = agg.total
    FROM FARMERS f
    JOIN (
      SELECT farmer_id, SUM(area_rai) as total
      FROM FARM_PLOTS
      GROUP BY farmer_id
    ) agg ON f.farmer_id = agg.farmer_id
  `);
  console.log('✅ FARMERS.total_area_rai updated from plot data');

  // ─────────────────────────────────────────────
  // 8. POPULATE YIELD_HISTORY
  // ─────────────────────────────────────────────
  console.log('\n📈 Populating YIELD_HISTORY...');
  await pool.request().query(`
    INSERT INTO YIELD_HISTORY (plot_id, season_year, actual_tons, ccs_value)
    SELECT p.plot_id, p.season_year, h.actual_input_tons, h.ccs_value
    FROM FARM_PLOTS p
    JOIN HARVEST_RECORDS h ON p.plot_code = h.plot_code
    WHERE h.actual_input_tons > 0 OR h.ccs_value > 0
  `);
  console.log('✅ YIELD_HISTORY populated');

  await pool.close();
  console.log('\n🎉 Import complete!');
  console.log(`   Farmers: ${fCount}`);
  console.log(`   Plots:   ${pCount}`);
  console.log(`   Harvest: ${hCount}`);
  console.log(`   Field:   ${aCount}`);
  console.log(`   Finance: ${finCount}`);
}

run().catch(err => {
  console.error('\n❌ Import failed:', err.message);
  process.exit(1);
});
