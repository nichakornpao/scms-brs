const express = require('express');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { authRequired } = require('../middleware/authRequired');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();

// Phase 18: Admin / User Management. Every route here is ADMIN-only — this
// is account administration (role assignment, enable/disable login), not
// business data, so MANAGER/STAFF/FARMER get the same 403 as an
// unauthenticated caller would from requireRole.

// GET /api/users — real USERS joined to ROLES, no invented fields.
router.get('/users', authRequired, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().query(`
    SELECT u.UserID, u.Username, u.FullName, u.Email, u.Phone, u.IsActive,
           u.FarmerID, u.CreatedAt, u.UpdatedAt, r.RoleID, r.RoleCode, r.RoleName
    FROM USERS u
    JOIN ROLES r ON r.RoleID = u.RoleID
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

// PATCH /api/users/:id — role and/or active-status change only (no
// username/password reset here — out of the requested scope). Self-edits
// are rejected so an admin can never lock themselves out mid-session by
// demoting or deactivating their own account; this must be done by another
// admin.
router.patch('/users/:id', authRequired, requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const userId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(userId)) throw new AppError('Invalid user id');

  // Number() coercion: the SQL driver returns USERS.UserID as a string, so
  // the JWT's userId claim (set from it at login) is a string too, while
  // this route's userId is parsed from the URL as a number — the same
  // driver quirk documented in middleware/requireRole.js's FarmerID compare.
  if (Number(userId) === Number(req.user.userId)) {
    throw new AppError('You cannot change your own role or status. Ask another administrator.', 403);
  }

  const { roleId, isActive } = req.body || {};
  if (roleId === undefined && isActive === undefined) {
    throw new AppError('Provide roleId and/or isActive to update');
  }

  const pool = await poolPromise;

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

  // Guard against removing the last active ADMIN account (the system would
  // then have no one able to manage users at all).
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
           u.FarmerID, u.CreatedAt, u.UpdatedAt, r.RoleID, r.RoleCode, r.RoleName
    FROM USERS u JOIN ROLES r ON r.RoleID = u.RoleID WHERE u.UserID = @id
  `);
  res.json(updated.recordset[0]);
}));

module.exports = router;
