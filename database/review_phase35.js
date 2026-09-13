/**
 * database/review_phase35.js
 *
 * PHASE 3.5 — read-only data-issue review. Every query in this file is a
 * SELECT against SCMS_BRS_DEV. Nothing is inserted, updated, or deleted.
 * SCMS_BRS is never referenced.
 *
 * Writes each report as UTF-8 JSON under database/reports/ so Thai text is
 * preserved exactly (sqlcmd's console output was found to replace Thai
 * characters with literal '?' under this environment's codepage, even
 * though the underlying data is stored correctly — verified via
 * LEN()/DATALENGTH() earlier. Node + fs writes real UTF-8 bytes.)
 */
const fs = require('fs');
const path = require('path');
const sql = require(path.join(__dirname, '..', 'backend', 'node_modules', 'mssql', 'msnodesqlv8'));

const DEV_DB_CONFIG = {
  connectionString:
    'Driver={ODBC Driver 18 for SQL Server};Server=localhost;Database=SCMS_BRS_DEV;Trusted_Connection=yes;TrustServerCertificate=yes;',
};

const OUT_DIR = path.join(__dirname, 'reports');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR);

function writeJson(name, data) {
  fs.writeFileSync(path.join(OUT_DIR, name), JSON.stringify(data, null, 2), 'utf8');
  console.log(`Wrote ${name} (${Array.isArray(data) ? data.length : 1} record(s))`);
}

