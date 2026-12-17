const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '..', 'server', '.env') });
} catch {
  try {
    require('../server/node_modules/dotenv').config({
      path: path.join(__dirname, '..', 'server', '.env'),
    });
  } catch {
    // Environment variables injected directly by host (e.g., Vercel)
  }
}

const { connectDB } = require('../server/config/db');
const { createApp } = require('../server/app');
const Location = require('../server/models/Location');
const { runExcelMigration } = require('../server/imports/migrateExcel');

const app = createApp();
let initPromise = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      const existingLocations = await Location.countDocuments({});
      if (existingLocations === 0) {
        await runExcelMigration({ clearExisting: false });
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

module.exports = async (req, res) => {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('[Vercel API Init Error]', err);
    return res.status(500).json({
      error: 'Database connection or initialization failed.',
      detail: process.env.NODE_ENV === 'production' ? undefined : err.message,
    });
  }
};
