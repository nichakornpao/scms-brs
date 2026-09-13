const { poolPromise } = require('../db');

// Phase 15: this application's business data is scoped to Buriram
// (จังหวัดบุรีรัมย์) only. FARM_PLOTS.Province holds three real distinct
// values plus a large NULL population (confirmed via SQL against
// SCMS_BRS_DEV) — a plot whose province isn't confirmed Buriram is treated
// as out of scope, never guessed into being Buriram.
const BURIRAM_PROVINCE = 'บุรีรัมย์';

/**
 * requireRole('ADMIN', 'MANAGER') -> 403s unless req.user.roleCode (set by
 * authRequired) is one of the listed RoleCodes. Must run after authRequired.
 */
function requireRole(...allowedRoleCodes) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!allowedRoleCodes.includes(req.user.roleCode)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

/**
 * assertOwnFarmerOrStaff(user, farmerId) — used by farmer/plot-scoped
 * routes (Phase 6, PART 6): ADMIN/MANAGER/STAFF can view any farmer's data;
 * a FARMER-role user can only view the FarmerID linked to their own USERS
 * row (USERS.FarmerID, set at account creation — no guessed relationship).
 * Throws a 403 AppError-shaped object the caller can pass to next()/throw.
 */
function assertOwnFarmerOrStaff(user, farmerId) {
  // Phase 11 UAT bug fix: the SQL Server driver returns FARMERS.FarmerID
  // (the primary key) as a string, but every foreign-key FarmerID column
  // referencing it (FARM_PLOTS.FarmerID, USERS.FarmerID, and the JWT's
  // farmerId claim, sourced from USERS.FarmerID at login) comes back as a
  // number — same SQL `int` type everywhere, confirmed via
  // INFORMATION_SCHEMA.COLUMNS, so this is a driver quirk, not a schema
  // difference. A strict !== comparison silently 403'd a FARMER looking up
  // their own quota code (GET /farmers/quota/:code, which reads
  // FARMERS.FarmerID directly) while plot-ownership checks were unaffected
  // (they only ever compare FARM_PLOTS.FarmerID or a parsed URL param,
  // both already numbers). Comparing as Number() closes this for every
  // caller of this shared function, not just the one route that surfaced it.
  if (user.roleCode === 'FARMER' && Number(user.farmerId) !== Number(farmerId)) {
    const err = new Error('You may only view your own farmer/plot records');
    err.statusCode = 403;
    throw err;
  }
}

/**
 * requirePlotOwnership — Express middleware (Phase 7, STEP 3 gap fix;
 * Phase 15 extended to also enforce the Buriram-only data scope for every
 * role, not just FARMER ownership).
 *
 * Every role — including ADMIN/MANAGER/STAFF — now gets a 404 if the plot
 * isn't confirmed Buriram (FARM_PLOTS.Province = 'บุรีรัมย์'); a plot with
 * NULL or another province's value is treated as not existing in this
 * system, matching the same rule already enforced on GET /plots/map and
 * GET /plots/:plot_id. FARMER additionally still needs FARM_PLOTS.FarmerID
 * to match their own USERS.FarmerID — this closes the gap where a FARMER
 * could call a plot-scoped sub-resource endpoint directly (e.g.
 * GET /api/plots/:plot_id/soil) and read another farmer's data, even
 * though the aggregate GET /api/plots/:plot_id already checked ownership.
 * A missing/invalid plot_id or a plot that doesn't exist is left for the
 * route's own validation/404 handling — this middleware only ever narrows
 * access, never substitutes for it.
 */
async function requirePlotOwnership(req, res, next) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });

    const plotId = Number.parseInt(req.params.plot_id, 10);
    if (!Number.isInteger(plotId)) return next();

    const pool = await poolPromise;
    const result = await pool.request().input('plot_id', plotId).query(
      'SELECT FarmerID, Province FROM FARM_PLOTS WHERE PlotID = @plot_id'
    );
    if (!result.recordset.length) return next();

    const { FarmerID, Province } = result.recordset[0];
    if (Province !== BURIRAM_PROVINCE) {
      const err = new Error('Plot not found');
      err.statusCode = 404;
      throw err;
    }

    if (req.user.roleCode === 'FARMER') {
      assertOwnFarmerOrStaff(req.user, FarmerID);
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requireRole, assertOwnFarmerOrStaff, requirePlotOwnership, BURIRAM_PROVINCE };
