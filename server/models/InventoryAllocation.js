const mongoose = require('mongoose');

const inventoryAllocationSchema = new mongoose.Schema(
  {
    inventoryItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
      index: true,
    },
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ['Issued', 'Available', 'Damaged', 'Archived'],
      default: 'Issued',
      index: true,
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
    sourceRowLocation: {
      type: String,
      trim: true,
      default: '',
    },
    sourceSection: {
      type: String,
      trim: true,
      default: '',
    },
    sourceSlNo: {
      type: Number,
      default: null,
    },
    isAvailableUnit: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'InventoryAllocations',
  }
);

inventoryAllocationSchema.index({ locationId: 1, inventoryItemId: 1 });
inventoryAllocationSchema.index({ status: 1, quantity: 1 });
inventoryAllocationSchema.index({ locationId: 1, status: 1, quantity: 1 });

module.exports = mongoose.model('InventoryAllocation', inventoryAllocationSchema);
