const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, requirePlotOwnership, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();


// GET /api/pests -> master list
router.get('/pests', authRequired, asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().query(`SELECT PestID, PestName, Active FROM PESTS WHERE Active = 1 ORDER BY PestName`);
  res.json(result.recordset);
}));

// GET /api/plots/:plot_id/pests -> assessment history
router.get('/plots/:plot_id/pests', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const pool = await poolPromise;
  const result = await pool.request().input('plot_id', plotId).query(`
    SELECT ppa.AssessmentID, ppa.PlotID, ppa.AssessmentDate, ppa.InfestationPct, ppa.ParasitismPct, ppa.ManagementStatus, ppa.HasPest,
           p.PestID, p.PestName
    FROM PLOT_PEST_ASSESSMENTS ppa
    LEFT JOIN PESTS p ON p.PestID = ppa.PestID
    WHERE ppa.PlotID = @plot_id
    ORDER BY ppa.AssessmentDate DESC, ppa.AssessmentID DESC
  `);
  res.json(result.recordset);
}));

// POST /api/plots/:plot_id/pests -> record an assessment
router.post('/plots/:plot_id/pests', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const { pestId, assessmentDate, infestationPct, parasitismPct, managementStatus } = req.body || {};

  const pool = await poolPromise;
  const plotExists = await pool.request().input('plot_id', plotId).input('buriram', BURIRAM_PROVINCE).query('SELECT 1 FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram');
  if (!plotExists.recordset.length) throw new AppError('Plot not found', 404);

  const result = await pool.request()
    .input('plot_id', plotId)
    .input('pestId', pestId ?? null)
    .input('assessmentDate', assessmentDate || new Date().toISOString().split('T')[0])
    .input('infestationPct', infestationPct ?? null)
    .input('parasitismPct', parasitismPct ?? null)
    .input('managementStatus', managementStatus ?? null)
    .input('hasPest', pestId ? 1 : 0)
    .query(`
      INSERT INTO PLOT_PEST_ASSESSMENTS (PlotID, PestID, AssessmentDate, InfestationPct, ParasitismPct, ManagementStatus, HasPest)
      OUTPUT INSERTED.*
      VALUES (@plot_id, @pestId, @assessmentDate, @infestationPct, @parasitismPct, @managementStatus, @hasPest)
    `);
  res.status(201).json(result.recordset[0]);
}));

module.exports = router;
