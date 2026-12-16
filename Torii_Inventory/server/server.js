const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const Location = require('./models/Location');
const { runExcelMigration } = require('./imports/migrateExcel');

const PORT = process.env.PORT || 5000;

async function start() {
  const dbInfo = await connectDB();
  console.log(`[DB] Connected (${dbInfo.mode})`);

  const existingLocations = await Location.countDocuments({});
  if (existingLocations === 0) {
    console.log('[Seed] Database is empty — running initial Excel migration...');
    const report = await runExcelMigration({ clearExisting: false });
    console.log(
      `[Seed] Imported ${report.summaryMetrics.dbTotalUnits} units (Validation passed: ${report.validationPassed})`
    );
  }

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[Server] Torii Inventory API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[Fatal] Failed to start server:', err);
  process.exit(1);
});
