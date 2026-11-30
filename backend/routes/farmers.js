const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, assertOwnFarmerOrStaff, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();


// GET /api/farmers -> searchable, paginated farmer overview with their sugarcane profile
// System-wide list (every farmer) — restricted to staff roles; a FARMER
// account has no business browsing every other farmer's summary row.
router.get('/farmers', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(10, Number.parseInt(req.query.pageSize, 10) || 25));
  const search = String(req.query.search || '').trim();
  const zone = String(req.query.zone || '').trim();
  const district = String(req.query.district || '').trim();
  const subdistrict = String(req.query.subdistrict || '').trim();
  const caneType = String(req.query.caneType || '').trim();

  const pool = await poolPromise;
  const request = pool.request().input('offset', (page - 1) * pageSize).input('pageSize', pageSize).input('buriram', BURIRAM_PROVINCE);
  const filters = [];

  if (search) {
    request.input('search', `%${search}%`);
    filters.push('(f.QuotaCode LIKE @search OR f.FullName LIKE @search OR ps.PlotCode LIKE @search)');
  }
  if (zone) {
    request.input('zone', zone);
    filters.push('f.ZoneCode = @zone');
  }
  if (district) {
    request.input('district', district);
    filters.push('ps.District = @district');
  }
  if (subdistrict) {
    request.input('subdistrict', subdistrict);
    filters.push('ps.Subdistrict = @subdistrict');
  }
  if (caneType) {
    request.input('caneType', caneType);
    filters.push('(ps.TypeCode = @caneType OR ps.TypeName = @caneType)');
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  const result = await request.query(`
    ;WITH plot_summary AS (
      SELECT
        p.PlotID, p.PlotCode, p.FarmerID, p.AreaRai, p.District, p.Subdistrict,
        lc.TargetTons, st.TypeCode, st.TypeName, v.VarietyName,
        yh.ActualTons
      FROM FARM_PLOTS p
      OUTER APPLY (SELECT TOP 1 * FROM CULTIVATIONS c WHERE c.PlotID = p.PlotID ORDER BY c.SeasonYear DESC, c.CultivationID DESC) lc
      LEFT JOIN SUGARCANE_TYPES st ON st.SugarcaneTypeID = lc.SugarcaneTypeID
      LEFT JOIN SUGARCANE_VARIETIES v ON v.VarietyID = lc.VarietyID
      OUTER APPLY (SELECT TOP 1 ActualTons FROM YIELD_HISTORY y WHERE y.PlotID = p.PlotID ORDER BY y.SeasonYear DESC, y.YieldHistoryID DESC) yh
      WHERE p.Province = @buriram
    ),
    farmer_summary AS (
      SELECT
        f.FarmerID, f.QuotaCode, f.FullName, f.ZoneCode, f.SectionCode, f.RouteNo,
        COUNT(DISTINCT ps.PlotID) AS PlotCount,
        COALESCE(SUM(ps.AreaRai), 0) AS TotalAreaRai,
        COALESCE(SUM(ps.TargetTons), 0) AS TargetTons,
        COALESCE(SUM(ps.ActualTons), 0) AS ActualTons,
        STUFF((
          SELECT DISTINCT ', ' + ps2.TypeName
          FROM plot_summary ps2 WHERE ps2.FarmerID = f.FarmerID AND ps2.TypeName IS NOT NULL
          FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS CaneTypes,
        STUFF((
          SELECT DISTINCT ', ' + ps3.VarietyName
          FROM plot_summary ps3 WHERE ps3.FarmerID = f.FarmerID AND ps3.VarietyName IS NOT NULL
          FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Varieties
      FROM FARMERS f
      -- Phase 15: INNER JOIN (not LEFT) — a farmer with zero Buriram plots
      -- is out of this application's Buriram-only data scope entirely, not
      -- shown with a PlotCount of 0.
      JOIN plot_summary ps ON ps.FarmerID = f.FarmerID
      ${where}
      GROUP BY f.FarmerID, f.QuotaCode, f.FullName, f.ZoneCode, f.SectionCode, f.RouteNo
    )
    SELECT *, COUNT(*) OVER() AS TotalCount
    FROM farmer_summary
    ORDER BY TotalAreaRai DESC, FullName
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
  `);

  const farmers = result.recordset;
  res.json({
    data: farmers,
    page,
    pageSize,
    total: farmers.length ? farmers[0].TotalCount : 0,
  });
}));

