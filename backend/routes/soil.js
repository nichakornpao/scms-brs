const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, requirePlotOwnership, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();


function requirePlotId(req) {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');
  return plotId;
}

// ── SOIL_TESTS (STEP 7) ──────────────────────────────────────────────────
// The source Excel has no pH/OM/N/P/K data (confirmed in Phase 1's audit) —
// this endpoint only ever returns what's actually been recorded (Farmer
// Wizard entry or lab data later), never a fabricated value.

// GET /api/plots/:plot_id/soil -> latest soil test
router.get('/plots/:plot_id/soil', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = requirePlotId(req);
  const pool = await poolPromise;
  const result = await pool.request().input('plot_id', plotId).query(`
    SELECT TOP 1 SoilTestID, PlotID, CultivationID, TestDate, PH, OM, NitrogenN, PhosphorusP, PotassiumK,
           MoisturePct, SampleDepthCm, Notes, Source, CreatedAt, UpdatedAt
    FROM SOIL_TESTS WHERE PlotID = @plot_id ORDER BY TestDate DESC, SoilTestID DESC
  `);
  res.json(result.recordset[0] || null);
}));

// GET /api/plots/:plot_id/soil/history -> full soil test history
router.get('/plots/:plot_id/soil/history', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = requirePlotId(req);
  const pool = await poolPromise;
  const result = await pool.request().input('plot_id', plotId).query(`
    SELECT SoilTestID, PlotID, CultivationID, TestDate, PH, OM, NitrogenN, PhosphorusP, PotassiumK,
           MoisturePct, SampleDepthCm, Notes, Source, CreatedAt
    FROM SOIL_TESTS WHERE PlotID = @plot_id ORDER BY TestDate DESC, SoilTestID DESC
  `);
  res.json(result.recordset);
}));

// POST /api/plots/:plot_id/soil -> record a new soil test
router.post('/plots/:plot_id/soil', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const plotId = requirePlotId(req);
  const { cultivationId, testDate, ph, om, nitrogenN, phosphorusP, potassiumK, moisturePct, sampleDepthCm, notes, source } = req.body || {};

  const pool = await poolPromise;
  const plotExists = await pool.request().input('plot_id', plotId).input('buriram', BURIRAM_PROVINCE).query('SELECT 1 FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram');
  if (!plotExists.recordset.length) throw new AppError('Plot not found', 404);

  const result = await pool.request()
    .input('plot_id', plotId)
    .input('cultivationId', cultivationId ?? null)
    .input('testDate', testDate || new Date().toISOString().split('T')[0])
    .input('ph', ph ?? null)
    .input('om', om ?? null)
    .input('nitrogenN', nitrogenN ?? null)
    .input('phosphorusP', phosphorusP ?? null)
    .input('potassiumK', potassiumK ?? null)
    .input('moisturePct', moisturePct ?? null)
    .input('sampleDepthCm', sampleDepthCm ?? null)
    .input('notes', notes ?? null)
    .input('source', source || 'Farmer Wizard Manual Entry')
    .query(`
      INSERT INTO SOIL_TESTS (PlotID, CultivationID, TestDate, PH, OM, NitrogenN, PhosphorusP, PotassiumK, MoisturePct, SampleDepthCm, Notes, Source)
      OUTPUT INSERTED.*
      VALUES (@plot_id, @cultivationId, @testDate, @ph, @om, @nitrogenN, @phosphorusP, @potassiumK, @moisturePct, @sampleDepthCm, @notes, @source)
    `);
  res.status(201).json(result.recordset[0]);
}));

// ── SOIL_MANAGEMENT (STEP 8) ──────────────────────────────────────────────

// GET /api/plots/:plot_id/soil-management
router.get('/plots/:plot_id/soil-management', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = requirePlotId(req);
  const pool = await poolPromise;
  const result = await pool.request().input('plot_id', plotId).query(`
    SELECT SoilManagementID, PlotID, UseDryHerbicide, DeepTillageDone, DeepTillageDepthCm,
           OrganicFertilizerApplied, OrganicFertilizerType, OrganicFertilizerRate, OrganicFertilizerDate,
           DolomiteApplied, DolomiteRate, DolomiteDate, DrainageManaged, RowSpacingManaged, RowSpacing,
           EarthingUpDone, StoolSplitDone, StoolSplitFertilizerRate, WeedStatus, CreatedAt, UpdatedAt
    FROM SOIL_MANAGEMENT WHERE PlotID = @plot_id ORDER BY SoilManagementID DESC
  `);
  res.json(result.recordset);
}));

// POST /api/plots/:plot_id/soil-management
router.post('/plots/:plot_id/soil-management', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const plotId = requirePlotId(req);
  const b = req.body || {};

  const pool = await poolPromise;
  const plotExists = await pool.request().input('plot_id', plotId).input('buriram', BURIRAM_PROVINCE).query('SELECT 1 FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram');
  if (!plotExists.recordset.length) throw new AppError('Plot not found', 404);

  const result = await pool.request()
    .input('plot_id', plotId)
    .input('useDryHerbicide', b.useDryHerbicide ?? null)
    .input('deepTillageDone', b.deepTillageDone ?? null)
    .input('deepTillageDepthCm', b.deepTillageDepthCm ?? null)
    .input('organicFertilizerApplied', b.organicFertilizerApplied ?? null)
    .input('organicFertilizerType', b.organicFertilizerType ?? null)
    .input('organicFertilizerRate', b.organicFertilizerRate ?? null)
    .input('organicFertilizerDate', b.organicFertilizerDate ?? null)
    .input('dolomiteApplied', b.dolomiteApplied ?? null)
    .input('dolomiteRate', b.dolomiteRate ?? null)
    .input('dolomiteDate', b.dolomiteDate ?? null)
    .input('drainageManaged', b.drainageManaged ?? null)
    .input('rowSpacingManaged', b.rowSpacingManaged ?? null)
    .input('rowSpacing', b.rowSpacing ?? null)
    .input('earthingUpDone', b.earthingUpDone ?? null)
    .input('stoolSplitDone', b.stoolSplitDone ?? null)
    .input('stoolSplitFertilizerRate', b.stoolSplitFertilizerRate ?? null)
    .input('weedStatus', b.weedStatus ?? null)
    .query(`
      INSERT INTO SOIL_MANAGEMENT (
        PlotID, UseDryHerbicide, DeepTillageDone, DeepTillageDepthCm,
        OrganicFertilizerApplied, OrganicFertilizerType, OrganicFertilizerRate, OrganicFertilizerDate,
        DolomiteApplied, DolomiteRate, DolomiteDate, DrainageManaged, RowSpacingManaged, RowSpacing,
        EarthingUpDone, StoolSplitDone, StoolSplitFertilizerRate, WeedStatus
      )
      OUTPUT INSERTED.*
      VALUES (
        @plot_id, @useDryHerbicide, @deepTillageDone, @deepTillageDepthCm,
        @organicFertilizerApplied, @organicFertilizerType, @organicFertilizerRate, @organicFertilizerDate,
        @dolomiteApplied, @dolomiteRate, @dolomiteDate, @drainageManaged, @rowSpacingManaged, @rowSpacing,
        @earthingUpDone, @stoolSplitDone, @stoolSplitFertilizerRate, @weedStatus
      )
    `);
  res.status(201).json(result.recordset[0]);
}));

module.exports = router;
