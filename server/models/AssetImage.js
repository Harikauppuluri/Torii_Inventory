const mongoose = require('mongoose');

const assetImageSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ['category', 'item', 'meta'],
      required: true,
    },
    key: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    imageUrl: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'AssetImages',
  }
);

assetImageSchema.index({ kind: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('AssetImage', assetImageSchema);
