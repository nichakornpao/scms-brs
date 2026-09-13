/**
 * yieldPrediction.js (Phase 4, STEP 16)
 *
 * Deliberately separate from suitabilityEngine.js. Derives a predicted
 * yield from this plot's own YIELD_HISTORY, adjusted by its latest
 * SUITABILITY_ASSESSMENTS level when one exists. Never falls back to a
 * fixed base_yield constant (the old server.js used base_yield = 15) — if
 * there isn't enough history, the caller gets insufficientData: true and an
 * explicit reason instead of a fabricated number.
 */
const { poolPromise } = require('../db');

const SUITABILITY_MULTIPLIER = { S1: 1.1, S2: 1.0, S3: 0.85, N: 0.6 };

async function predictYield(plotId) {
  const pool = await poolPromise;

  const plotRes = await pool.request().input('plot_id', plotId).query('SELECT PlotID, AreaRai FROM FARM_PLOTS WHERE PlotID = @plot_id');
  if (!plotRes.recordset.length) return { notFound: true };
  const areaRai = plotRes.recordset[0].AreaRai;

  const [historyRes, cultivationRes, suitabilityRes] = await Promise.all([
    pool.request().input('plot_id', plotId).query(`
      SELECT TOP 5 SeasonYear, ActualTons FROM YIELD_HISTORY
      WHERE PlotID = @plot_id AND ActualTons IS NOT NULL
      ORDER BY SeasonYear DESC, YieldHistoryID DESC
    `),
    pool.request().input('plot_id', plotId).query(`
      SELECT TOP 1 CultivationID, TargetYieldPerRai, TargetTons FROM CULTIVATIONS
      WHERE PlotID = @plot_id ORDER BY SeasonYear DESC, CultivationID DESC
    `),
    pool.request().input('plot_id', plotId).query(`
      SELECT TOP 1 AssessmentID, SuitabilityLevel FROM SUITABILITY_ASSESSMENTS
      WHERE PlotID = @plot_id ORDER BY AssessmentDate DESC, AssessmentID DESC
    `),
  ]);

  const history = historyRes.recordset;
  const cultivation = cultivationRes.recordset[0] || null;
  const suitability = suitabilityRes.recordset[0] || null;

  if (history.length === 0) {
    return {
      notFound: false,
      insufficientData: true,
      reason: 'No YIELD_HISTORY records exist for this plot yet — a data-driven prediction cannot be derived. Provide at least one harvested season before requesting a prediction.',
      targetYieldPerRai: cultivation?.TargetYieldPerRai ?? null,
      targetTons: cultivation?.TargetTons ?? null,
      cultivationId: cultivation?.CultivationID ?? null,
      suitabilityAssessmentId: suitability?.AssessmentID ?? null,
    };
  }

  const avgActualTons = history.reduce((sum, h) => sum + Number(h.ActualTons), 0) / history.length;
  const historicalYieldPerRai = areaRai ? avgActualTons / areaRai : null;
  const multiplier = suitability ? (SUITABILITY_MULTIPLIER[suitability.SuitabilityLevel] ?? 1.0) : 1.0;

  return {
    notFound: false,
    insufficientData: false,
    method: suitability
      ? 'yield-history-average x suitability-multiplier'
      : 'yield-history-average (no suitability yet)', // must fit YIELD_PREDICTIONS.PredictionMethod NVARCHAR(50)
    historySeasonsUsed: history.length,
    avgActualTons: Number(avgActualTons.toFixed(2)),
    predictedTons: Number((avgActualTons * multiplier).toFixed(2)),
    predictedYieldPerRai: historicalYieldPerRai !== null ? Number((historicalYieldPerRai * multiplier).toFixed(2)) : null,
    targetYieldPerRai: cultivation?.TargetYieldPerRai ?? null,
    targetTons: cultivation?.TargetTons ?? null,
    suitabilityLevel: suitability?.SuitabilityLevel ?? null,
    cultivationId: cultivation?.CultivationID ?? null,
    suitabilityAssessmentId: suitability?.AssessmentID ?? null,
  };
}

async function saveYieldPrediction(plotId, prediction) {
  const pool = await poolPromise;
  const insertResult = await pool.request()
    .input('plot_id', plotId)
    .input('cultivationId', prediction.cultivationId || null)
    .input('suitabilityAssessmentId', prediction.suitabilityAssessmentId || null)
    .input('targetYieldPerRai', prediction.targetYieldPerRai)
    .input('predictedYieldPerRai', prediction.predictedYieldPerRai ?? null)
    .input('predictedTons', prediction.predictedTons ?? null)
    .input('method', prediction.insufficientData ? 'insufficient-data' : prediction.method)
    .query(`
      INSERT INTO YIELD_PREDICTIONS (PlotID, CultivationID, SuitabilityAssessmentID, TargetYieldPerRai, PredictedYieldPerRai, PredictedTons, PredictionMethod)
      OUTPUT INSERTED.PredictionID
      VALUES (@plot_id, @cultivationId, @suitabilityAssessmentId, @targetYieldPerRai, @predictedYieldPerRai, @predictedTons, @method)
    `);
  return insertResult.recordset[0].PredictionID;
}

module.exports = { predictYield, saveYieldPrediction };