async function run() {
  const pool = await new sql.ConnectionPool(DEV_DB_CONFIG).connect();
  console.log('Connected to SCMS_BRS_DEV (read-only review).');

  // ── 1. DUPLICATE_PLOT_REVIEW ──────────────────────────────────────────
  const dupRows = await pool.request().query(`
    SELECT * FROM dbo.stg_SugarcaneRaw WHERE PlotCodeIntech = N'02-0000256433-9003' ORDER BY StagingID
  `);
  writeJson('DUPLICATE_PLOT_REVIEW.json', dupRows.recordset);

  // ── 2. QUOTA_CONFLICT_REVIEW ──────────────────────────────────────────
  const conflictQuotas = await pool.request().query(`
    SELECT QuotaCodeRaw
    FROM dbo.stg_SugarcaneRaw
    WHERE QuotaCodeRaw IS NOT NULL
    GROUP BY QuotaCodeRaw
    HAVING COUNT(DISTINCT LTRIM(RTRIM(FullNameRaw))) > 1 OR COUNT(DISTINCT LTRIM(RTRIM(ZoneCodeRaw))) > 1
  `);
  const quotaList = conflictQuotas.recordset.map((r) => r.QuotaCodeRaw);
  console.log(`Found ${quotaList.length} conflicting quota codes. Pulling detail rows...`);

  const allDetailRows = await pool.request().query(`
    SELECT QuotaCodeRaw, FullNameRaw, ZoneCodeRaw, SectionCodeRaw, SourceRowNumber, StagingID
    FROM dbo.stg_SugarcaneRaw
    WHERE QuotaCodeRaw IN (SELECT QuotaCodeRaw FROM dbo.stg_SugarcaneRaw
      WHERE QuotaCodeRaw IS NOT NULL
      GROUP BY QuotaCodeRaw
      HAVING COUNT(DISTINCT LTRIM(RTRIM(FullNameRaw))) > 1 OR COUNT(DISTINCT LTRIM(RTRIM(ZoneCodeRaw))) > 1)
    ORDER BY QuotaCodeRaw, SourceRowNumber
  `);

  const byQuota = new Map();
  for (const r of allDetailRows.recordset) {
    if (!byQuota.has(r.QuotaCodeRaw)) byQuota.set(r.QuotaCodeRaw, []);
    byQuota.get(r.QuotaCodeRaw).push(r);
  }

  const quotaConflictReport = [...byQuota.entries()].map(([quotaCode, rows]) => {
    const nameCounts = new Map();
    const zoneCounts = new Map();
    for (const r of rows) {
      const n = (r.FullNameRaw || '').trim();
      const z = (r.ZoneCodeRaw || '').trim();
      nameCounts.set(n, (nameCounts.get(n) || 0) + 1);
      zoneCounts.set(z, (zoneCounts.get(z) || 0) + 1);
    }
    const sorted = rows.slice().sort((a, b) => a.SourceRowNumber - b.SourceRowNumber);
    return {
      QuotaCode: quotaCode,
      RowCount: rows.length,
      Names: [...nameCounts.entries()].map(([value, count]) => ({ value, count })),
      Zones: [...zoneCounts.entries()].map(([value, count]) => ({ value, count })),
      FirstOccurrence: { SourceRowNumber: sorted[0].SourceRowNumber, FullName: sorted[0].FullNameRaw, Zone: sorted[0].ZoneCodeRaw },
      LatestOccurrence: { SourceRowNumber: sorted[sorted.length - 1].SourceRowNumber, FullName: sorted[sorted.length - 1].FullNameRaw, Zone: sorted[sorted.length - 1].ZoneCodeRaw },
    };
  });
  writeJson('QUOTA_CONFLICT_REVIEW.json', quotaConflictReport);

  // Summary stats for the chat report (avoid needing to read all 709 in full)
  const nameConflictCount = quotaConflictReport.filter((q) => q.Names.length > 1).length;
  const zoneConflictCount = quotaConflictReport.filter((q) => q.Zones.length > 1).length;
  const bothConflictCount = quotaConflictReport.filter((q) => q.Names.length > 1 && q.Zones.length > 1).length;
  const rowCountDist = {};
  for (const q of quotaConflictReport) rowCountDist[q.RowCount] = (rowCountDist[q.RowCount] || 0) + 1;
  writeJson('QUOTA_CONFLICT_SUMMARY.json', {
    totalConflictingQuotaCodes: quotaConflictReport.length,
    nameConflictCount,
    zoneConflictCount,
    bothConflictCount,
    distributionByRowCount: rowCountDist,
    sampleTop10ByRowCount: quotaConflictReport.slice().sort((a, b) => b.RowCount - a.RowCount).slice(0, 10),
  });

  // ── 3. CUTTING_DATE_ANOMALY ───────────────────────────────────────────
  const cuttingAnomaly = await pool.request().query(`
    SELECT s.StagingID, s.PlotCodeIntech, s.SeasonYearRaw, s.StartCuttingDateRaw, s.FinishCuttingDateRaw,
           s.ConfirmedDateRaw, s.ConfirmedTonsRaw, s.ActualInputTonsRaw, s.CcsValueRaw, s.CutStatusFarmerRaw, s.CutStatusNssRaw,
           h.HarvestID, h.ConfirmedDate, h.ActualInputTons, h.StartCuttingDate, h.FinishCuttingDate,
           c.CultivationID, c.SeasonYear, c.PlantingDate
    FROM dbo.stg_SugarcaneRaw s
    JOIN dbo.FARM_PLOTS p ON p.PlotCode = s.PlotCodeIntech
    LEFT JOIN dbo.HARVEST_RECORDS h ON h.PlotID = p.PlotID
    LEFT JOIN dbo.CULTIVATIONS c ON c.PlotID = p.PlotID
    WHERE s.StagingID IN (23756, 22195, 26145, 8262, 26047, 5599)
    ORDER BY s.StagingID
  `);
  writeJson('CUTTING_DATE_ANOMALY.json', cuttingAnomaly.recordset);

  // ── 4. CROP_LOSS mapping evidence ─────────────────────────────────────
  const cropLossCodeCounts = await pool.request().query(`
    SELECT code, COUNT(*) AS Occurrences FROM (
      SELECT CropLossId1Raw AS code FROM dbo.stg_SugarcaneRaw WHERE CropLossId1Raw IS NOT NULL
      UNION ALL SELECT CropLossId2Raw FROM dbo.stg_SugarcaneRaw WHERE CropLossId2Raw IS NOT NULL
      UNION ALL SELECT CropLossId3Raw FROM dbo.stg_SugarcaneRaw WHERE CropLossId3Raw IS NOT NULL
    ) x GROUP BY code ORDER BY code
  `);
  const damagePctStats = await pool.request().query(`
    SELECT COUNT(*) AS N, MIN(DamagePercentage) AS MinVal, MAX(DamagePercentage) AS MaxVal, AVG(DamagePercentage) AS AvgVal,
           SUM(CASE WHEN DamagePercentage > 100 THEN 1 ELSE 0 END) AS OverHundredCount
    FROM dbo.CROP_LOSSES WHERE DamagePercentage IS NOT NULL
  `);
  const damageDistinctSample = await pool.request().query(`
    SELECT DISTINCT TOP 30 DamagePercentage FROM dbo.CROP_LOSSES WHERE DamagePercentage IS NOT NULL ORDER BY DamagePercentage
  `);
  const damagedAreaCompare = await pool.request().query(`
    SELECT COUNT(*) AS N, MIN(DamagedAreaRai) AS MinVal, MAX(DamagedAreaRai) AS MaxVal, AVG(DamagedAreaRai) AS AvgVal
    FROM dbo.CROP_LOSSES WHERE DamagedAreaRai IS NOT NULL
  `);
  writeJson('CROP_LOSS_MAPPING.json', {
    codeOccurrences: cropLossCodeCounts.recordset,
    damagePercentageStats: damagePctStats.recordset[0],
    damagePercentageDistinctSample: damageDistinctSample.recordset.map((r) => r.DamagePercentage),
    damagedAreaRaiStats: damagedAreaCompare.recordset[0],
    lookupSearchResult: 'NOT FOUND in: live SCMS_BRS tables, any SQL script in database/sql/, source Excel (all 3 sheets: สำเนา, Sheet4, Sheet5), or any application source file (backend/, cane-soil-main/, frontend/src/) — see repo-wide grep for "crop_loss"/"ความเสียหาย".',
  });

  await pool.close();
  console.log('Phase 3.5 review complete. Reports in database/reports/.');
}

run().catch((err) => {
  console.error('Review failed:', err.message);
  process.exit(1);
});
