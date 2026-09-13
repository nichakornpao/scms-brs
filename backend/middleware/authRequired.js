const jwt = require('jsonwebtoken');

const DEV_DEFAULT_SECRET = 'dev-secret-change-me';
const JWT_SECRET = process.env.JWT_SECRET || DEV_DEFAULT_SECRET;

/**
 * Phase 7, STEP 5: called once at server startup (server.js). In
 * production/staging, running with the known dev-default secret would let
 * anyone forge a valid token offline, so this fails fast with a clear
 * configuration error instead of starting the server. In development the
 * fallback is still allowed (unchanged behavior) but loudly warned about —
 * same JWT algorithm (HS256, jsonwebtoken's default) and 8h expiry as
 * before; neither is touched here.
 */
function requireJwtSecret() {
  const env = (process.env.NODE_ENV || 'development').toLowerCase();
  const usingDefault = !process.env.JWT_SECRET;

  if (usingDefault && (env === 'production' || env === 'staging')) {
    throw new Error(
      `Refusing to start: NODE_ENV=${env} but JWT_SECRET is not set (would sign tokens with the ` +
      `well-known development default "${DEV_DEFAULT_SECRET}"). Set a long random JWT_SECRET ` +
      `environment variable before starting the server in this environment — see backend/.env.example.`
    );
  }
  if (usingDefault) {
    console.warn(`⚠️  JWT_SECRET is not set — using the development default. Set JWT_SECRET before deploying beyond local development.`);
  }
}

/**
 * Verifies a Bearer JWT and attaches { userId, username, roleCode } to
 * req.user. Not applied globally yet (Phase 4, STEP 17) — only routes that
 * explicitly use this middleware require a token.
 */
function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

module.exports = { authRequired, JWT_SECRET, requireJwtSecret };
