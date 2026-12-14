const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema(
  {
    blockName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    floorName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    inventorySection: {
      type: String,
      required: true,
      trim: true,
    },
    roomName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    originalLocationName: {
      type: String,
      trim: true,
      default: '',
    },
    sourceSectionName: {
      type: String,
      trim: true,
      default: '',
    },
    locationType: {
      type: String,
      enum: ['Indoor', 'Outdoor', 'Seminar Hall', 'Staff Usage', 'Available Stock'],
      required: true,
      index: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'Locations',
  }
);

locationSchema.index(
  { blockName: 1, floorName: 1, inventorySection: 1, roomName: 1 },
  { unique: true }
);

module.exports = mongoose.model('Location', locationSchema);