// GET /api/farmers/filters -> distinct zones + districts + subdistricts +
// sugarcane types for dropdowns. Non-sensitive reference lookups — every
// authenticated role needs this to populate its own filter UI, including
// the Map page for a FARMER (Phase 8.5), so it isn't staff-restricted like
// the farmer list/detail endpoints that expose real personal/plot data.
//
// Phase 16: added district/subdistrict, cascaded from optional ?zone=/
// ?district= exactly the same way as /dashboard/filters, so the Map page
// (which calls this endpoint, not the staff-only dashboard one) uses the
// identical Zone -> District -> Subdistrict definition as the Dashboard.
router.get('/farmers/filters', authRequired, asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const { zone, district, subdistrict } = req.query;

  const districtRequest = pool.request().input('buriram', BURIRAM_PROVINCE);
  const districtClauses = ['p.District IS NOT NULL', 'p.Province = @buriram'];
  if (zone) { districtRequest.input('zone', String(zone)); districtClauses.push('f.ZoneCode = @zone'); }

  const subdistrictRequest = pool.request().input('buriram', BURIRAM_PROVINCE);
  const subdistrictClauses = ['p.Subdistrict IS NOT NULL', 'p.Province = @buriram'];
  if (zone) { subdistrictRequest.input('zone', String(zone)); subdistrictClauses.push('f.ZoneCode = @zone'); }
  if (district) { subdistrictRequest.input('district', String(district)); subdistrictClauses.push('p.District = @district'); }

  // Cane type is botanical master data, not inherently geographic, so with
  // no location filter selected the full active list is returned exactly
  // as before (this is also what the Farmers page still relies on — it
  // never sends zone/district/subdistrict here). But once a caller *has*
  // narrowed by zone/district/subdistrict (the Map page's cascade), the
  // cane-type list must narrow too — otherwise a combination that looks
  // selectable (e.g. Zone 02 + a subdistrict + a cane type that only grows
  // elsewhere) silently returns zero plots, which is exactly the kind of
  // "impossible but selectable" combination every other cascade in this
  // app already prevents. Scoped by each plot's most recent cultivation,
  // same definition GET /plots/map uses for its own caneType filter.
  const caneTypeRequest = pool.request().input('buriram', BURIRAM_PROVINCE);
  const caneTypeGeoScoped = !!(zone || district || subdistrict);
  const caneTypeClauses = ['p.Province = @buriram'];
  if (zone) { caneTypeRequest.input('zone', String(zone)); caneTypeClauses.push('f.ZoneCode = @zone'); }
  if (district) { caneTypeRequest.input('district', String(district)); caneTypeClauses.push('p.District = @district'); }
  if (subdistrict) { caneTypeRequest.input('subdistrict', String(subdistrict)); caneTypeClauses.push('p.Subdistrict = @subdistrict'); }

  const [zones, districts, subdistricts, caneTypes] = await Promise.all([
    // Phase 15: zones scoped to farmers who actually have a Buriram plot —
    // a zone that only exists among non-Buriram farmers must not appear as
    // a selectable option in this Buriram-only application.
    pool.request().input('buriram', BURIRAM_PROVINCE).query(`
      SELECT DISTINCT f.ZoneCode AS value
      FROM FARMERS f
      WHERE NULLIF(f.ZoneCode, '') IS NOT NULL
        AND EXISTS (SELECT 1 FROM FARM_PLOTS p WHERE p.FarmerID = f.FarmerID AND p.Province = @buriram)
      ORDER BY value
    `),
    districtRequest.query(`
      SELECT DISTINCT p.District AS value
      FROM FARM_PLOTS p JOIN FARMERS f ON f.FarmerID = p.FarmerID
      WHERE ${districtClauses.join(' AND ')} ORDER BY value
    `),
    subdistrictRequest.query(`
      SELECT DISTINCT p.Subdistrict AS value
      FROM FARM_PLOTS p JOIN FARMERS f ON f.FarmerID = p.FarmerID
      WHERE ${subdistrictClauses.join(' AND ')} ORDER BY value
    `),
    caneTypeGeoScoped
      ? caneTypeRequest.query(`
          SELECT DISTINCT st.TypeName AS value
          FROM FARM_PLOTS p
          JOIN FARMERS f ON f.FarmerID = p.FarmerID
          OUTER APPLY (SELECT TOP 1 * FROM CULTIVATIONS c WHERE c.PlotID = p.PlotID ORDER BY c.SeasonYear DESC, c.CultivationID DESC) lc
          JOIN SUGARCANE_TYPES st ON st.SugarcaneTypeID = lc.SugarcaneTypeID AND st.Active = 1
          WHERE ${caneTypeClauses.join(' AND ')} ORDER BY value
        `)
      : pool.request().query(`SELECT DISTINCT TypeName AS value FROM SUGARCANE_TYPES WHERE Active = 1 ORDER BY value`),
  ]);
  res.json({
    zones: zones.recordset.map((r) => r.value),
    districts: districts.recordset.map((r) => r.value),
    subdistricts: subdistricts.recordset.map((r) => r.value),
    caneTypes: caneTypes.recordset.map((r) => r.value),
  });
}));

