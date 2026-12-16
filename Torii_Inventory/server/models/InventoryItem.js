const mongoose = require('mongoose');

const inventoryItemSchema = new mongoose.Schema(
  {
    assetGroupId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    stockType: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    category: {
      type: String,
      trim: true,
      default: '',
    },
    subCategory: {
      type: String,
      trim: true,
      default: '',
    },
    domainGroup: {
      type: String,
      trim: true,
      default: '',
    },
    stockName: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    originalStockName: {
      type: String,
      trim: true,
      default: '',
    },
    specification: {
      type: String,
      trim: true,
      default: '',
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    condition: {
      type: String,
      trim: true,
      default: '',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    needsReview: {
      type: Boolean,
      default: false,
    },
    sourceRowRef: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'InventoryItems',
  }
);

inventoryItemSchema.index({ stockType: 1, stockName: 1 });

module.exports = mongoose.model('InventoryItem', inventoryItemSchema);
