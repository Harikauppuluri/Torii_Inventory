const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { connectDB } = require('./config/db');
const { createApp } = require('./createApp');
const Location = require('./models/Location');
const AssetImage = require('./models/AssetImage');
const { SEED_MARKER, seedDefaultAssetImages } = require('./utils/defaultItemImages');

const PORT = process.env.PORT || 5000;
const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
let initPromise = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      const dbInfo = await connectDB();
      console.log(`[DB] Connected (${dbInfo.mode})`);

      const [existingLocations, seededMeta] = await Promise.all([
        Location.estimatedDocumentCount(),
        AssetImage.findOne({ kind: 'meta', key: SEED_MARKER }).select('_id').lean(),
      ]);

      if (existingLocations === 0) {
        console.log('[Seed] Database is empty — running initial Excel migration...');
        const { runExcelMigration } = require('./imports/migrateExcel');
        const report = await runExcelMigration({ clearExisting: false });
        console.log(
          `[Seed] Imported ${report.summaryMetrics.dbTotalUnits} units (Validation passed: ${report.validationPassed})`
        );
      }
      if (!seededMeta) {
        await seedDefaultAssetImages({ alreadyChecked: true });
      }
      return dbInfo;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

const app = createApp({
  ensureDb: isVercel || require.main !== module ? ensureInitialized : null,
});

if (!isVercel && require.main === module) {
  ensureInitialized()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`[Server] Torii Inventory API listening on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[Fatal] Failed to start server:', err);
      process.exit(1);
    });
}

module.exports = app;
