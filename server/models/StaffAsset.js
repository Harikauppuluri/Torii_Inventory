const mongoose = require('mongoose');

const staffAssetSchema = new mongoose.Schema(
  {
    employeeName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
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
    specification: {
      type: String,
      trim: true,
      default: '',
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 1,
    },
    issuedDate: {
      type: String,
      trim: true,
      default: '',
    },
    conditionAtIssue: {
      type: String,
      trim: true,
      default: '',
    },
    currentCondition: {
      type: String,
      trim: true,
      default: '',
    },
    returnStatus: {
      type: String,
      enum: ['Issued', 'Returned', 'Not Returned', 'Damaged'],
      default: 'Issued',
      index: true,
    },
    returnDate: {
      type: Date,
      default: null,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    sourceSlNo: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'StaffAssets',
  }
);

module.exports = mongoose.model('StaffAsset', staffAssetSchema);
