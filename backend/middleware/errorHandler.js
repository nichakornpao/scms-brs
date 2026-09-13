// SQL Server error numbers that mean "the client's input was invalid," not
// "the server is broken": 547 = CHECK/FOREIGN KEY constraint violation
// (e.g. a pH value outside the CK_SOIL_TESTS_PH 0-14 range), 8114/8115 =
// a value that doesn't fit the target column's numeric type/precision
// (e.g. sending 999 into a DECIMAL(4,2) column). Phase 10 hardening: these
// previously fell through to the generic 500 handler below, so a plain
// out-of-range input (already rejected correctly at the DB layer — no bad
// data was ever stored) looked like a server crash to the client instead
// of the 400 it actually is. The raw SQL Server message still isn't sent
// to the client, only logged server-side, same as any other 500.
const CLIENT_DATA_ERROR_NUMBERS = new Set([547, 8114, 8115]);

// Global error handler (STEP 18). SQL/connection errors and any thrown
// AppError reach here instead of leaking a stack trace or DB credentials
// to the client.
function errorHandler(err, req, res, _next) {
  let status = err.statusCode || 500;
  if (status === 500 && err.name === 'RequestError' && CLIENT_DATA_ERROR_NUMBERS.has(err.number)) {
    status = 400;
  }

  if (status >= 500) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
  }
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : (status === 400 && err.name === 'RequestError' ? 'Invalid input: value violates a data constraint' : err.message),
  });
}

class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = { errorHandler, AppError };
