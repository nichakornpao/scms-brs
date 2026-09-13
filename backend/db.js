const sql = require('mssql/msnodesqlv8');

/**
 * Connection target defaults to SCMS_BRS_DEV (Phase 4: backend development
 * database). SCMS_BRS_DEV can be overridden via env vars for other
 * environments, but nothing here ever defaults to production SCMS_BRS.
 *
 * DB_CONNECTION_STRING, when set, wins outright (escape hatch for anyone
 * who needs a fully custom ODBC string). Otherwise the string is built from:
 *   DB_DRIVER              default: "ODBC Driver 18 for SQL Server"
 *   DB_SERVER              default: "localhost"
 *   DB_DATABASE            default: "SCMS_BRS_DEV"
 *   DB_TRUSTED_CONNECTION  default: "true" (Windows Integrated Auth)
 *   DB_USER / DB_PASSWORD  only used when DB_TRUSTED_CONNECTION=false
 * No password is ever hard-coded; SQL-auth mode with no DB_PASSWORD set
 * connects with an empty password rather than a baked-in default.
 */
function buildConnectionString() {
  if (process.env.DB_CONNECTION_STRING) return process.env.DB_CONNECTION_STRING;

  const driver = process.env.DB_DRIVER || 'ODBC Driver 18 for SQL Server';
  const server = process.env.DB_SERVER || 'localhost';
  const database = process.env.DB_DATABASE || 'SCMS_BRS_DEV';
  const useTrustedConnection = (process.env.DB_TRUSTED_CONNECTION || 'true').toLowerCase() !== 'false';

  if (useTrustedConnection || !process.env.DB_USER) {
    return `Driver={${driver}};Server=${server};Database=${database};Trusted_Connection=yes;TrustServerCertificate=yes;`;
  }

  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD || '';
  return `Driver={${driver}};Server=${server};Database=${database};UID=${user};PWD=${password};TrustServerCertificate=yes;`;
}

const config = { connectionString: buildConnectionString() };
const targetDatabase = process.env.DB_DATABASE || 'SCMS_BRS_DEV';

const poolPromise = new sql.ConnectionPool(config)
  .connect()
  .then((pool) => {
    console.log(`✅ Connected to SQL Server database: ${targetDatabase}`);
    return pool;
  })
  .catch((err) => {
    console.error(`❌ Database connection failed (target: ${targetDatabase}):`, err.message);
    process.exit(1);
  });

module.exports = {
  sql,
  poolPromise,
};
