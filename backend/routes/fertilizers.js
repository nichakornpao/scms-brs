const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, requirePlotOwnership, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();


// GET /api/fertilizers -> master list
router.get('/fertilizers', authRequired, asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().query(`
    SELECT FertilizerID, FertilizerName, FertilizerType, Formula, Unit, Active
    FROM FERTILIZERS WHERE Active = 1 ORDER BY FertilizerType, FertilizerName
  `);
  res.json(result.recordset);
}));

// GET /api/plots/:plot_id/fertilizers -> application history (transaction rows, not fert1-4 columns)
router.get('/plots/:plot_id/fertilizers', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const pool = await poolPromise;
  const result = await pool.request().input('plot_id', plotId).query(`
    SELECT fa.ApplicationID, fa.PlotID, fa.RoundNo, fa.ApplicationDate, fa.Rate, fa.Unit, fa.Notes,
           f.FertilizerID, f.FertilizerName, f.FertilizerType, f.Formula
    FROM FERTILIZER_APPLICATIONS fa
    JOIN FERTILIZERS f ON f.FertilizerID = fa.FertilizerID
    WHERE fa.PlotID = @plot_id
    ORDER BY fa.ApplicationDate DESC, fa.ApplicationID DESC
  `);
  res.json(result.recordset);
}));

// POST /api/plots/:plot_id/fertilizers -> record one application (round optional)
router.post('/plots/:plot_id/fertilizers', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const { fertilizerId, roundNo, applicationDate, rate, unit, notes } = req.body || {};
  if (!fertilizerId) throw new AppError('fertilizerId is required');

  const pool = await poolPromise;
  const [plotExists, fertExists] = await Promise.all([
    pool.request().input('plot_id', plotId).input('buriram', BURIRAM_PROVINCE).query('SELECT 1 FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram'),
    pool.request().input('fid', fertilizerId).query('SELECT 1 FROM FERTILIZERS WHERE FertilizerID = @fid'),
  ]);
  if (!plotExists.recordset.length) throw new AppError('Plot not found', 404);
  if (!fertExists.recordset.length) throw new AppError('Fertilizer not found', 404);

  const result = await pool.request()
    .input('plot_id', plotId)
    .input('fertilizerId', fertilizerId)
    .input('roundNo', roundNo ?? null)
    .input('applicationDate', applicationDate ?? null)
    .input('rate', rate ?? null)
    .input('unit', unit || 'กก.')
    .input('notes', notes ?? null)
    .query(`
      INSERT INTO FERTILIZER_APPLICATIONS (PlotID, FertilizerID, RoundNo, ApplicationDate, Rate, Unit, Notes)
      OUTPUT INSERTED.*
      VALUES (@plot_id, @fertilizerId, @roundNo, @applicationDate, @rate, @unit, @notes)
    `);
  res.status(201).json(result.recordset[0]);
}));

module.exports = router;