// GET /api/farmers/:farmer_id/overview -> farmer and all associated plot data
router.get('/farmers/:farmer_id/overview', authRequired, asyncHandler(async (req, res) => {
  const farmerId = Number.parseInt(req.params.farmer_id, 10);
  if (!Number.isInteger(farmerId)) throw new AppError('Invalid farmer id');
  assertOwnFarmerOrStaff(req.user, farmerId);

  const pool = await poolPromise;
  const farmerResult = await pool.request().input('farmer_id', farmerId).input('buriram', BURIRAM_PROVINCE).query(`
    SELECT FarmerID, QuotaCode, FullName, ZoneCode, SectionCode, RouteNo, NosCode, NosFarmerCode, TotalAreaRai
    FROM FARMERS f WHERE FarmerID = @farmer_id
      AND EXISTS (SELECT 1 FROM FARM_PLOTS p WHERE p.FarmerID = f.FarmerID AND p.Province = @buriram)
  `);
  if (!farmerResult.recordset.length) throw new AppError('Farmer not found', 404);

  const plotsResult = await pool.request().input('farmer_id', farmerId).input('buriram', BURIRAM_PROVINCE).query(`
    SELECT
      p.PlotID, p.PlotCode, p.PlotStatus, p.AreaRai, p.RemainingAreaRai, p.DamagedAreaRai, p.Ownership,
      p.Latitude, p.Longitude, p.DistanceFromFactoryKm, p.Village, p.Subdistrict, p.District, p.Province,
      lc.SeasonYear, lc.PlantingDate, lc.CaneAgeDays, lc.TargetYieldPerRai, lc.TargetTons, lc.GerminationPct, lc.IsGradeA,
      st.TypeName AS CaneTypeName, v.VarietyName,
      sm.OrganicFertilizerType, sm.OrganicFertilizerRate, sm.DolomiteApplied, sm.DolomiteRate,
      h.ActualInputTons, h.FreshCaneTons, h.BurntCaneTons, h.CcsValue, h.ConfirmedTons,
      fin.SubsidyApproved, fin.RentApproved, fin.ChemFertCost, fin.OrgFertCost, fin.PesticideCost, fin.DolomiteCost, fin.EquipmentCost
    FROM FARM_PLOTS p
    OUTER APPLY (SELECT TOP 1 * FROM CULTIVATIONS c WHERE c.PlotID = p.PlotID ORDER BY c.SeasonYear DESC, c.CultivationID DESC) lc
    LEFT JOIN SUGARCANE_TYPES st ON st.SugarcaneTypeID = lc.SugarcaneTypeID
    LEFT JOIN SUGARCANE_VARIETIES v ON v.VarietyID = lc.VarietyID
    OUTER APPLY (SELECT TOP 1 * FROM SOIL_MANAGEMENT sm WHERE sm.PlotID = p.PlotID ORDER BY sm.SoilManagementID DESC) sm
    OUTER APPLY (SELECT TOP 1 * FROM HARVEST_RECORDS h WHERE h.PlotID = p.PlotID ORDER BY h.HarvestID DESC) h
    OUTER APPLY (SELECT TOP 1 * FROM PLOT_FINANCIALS fin WHERE fin.PlotID = p.PlotID ORDER BY fin.FinanceID DESC) fin
    WHERE p.FarmerID = @farmer_id AND p.Province = @buriram
    ORDER BY p.AreaRai DESC, p.PlotCode
  `);

  res.json({ farmer: farmerResult.recordset[0], plots: plotsResult.recordset });
}));

