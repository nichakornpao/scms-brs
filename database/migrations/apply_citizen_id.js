/**
 * apply_citizen_id.js
 * Applies dbo.FARMERS.CitizenID schema migration and seeds 5 sample Ban Dan
 * Buriram Sugar (BRR) farmer accounts with valid 13-digit Citizen IDs
 * (Username = 13-digit CitizenID, Password = last 5 digits).
 */
const { poolPromise } = require('../../backend/db');
const {
  ensureCitizenIdSchema,
  withThaiChecksum,
  getDefaultFarmerPassword,
  syncFarmerUserAccount,
} = require('../../backend/utils/citizenId');

async function run() {
  const pool = await poolPromise;

  console.log('1. Applying CitizenID schema migration...');
  await ensureCitizenIdSchema(pool);

  await pool.request().query(`
    IF OBJECT_ID('dbo.stg_SugarcaneRaw', 'U') IS NOT NULL
       AND COL_LENGTH('dbo.stg_SugarcaneRaw', 'CitizenIDRaw') IS NULL
      ALTER TABLE dbo.stg_SugarcaneRaw ADD CitizenIDRaw NVARCHAR(50) NULL;
  `);
  console.log('   ✅ Schema verified: dbo.FARMERS.CitizenID + UX_FARMERS_CitizenID ready.');

  // Check if any farmers already have CitizenIDs assigned
  const existingCountRes = await pool.request().query(`
    SELECT COUNT(*) AS cnt FROM FARMERS WHERE CitizenID IS NOT NULL
  `);
  const existingCount = Number(existingCountRes.recordset[0].cnt || 0);

  if (existingCount > 0) {
    console.log(`   ℹ️ Already ${existingCount} farmer(s) with CitizenID in database. Skipping demo seed.`);
    const listRes = await pool.request().query(`
      SELECT TOP 10 f.FarmerID, f.QuotaCode, f.FullName, f.CitizenID, f.ZoneCode
      FROM FARMERS f
      WHERE f.CitizenID IS NOT NULL
      ORDER BY f.FarmerID
    `);
    console.table(listRes.recordset.map(r => ({
      FarmerID: r.FarmerID,
      QuotaCode: r.QuotaCode,
      FullName: r.FullName,
      Username_CitizenID: r.CitizenID,
      Password_Last5: getDefaultFarmerPassword(r.CitizenID),
    })));
    process.exit(0);
  }

  console.log('2. Assigning sample Buriram CitizenIDs to 5 real Ban Dan BRR farmers for testing...');
  const sampleFarmersRes = await pool.request().query(`
    SELECT TOP 5
      f.FarmerID, f.QuotaCode, f.FullName, f.ZoneCode,
      COUNT(p.PlotID) AS PlotCount,
      SUM(COALESCE(p.AreaRai, 0)) AS TotalRai
    FROM FARMERS f
    JOIN FARM_PLOTS p ON p.FarmerID = f.FarmerID
    WHERE p.Province = N'บุรีรัมย์'
      AND p.District = N'บ้านด่าน'
      AND p.Latitude IS NOT NULL
      AND p.Longitude IS NOT NULL
      AND f.CitizenID IS NULL
    GROUP BY f.FarmerID, f.QuotaCode, f.FullName, f.ZoneCode
    ORDER BY COUNT(p.PlotID) DESC, SUM(COALESCE(p.AreaRai, 0)) DESC
  `);

  const prefixes = [
    '131010012345', // -> last 5 digits easy to remember & valid Thai checksum
    '131010023456',
    '131010034567',
    '131010045678',
    '131010056789',
  ];

  const seeded = [];
  for (let i = 0; i < sampleFarmersRes.recordset.length; i++) {
    const farmer = sampleFarmersRes.recordset[i];
    const citizenId = withThaiChecksum(prefixes[i]);
    const farmerId = Number(farmer.FarmerID);

    await pool.request()
      .input('farmerId', farmerId)
      .input('citizenId', citizenId)
      .query(`
        UPDATE FARMERS
        SET CitizenID = @citizenId, UpdatedAt = SYSUTCDATETIME()
        WHERE FarmerID = @farmerId
      `);

    const syncRes = await syncFarmerUserAccount(pool, {
      farmerId,
      citizenId,
      fullName: farmer.FullName,
    });

    seeded.push({
      FarmerID: farmerId,
      QuotaCode: farmer.QuotaCode,
      FullName: farmer.FullName,
      Plots: farmer.PlotCount,
      Username_CitizenID: citizenId,
      Password_Last5: getDefaultFarmerPassword(citizenId),
      UserID: syncRes.userId,
    });
  }

  console.log('   ✅ Seeded sample Ban Dan BRR farmer accounts:');
  console.table(seeded);
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
