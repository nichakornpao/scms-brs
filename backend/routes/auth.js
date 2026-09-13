const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { poolPromise } = require('../db');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { JWT_SECRET, authRequired } = require('../middleware/authRequired');

const router = express.Router();

// POST /api/auth/login — no username/password is hard-coded anywhere in
// this file; both come from the request body and are checked against
// USERS.PasswordHash (bcrypt) in SCMS_BRS_DEV.
router.post('/auth/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) throw new AppError('username and password are required');

  const pool = await poolPromise;
  const result = await pool.request().input('username', username).query(`
    SELECT u.UserID, u.Username, u.PasswordHash, u.FullName, u.IsActive, u.FarmerID, r.RoleCode, r.RoleName
    FROM USERS u
    JOIN ROLES r ON r.RoleID = u.RoleID
    WHERE u.Username = @username
  `);
  const user = result.recordset[0];
  if (!user || !user.IsActive || !bcrypt.compareSync(password, user.PasswordHash)) {
    throw new AppError('Invalid username or password', 401);
  }

  const token = jwt.sign(
    { userId: user.UserID, username: user.Username, roleCode: user.RoleCode, farmerId: user.FarmerID },
    JWT_SECRET,
    { expiresIn: '8h' }
  );

  res.json({
    token,
    user: { userId: user.UserID, username: user.Username, fullName: user.FullName, role: user.RoleCode, roleName: user.RoleName },
  });
}));

// GET /api/auth/me — sanity-check endpoint for a token, used by tests and,
// later, the frontend session bootstrap.
router.get('/auth/me', authRequired, asyncHandler(async (req, res) => {
  const pool = await poolPromise;
  const result = await pool.request().input('id', req.user.userId).query(`
    SELECT u.UserID, u.Username, u.FullName, u.Email, r.RoleCode, r.RoleName
    FROM USERS u JOIN ROLES r ON r.RoleID = u.RoleID WHERE u.UserID = @id
  `);
  if (!result.recordset.length) throw new AppError('User not found', 404);
  res.json(result.recordset[0]);
}));

module.exports = router;
