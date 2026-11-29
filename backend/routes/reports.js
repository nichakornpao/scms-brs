const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();

// GET /api/reports/farmers -> top 100 Buriram farmers by total area.
router.get('/reports/farmers', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().input('buriram', BURIRAM_PROVINCE).query(`
    SELECT TOP 100
      f.QuotaCode AS quota_code, f.FullName AS full_name, f.ZoneCode AS zone_code,
      SUM(p.AreaRai) AS total_area_rai,
      COUNT(p.PlotID) AS plot_count
    FROM FARMERS f
    JOIN FARM_PLOTS p ON f.FarmerID = p.FarmerID AND p.Province = @buriram
    GROUP BY f.QuotaCode, f.FullName, f.ZoneCode
    ORDER BY total_area_rai DESC
  `);
  res.json(result.recordset);
}));

// GET /api/reports/soil-assessments -> suitability assessment history for Buriram plots.
router.get('/reports/soil-assessments', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().input('buriram', BURIRAM_PROVINCE).query(`
    SELECT TOP 100
      sa.AssessmentID AS assessment_id, sa.PlotID AS plot_id, p.FarmerID AS farmer_id,
      st.PH AS ph_value, st.OM AS organic_matter, st.PhosphorusP AS phosphorus, st.PotassiumK AS potassium,
      sa.TotalScore AS suitability_score, sa.SuitabilityLevel AS suitability_class,
      yp.PredictedYieldPerRai AS predicted_yield, yp.PredictedTons AS predicted_tons,
      sa.CreatedAt AS created_at
    FROM SUITABILITY_ASSESSMENTS sa
    JOIN FARM_PLOTS p ON p.PlotID = sa.PlotID AND p.Province = @buriram
    OUTER APPLY (SELECT TOP 1 * FROM SOIL_TESTS s WHERE s.PlotID = sa.PlotID ORDER BY s.TestDate DESC, s.SoilTestID DESC) st
    OUTER APPLY (SELECT TOP 1 * FROM YIELD_PREDICTIONS y WHERE y.SuitabilityAssessmentID = sa.AssessmentID ORDER BY y.PredictionID DESC) yp
    ORDER BY sa.CreatedAt DESC
  `);
  res.json(result.recordset);
}));

// GET /api/reports/financials-by-zone -> real subsidy and input cost summary grouped by zone.
router.get('/reports/financials-by-zone', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().input('buriram', BURIRAM_PROVINCE).query(`
    SELECT
      COALESCE(f.ZoneCode, N'ไม่ระบุโซน') AS zone_code,
      COUNT(DISTINCT pf.PlotID) AS plot_count,
      SUM(COALESCE(pf.SubsidyApproved, 0)) AS total_subsidy,
      SUM(COALESCE(pf.RentApproved, 0)) AS total_rent,
      SUM(
        COALESCE(pf.ChemFertCost, 0) +
        COALESCE(pf.OrgFertCost, 0) +
        COALESCE(pf.PesticideCost, 0) +
        COALESCE(pf.DolomiteCost, 0) +
        COALESCE(pf.EquipmentCost, 0)
      ) AS total_input_cost
    FROM PLOT_FINANCIALS pf
    JOIN FARM_PLOTS p ON p.PlotID = pf.PlotID AND p.Province = @buriram
    JOIN FARMERS f ON f.FarmerID = p.FarmerID
    GROUP BY COALESCE(f.ZoneCode, N'ไม่ระบุโซน')
    ORDER BY total_subsidy DESC, plot_count DESC
  `);
  res.json(result.recordset);
}));

module.exports = router;
