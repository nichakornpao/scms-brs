const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requirePlotOwnership, BURIRAM_PROVINCE } = require('../middleware/requireRole');
const { evaluateSuitability } = require('../services/suitabilityEngine');
const { predictYield, saveYieldPrediction } = require('../services/yieldPrediction');
const { matchVarieties } = require('../utils/soil/varieties');

const router = express.Router();

const CANE_PRICE_PER_TON = 1000; // unchanged from the original wizard economics (not a suitability threshold)

// GET /api/plots/:plot_id/suitability -> latest assessment + its recommendations
router.get('/plots/:plot_id/suitability', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const pool = await poolPromise;
  const assessmentRes = await pool.request().input('plot_id', plotId).query(`
    SELECT TOP 1 * FROM SUITABILITY_ASSESSMENTS WHERE PlotID = @plot_id ORDER BY AssessmentDate DESC, AssessmentID DESC
  `);
  if (!assessmentRes.recordset.length) return res.json(null);

  const assessment = assessmentRes.recordset[0];
  const recommendationsRes = await pool.request().input('id', assessment.AssessmentID).query(`
    SELECT * FROM RECOMMENDATIONS WHERE SuitabilityAssessmentID = @id ORDER BY Priority
  `);
  res.json({ assessment, recommendations: recommendationsRes.recordset });
}));

// POST /api/recommendation/calculate — legacy URL preserved from server.js.
// SQL and logic rewired to the normalized schema (STEP 15):
//   SOIL_TESTS + SUITABILITY_RULES + CULTIVATIONS + plot data -> suitabilityEngine
//   -> SUITABILITY_ASSESSMENTS + RECOMMENDATIONS
// No suitability threshold is hard-coded here — see services/suitabilityEngine.js.
router.post('/recommendation/calculate', authRequired, asyncHandler(async (req, res) => {
  const { plot_id, plot_ids, ph_value, organic_matter, nitrogen, phosphorus, potassium, source } = req.body || {};

  const targetPlotIds = Array.isArray(plot_ids) && plot_ids.length > 0
    ? plot_ids.map(id => Number(id)).filter(id => Number.isInteger(id))
    : (plot_id ? [Number(plot_id)] : []);
  const primaryPlotId = targetPlotIds[0] || null;

  const pool = await poolPromise;
  let totalAreaRai = 0;

  if (targetPlotIds.length > 0) {
    for (const pid of targetPlotIds) {
      const plotRes = await pool.request().input('plot_id', pid).input('buriram', BURIRAM_PROVINCE).query('SELECT AreaRai FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram');
      if (plotRes.recordset.length) {
        totalAreaRai += plotRes.recordset[0].AreaRai || 0;
        // Persist real SOIL_TESTS row for each selected plot
        await pool.request()
          .input('plot_id', pid)
          .input('ph', ph_value ?? null)
          .input('om', organic_matter ?? null)
          .input('n', nitrogen ?? null)
          .input('p', phosphorus ?? null)
          .input('k', potassium ?? null)
          .input('source', source || 'Farmer Wizard Manual Entry')
          .query(`
            INSERT INTO SOIL_TESTS (PlotID, PH, OM, NitrogenN, PhosphorusP, PotassiumK, Source)
            VALUES (@plot_id, @ph, @om, @n, @p, @k, @source)
          `);
      }
    }
  }

  const areaRai = totalAreaRai || 1;

  // Same defaults the original wizard used for physical factors it doesn't collect.
  const soilInput = {
    ph: ph_value, om: organic_matter, phosphorus, potassium,
    ec: 1, depth: 100, slope: 2, drainage: 'well', texture: 'loam',
  };

  const engineResult = await evaluateSuitability({ plotId: primaryPlotId, soilInput, createdBy: req.user?.userId });
  if (engineResult.error) throw new AppError(engineResult.error);

  const { result, plan, totalScore, assessmentId, recommendations } = engineResult;

  // If multiple plots were evaluated, attach assessment & recommendations to the other plots too
  if (targetPlotIds.length > 1 && assessmentId) {
    for (const otherPlotId of targetPlotIds.slice(1)) {
      try {
        await evaluateSuitability({ plotId: otherPlotId, soilInput, createdBy: req.user?.userId });
      } catch (e) {
        console.warn('Batch suitability secondary plot warning:', e.message);
      }
    }
  }

  // Yield/economics — STEP 16: no fixed base_yield fallback. Only computed
  // when this plot actually has yield history to derive a prediction from.
  let yieldPrediction = { insufficientData: true, reason: 'No plot_id given — cannot look up yield history.' };
  if (primaryPlotId) {
    yieldPrediction = await predictYield(primaryPlotId);
    if (!yieldPrediction.insufficientData && assessmentId) {
      await saveYieldPrediction(primaryPlotId, {
        ...yieldPrediction,
        suitabilityAssessmentId: assessmentId,
      });
    }
  }

  // Keep per-rai and whole-plot units strictly consistent.
  const costPerRai = plan.costPerRai;
  const totalPlotCost = plan.totalCost;
  let economics = { insufficientData: true, reason: yieldPrediction.reason || 'No predicted yield available for this plot yet.' };
  if (!yieldPrediction.insufficientData && yieldPrediction.predictedYieldPerRai !== null) {
    const predictedRevenuePerRai = yieldPrediction.predictedYieldPerRai * CANE_PRICE_PER_TON;
    const totalPredictedRevenue = yieldPrediction.predictedTons !== null
      ? yieldPrediction.predictedTons * CANE_PRICE_PER_TON
      : predictedRevenuePerRai * areaRai;
    const netProfitPerRai = predictedRevenuePerRai - costPerRai;
    const roiPct = costPerRai > 0 ? (netProfitPerRai / costPerRai) * 100 : (netProfitPerRai > 0 ? 100 : 0);
    const breakEvenYield = costPerRai / CANE_PRICE_PER_TON;
    economics = {
      insufficientData: false,
      predicted_yield: yieldPrediction.predictedYieldPerRai,
      predicted_tons: yieldPrediction.predictedTons,
      predicted_revenue: Number(predictedRevenuePerRai.toFixed(2)),
      total_predicted_revenue: Number(totalPredictedRevenue.toFixed(2)),
      net_profit: Number(netProfitPerRai.toFixed(2)),
      roi_pct: Number(roiPct.toFixed(2)),
      break_even_yield: Number(breakEvenYield.toFixed(2)),
      method: yieldPrediction.method,
    };
  }

  // Match Buriram Sugar R&D varieties based on rule-based soil profile
  const recommendedVarieties = matchVarieties({
    soilInput,
    suitabilityClass: result.overall,
    limitingFactors: result.limitingFactors,
  });

  res.json({
    assessment_id: assessmentId,
    area_rai: areaRai,
    suitability_score: totalScore !== null ? Number(totalScore.toFixed(2)) : null,
    suitability_class: result.overall,
    verdict: result.verdict,
    limiting_factors: result.limitingFactors,
    total_cost: costPerRai,
    total_plot_cost: totalPlotCost,
    improvement_steps: plan.steps,
    recommendations,
    recommended_varieties: recommendedVarieties,
    ...economics,
  });
}));

module.exports = router;
