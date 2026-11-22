const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requirePlotOwnership, BURIRAM_PROVINCE } = require('../middleware/requireRole');
const { evaluateSuitability } = require('../services/suitabilityEngine');
const { predictYield } = require('../services/yieldPrediction');
const { matchVarieties } = require('../utils/soil/varieties');
const { calculateEsgCarbon } = require('../utils/soil/esgCarbon');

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
  const { plot_id, ph_value, organic_matter, nitrogen, phosphorus, potassium } = req.body || {};

  const pool = await poolPromise;
  let areaRai = 1;
  if (plot_id) {
    const plotRes = await pool.request().input('plot_id', plot_id).input('buriram', BURIRAM_PROVINCE).query('SELECT AreaRai FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram');
    if (!plotRes.recordset.length) throw new AppError('Plot not found', 404);
    areaRai = plotRes.recordset[0].AreaRai || 1;

    // Persist the wizard's soil entry as a real SOIL_TESTS row — this is
    // genuine user-provided lab/field data, not fabricated from Excel.
    await pool.request()
      .input('plot_id', plot_id)
      .input('ph', ph_value ?? null)
      .input('om', organic_matter ?? null)
      .input('n', nitrogen ?? null)
      .input('p', phosphorus ?? null)
      .input('k', potassium ?? null)
      .query(`
        INSERT INTO SOIL_TESTS (PlotID, PH, OM, NitrogenN, PhosphorusP, PotassiumK, Source)
        VALUES (@plot_id, @ph, @om, @n, @p, @k, N'Farmer Wizard Manual Entry')
      `);
  }

  // Same defaults the original wizard used for physical factors it doesn't collect.
  const soilInput = {
    ph: ph_value, om: organic_matter, phosphorus, potassium,
    ec: 1, depth: 100, slope: 2, drainage: 'well', texture: 'loam',
  };

  const engineResult = await evaluateSuitability({ plotId: plot_id, soilInput, createdBy: req.user?.userId });
  if (engineResult.error) throw new AppError(engineResult.error);

  const { result, plan, totalScore, assessmentId, recommendations } = engineResult;

  // Yield/economics — STEP 16: no fixed base_yield fallback. Only computed
  // when this plot actually has yield history to derive a prediction from.
  let yieldPrediction = { insufficientData: true, reason: 'No plot_id given — cannot look up yield history.' };
  if (plot_id) {
    yieldPrediction = await predictYield(plot_id);
  }

  const totalCost = plan.costPerRai;
  let economics = { insufficientData: true, reason: yieldPrediction.reason || 'No predicted yield available for this plot yet.' };
  if (!yieldPrediction.insufficientData && yieldPrediction.predictedTons !== null) {
    const predictedRevenue = yieldPrediction.predictedTons * CANE_PRICE_PER_TON;
    const netProfit = predictedRevenue - totalCost;
    const roiPct = totalCost > 0 ? (netProfit / totalCost) * 100 : (netProfit > 0 ? 100 : 0);
    const breakEvenYield = totalCost / CANE_PRICE_PER_TON;
    economics = {
      insufficientData: false,
      predicted_yield: yieldPrediction.predictedYieldPerRai,
      predicted_tons: yieldPrediction.predictedTons,
      predicted_revenue: Number(predictedRevenue.toFixed(2)),
      net_profit: Number(netProfit.toFixed(2)),
      roi_pct: Number(roiPct.toFixed(2)),
      break_even_yield: Number(breakEvenYield.toFixed(2)),
      method: yieldPrediction.method,
    };
  }

  // Step 1 Innovation: Match Buriram Sugar R&D varieties & ESG carbon metrics
  const recommendedVarieties = matchVarieties({
    soilInput,
    suitabilityClass: result.overall,
    limitingFactors: result.limitingFactors,
  });

  const predictedYieldRai = (!yieldPrediction.insufficientData && yieldPrediction.predictedYieldPerRai)
    ? yieldPrediction.predictedYieldPerRai
    : 14;

  const esgCarbon = calculateEsgCarbon({
    areaRai,
    predictedYieldPerRai: predictedYieldRai,
    soilInput,
    plan,
  });

  res.json({
    assessment_id: assessmentId,
    suitability_score: totalScore !== null ? Number(totalScore.toFixed(2)) : null,
    suitability_class: result.overall,
    verdict: result.verdict,
    limiting_factors: result.limitingFactors,
    total_cost: totalCost,
    improvement_steps: plan.steps,
    recommendations,
    recommended_varieties: recommendedVarieties,
    esg_carbon: esgCarbon,
    ...economics,
  });
}));

module.exports = router;
