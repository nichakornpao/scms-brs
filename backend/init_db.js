const { poolPromise } = require('./db');

async function initDb() {
  try {
    const pool = await poolPromise;
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='SOIL_ASSESSMENTS' and xtype='U')
      CREATE TABLE SOIL_ASSESSMENTS (
        assessment_id INT IDENTITY(1,1) PRIMARY KEY,
        plot_id INT,
        ph_value FLOAT,
        organic_matter FLOAT,
        phosphorus FLOAT,
        potassium FLOAT,
        suitability_score FLOAT,
        suitability_class VARCHAR(10),
        predicted_yield FLOAT,
        predicted_revenue FLOAT,
        total_cost FLOAT,
        net_profit FLOAT,
        roi_pct FLOAT,
        break_even_yield FLOAT,
        improvement_steps NVARCHAR(MAX),
        created_at DATETIME DEFAULT GETDATE()
      )
    `);
    console.log('✅ Table SOIL_ASSESSMENTS created or already exists.');
    process.exit(0);
  } catch (err) {
    console.error('Error creating table:', err);
    process.exit(1);
  }
}

initDb();
