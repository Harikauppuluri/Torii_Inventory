const mongoose = require('mongoose');

const stockTransactionSchema = new mongoose.Schema(
  {
    inventoryItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
      index: true,
    },
    allocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryAllocation',
      default: null,
    },
    transactionType: {
      type: String,
      enum: ['STOCK_IN', 'STOCK_OUT', 'TRANSFER', 'ISSUE', 'RETURN', 'DAMAGE', 'CORRECTION'],
      required: true,
      index: true,
    },
    sourceLocation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      default: null,
    },
    destinationLocation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      default: null,
    },
    previousQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    changeQuantity: {
      type: Number,
      required: true,
    },
    newQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    performedBy: {
      type: String,
      required: true,
      trim: true,
    },
    performedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AdminUser',
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    collection: 'StockTransactions',
  }
);

module.exports = mongoose.model('StockTransaction', stockTransactionSchema);
