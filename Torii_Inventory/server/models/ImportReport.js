const mongoose = require('mongoose');

const importReportSchema = new mongoose.Schema(
  {
    sourceFile: { type: String, required: true },
    importedAt: { type: Date, default: Date.now },
    summaryMetrics: { type: mongoose.Schema.Types.Mixed, required: true },
    locationComparison: { type: [mongoose.Schema.Types.Mixed], default: [] },
    stockTypeComparison: { type: [mongoose.Schema.Types.Mixed], default: [] },
    itemWiseComparison: { type: mongoose.Schema.Types.Mixed, default: {} },
    reconciliationNotes: { type: [String], default: [] },
    discrepancies: { type: [mongoose.Schema.Types.Mixed], default: [] },
    recordsNeedingReview: { type: [mongoose.Schema.Types.Mixed], default: [] },
    validationPassed: { type: Boolean, default: false },
  },
  {
    collection: 'ImportReports',
  }
);

module.exports = mongoose.model('ImportReport', importReportSchema);
