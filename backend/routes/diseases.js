const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole, requirePlotOwnership, BURIRAM_PROVINCE } = require('../middleware/requireRole');

const router = express.Router();


// GET /api/diseases -> master list
router.get('/diseases', authRequired, asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().query(`SELECT DiseaseID, DiseaseName, Active FROM PLANT_DISEASES WHERE Active = 1 ORDER BY DiseaseName`);
  res.json(result.recordset);
}));

// GET /api/plots/:plot_id/diseases -> assessment history
router.get('/plots/:plot_id/diseases', authRequired, requirePlotOwnership, asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const pool = await poolPromise;
  const result = await pool.request().input('plot_id', plotId).query(`
    SELECT pda.AssessmentID, pda.PlotID, pda.AssessmentDate, pda.InfectionPct, pda.ManagementStatus, pda.HasDisease,
           d.DiseaseID, d.DiseaseName
    FROM PLOT_DISEASE_ASSESSMENTS pda
    LEFT JOIN PLANT_DISEASES d ON d.DiseaseID = pda.DiseaseID
    WHERE pda.PlotID = @plot_id
    ORDER BY pda.AssessmentDate DESC, pda.AssessmentID DESC
  `);
  res.json(result.recordset);
}));

// POST /api/plots/:plot_id/diseases -> record an assessment
router.post('/plots/:plot_id/diseases', authRequired, requireRole('ADMIN', 'MANAGER', 'STAFF'), asyncHandler(async (req, res) => {
  const plotId = Number.parseInt(req.params.plot_id, 10);
  if (!Number.isInteger(plotId)) throw new AppError('Invalid plot id');

  const { diseaseId, assessmentDate, infectionPct, managementStatus } = req.body || {};

  const pool = await poolPromise;
  const plotExists = await pool.request().input('plot_id', plotId).input('buriram', BURIRAM_PROVINCE).query('SELECT 1 FROM FARM_PLOTS WHERE PlotID = @plot_id AND Province = @buriram');
  if (!plotExists.recordset.length) throw new AppError('Plot not found', 404);

  const result = await pool.request()
    .input('plot_id', plotId)
    .input('diseaseId', diseaseId ?? null)
    .input('assessmentDate', assessmentDate || new Date().toISOString().split('T')[0])
    .input('infectionPct', infectionPct ?? null)
    .input('managementStatus', managementStatus ?? null)
    .input('hasDisease', diseaseId ? 1 : 0)
    .query(`
      INSERT INTO PLOT_DISEASE_ASSESSMENTS (PlotID, DiseaseID, AssessmentDate, InfectionPct, ManagementStatus, HasDisease)
      OUTPUT INSERTED.*
      VALUES (@plot_id, @diseaseId, @assessmentDate, @infectionPct, @managementStatus, @hasDisease)
    `);
  res.status(201).json(result.recordset[0]);
}));

module.exports = router;