// GET /api/farmers/quota/:code -> farmer lookup by quota code (Farmer Wizard step 1)
router.get('/farmers/quota/:code', authRequired, asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const rawCode = String(req.params.code || '').trim();
  const paddedCode = /^\d+$/.test(rawCode) ? rawCode.padStart(10, '0') : rawCode;

  const result = await pool.request()
    .input('quota_code', rawCode)
    .input('padded_code', paddedCode)
    .input('buriram', BURIRAM_PROVINCE)
    .query(`
      SELECT FarmerID, QuotaCode, FullName, ZoneCode, SectionCode, NosCode, TotalAreaRai
      FROM FARMERS f
      WHERE (QuotaCode = @quota_code OR QuotaCode = @padded_code OR QuotaCode LIKE '%' + @quota_code)
        AND EXISTS (SELECT 1 FROM FARM_PLOTS p WHERE p.FarmerID = f.FarmerID AND p.Province = @buriram)
      ORDER BY TotalAreaRai DESC
    `);
  if (!result.recordset.length) throw new AppError('Farmer not found', 404);
  assertOwnFarmerOrStaff(req.user, result.recordset[0].FarmerID);
  res.json(result.recordset[0]);
}));

// GET /api/farmers/:farmer_id/plots -> plots for a farmer (Farmer Wizard step 2)
// Fixes the old bug: server.js referenced a non-existent column
// "distance_to_factory" — the real column, confirmed via SQL Server
// metadata, is FARM_PLOTS.DistanceFromFactoryKm.
router.get('/farmers/:farmer_id/plots', authRequired, asyncHandler(async (req, res) => {
  const farmerId = Number.parseInt(req.params.farmer_id, 10);
  if (!Number.isInteger(farmerId)) throw new AppError('Invalid farmer id');
  assertOwnFarmerOrStaff(req.user, farmerId);

  const pool = await poolPromise;
  const result = await pool.request().input('farmer_id', farmerId).input('buriram', BURIRAM_PROVINCE).query(`
    SELECT
      p.PlotID, p.PlotCode, p.PlotStatus, p.AreaRai, p.DistanceFromFactoryKm,
      p.Subdistrict, p.District, p.Province, p.Latitude, p.Longitude,
      lc.SeasonYear, lc.PlantingDate, lc.CaneAgeDays,
      st.TypeName AS CaneTypeName, v.VarietyName,
      y.ActualTons, y.CcsValue
    FROM FARM_PLOTS p
    OUTER APPLY (SELECT TOP 1 * FROM CULTIVATIONS c WHERE c.PlotID = p.PlotID ORDER BY c.SeasonYear DESC, c.CultivationID DESC) lc
    LEFT JOIN SUGARCANE_TYPES st ON st.SugarcaneTypeID = lc.SugarcaneTypeID
    LEFT JOIN SUGARCANE_VARIETIES v ON v.VarietyID = lc.VarietyID
    OUTER APPLY (SELECT TOP 1 ActualTons, CcsValue FROM YIELD_HISTORY yh WHERE yh.PlotID = p.PlotID ORDER BY yh.SeasonYear DESC, yh.YieldHistoryID DESC) y
    WHERE p.FarmerID = @farmer_id AND p.Province = @buriram
  `);
  res.json(result.recordset);
}));

module.exports = router;
