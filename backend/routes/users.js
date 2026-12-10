const express = require('express');
const bcrypt = require('bcryptjs');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole } = require('../middleware/requireRole');
const {
  ensureCitizenIdSchema,
  getDefaultFarmerPassword,
  isValidCitizenIdFormat,
} = require('../utils/citizenId');

const router = express.Router();

// Phase 18: Admin / User Management. Every route here is ADMIN-only — this
// is account administration (role assignment, enable/disable login), not
// business data, so MANAGER/STAFF/FARMER get the same 403 as an
// unauthenticated caller would from requireRole.

// GET /api/users — real USERS joined to ROLES + optional FARMERS (QuotaCode/CitizenID).
router.get('/users', authRequired, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  await ensureCitizenIdSchema(pool);
  const result = await pool.request().query(`
    SELECT u.UserID, u.Username, u.FullName, u.Email, u.Phone, u.IsActive,
           u.FarmerID, u.CreatedAt, u.UpdatedAt, r.RoleID, r.RoleCode, r.RoleName,
           f.QuotaCode, f.CitizenID
    FROM USERS u
    JOIN ROLES r ON r.RoleID = u.RoleID
    LEFT JOIN FARMERS f ON f.FarmerID = u.FarmerID
    ORDER BY u.UserID
  `);
  res.json(result.recordset);
}));

// GET /api/roles — real ROLES table, used to populate the role picker so
// the frontend never hardcodes role options.
router.get('/roles', authRequired, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().query('SELECT RoleID, RoleCode, RoleName FROM ROLES ORDER BY RoleID');
  res.json(result.recordset);
}));

// PATCH /api/users/:id — role and/or active-status change only.
router.patch('/users/:id', authRequired, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const userId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(userId)) throw new AppError('Invalid user id');

  if (Number(userId) === Number(req.user.userId)) {
    throw new AppError('You cannot change your own role or status. Ask another administrator.', 403);
  }

  const { roleId, isActive } = req.body || {};
  if (roleId === undefined && isActive === undefined) {
    throw new AppError('Provide roleId and/or isActive to update');
  }

  const pool = await poolPromise;
  await ensureCitizenIdSchema(pool);

  const existing = await pool.request().input('id', userId).query(
    'SELECT UserID, RoleID, IsActive FROM USERS WHERE UserID = @id'
  );
  if (!existing.recordset.length) throw new AppError('User not found', 404);
  const current = existing.recordset[0];

  let nextRoleId = current.RoleID;
  if (roleId !== undefined) {
    const roleCheck = await pool.request().input('roleId', roleId).query(
      'SELECT RoleID, RoleCode FROM ROLES WHERE RoleID = @roleId'
    );
    if (!roleCheck.recordset.length) throw new AppError('Unknown roleId');
    nextRoleId = roleCheck.recordset[0].RoleID;
  }

  let nextIsActive = current.IsActive;
  if (isActive !== undefined) nextIsActive = !!isActive;

  // Guard against removing the last active ADMIN account
  const wasAdmin = String(current.RoleID) === '1';
  const willStayAdmin = String(nextRoleId) === '1' && nextIsActive;
  if (wasAdmin && current.IsActive && !willStayAdmin) {
    const otherActiveAdmins = await pool.request().input('id', userId).query(
      "SELECT COUNT(*) AS cnt FROM USERS u JOIN ROLES r ON r.RoleID = u.RoleID WHERE r.RoleCode = 'ADMIN' AND u.IsActive = 1 AND u.UserID <> @id"
    );
    if (otherActiveAdmins.recordset[0].cnt === 0) {
      throw new AppError('Cannot remove the last active administrator account', 409);
    }
  }

  await pool.request()
    .input('id', userId)
    .input('roleId', nextRoleId)
    .input('isActive', nextIsActive)
    .query('UPDATE USERS SET RoleID = @roleId, IsActive = @isActive, UpdatedAt = SYSUTCDATETIME() WHERE UserID = @id');

  const updated = await pool.request().input('id', userId).query(`
    SELECT u.UserID, u.Username, u.FullName, u.Email, u.Phone, u.IsActive,
           u.FarmerID, u.CreatedAt, u.UpdatedAt, r.RoleID, r.RoleCode, r.RoleName,
           f.QuotaCode, f.CitizenID
    FROM USERS u
    JOIN ROLES r ON r.RoleID = u.RoleID
    LEFT JOIN FARMERS f ON f.FarmerID = u.FarmerID
    WHERE u.UserID = @id
  `);
  res.json(updated.recordset[0]);
}));

// POST /api/users/:id/reset-farmer-password — resets a FARMER user's password
// back to the last 5 digits of their registered 13-digit CitizenID.
router.post('/users/:id/reset-farmer-password', authRequired, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const userId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(userId)) throw new AppError('Invalid user id', 400);

  const pool = await poolPromise;
  await ensureCitizenIdSchema(pool);

  const userRes = await pool.request().input('id', userId).query(`
    SELECT u.UserID, u.Username, u.FarmerID, f.CitizenID, r.RoleCode
    FROM USERS u
    JOIN ROLES r ON r.RoleID = u.RoleID
    LEFT JOIN FARMERS f ON f.FarmerID = u.FarmerID
    WHERE u.UserID = @id
  `);
  if (!userRes.recordset.length) throw new AppError('User not found', 404);
  const target = userRes.recordset[0];

  const citizenId = target.CitizenID || (isValidCitizenIdFormat(target.Username) ? target.Username : null);
  if (!citizenId) {
    throw new AppError('บัญชีนี้ยังไม่ได้ผูกกับเลขบัตรประชาชน 13 หลัก', 400);
  }

  const last5 = getDefaultFarmerPassword(citizenId);
  const passwordHash = bcrypt.hashSync(last5, 10);

  await pool.request()
    .input('id', userId)
    .input('username', citizenId)
    .input('passwordHash', passwordHash)
    .query(`
      UPDATE USERS
      SET Username = @username, PasswordHash = @passwordHash, UpdatedAt = SYSUTCDATETIME()
      WHERE UserID = @id
    `);

  res.json({
    userId,
    username: citizenId,
    defaultPasswordLast5: last5,
    message: 'รีเซ็ตรหัสผ่านเป็นเลขท้าย 5 หลักของบัตรประชาชนเรียบร้อยแล้ว',
  });
}));

module.exports = router;
