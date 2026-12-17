const AssetImage = require('../models/AssetImage');

const SEED_MARKER = 'default_item_images_v1';

const DEFAULT_ASSET_IMAGES = [
  // Item-level pictures from provided inventory screenshots
  { kind: 'item', label: 'Body Mic (Wireless)', imageUrl: '/item-images/body-mic-wireless.jpg' },
  { kind: 'item', label: 'Speakers', imageUrl: '/item-images/speaker.jpg' },
  { kind: 'item', label: 'Speaker Box', imageUrl: '/item-images/speaker.jpg' },
  { kind: 'item', label: 'Speaker (Attached)', imageUrl: '/item-images/speaker.jpg' },
  { kind: 'item', label: 'Hand Mic', imageUrl: '/item-images/hand-mic.jpg' },
  { kind: 'item', label: 'Podium Mic', imageUrl: '/item-images/hand-mic.jpg' },
  { kind: 'item', label: 'AC - LG / Godrej', imageUrl: '/item-images/ac-lg.jpg' },
  { kind: 'item', label: 'Lights', imageUrl: '/item-images/lights-led-panel.jpg' },
  { kind: 'item', label: 'Tube Light', imageUrl: '/item-images/tube-light.jpg' },
  { kind: 'item', label: 'Wifi Box', imageUrl: '/item-images/wifi-box.jpg' },
  { kind: 'item', label: 'Blue Chair', imageUrl: '/item-images/blue-staff-chair.jpg' },
  { kind: 'item', label: 'Black Wheel Chair', imageUrl: '/item-images/blue-staff-chair.jpg' },
  { kind: 'item', label: 'Red Iron Chair', imageUrl: '/item-images/red-iron-chair.jpg' },
  { kind: 'item', label: 'Writing Pad Chair', imageUrl: '/item-images/writing-pad-chair.jpg' },
  { kind: 'item', label: 'Plastic Chair', imageUrl: '/item-images/plastic-chair.jpg' },
  { kind: 'item', label: 'Attached Chair - 2 each 3 Seat', imageUrl: '/item-images/attached-visitor-chair.jpg' },
  { kind: 'item', label: 'Projector', imageUrl: '/item-images/projector.jpg' },
  { kind: 'item', label: 'Projector Screen', imageUrl: '/item-images/projector-screen.jpg' },
  { kind: 'item', label: 'Projector Remote', imageUrl: '/item-images/projector-remote.jpg' },
  { kind: 'item', label: 'Remote', imageUrl: '/item-images/projector-remote.jpg' },
  { kind: 'item', label: 'Samsung TV Remote', imageUrl: '/item-images/projector-remote.jpg' },
  { kind: 'item', label: 'Extension Box (Fixed)', imageUrl: '/item-images/extension-box-fixed.jpg' },
  { kind: 'item', label: 'Normal Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Plain Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Normal Big Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Normal Long Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Normal Small Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Round Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'White Colour Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Wood with Glass Table', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Wooden Table with Glass', imageUrl: '/item-images/normal-table.jpg' },
  { kind: 'item', label: 'Staff Table', imageUrl: '/item-images/staff-table.jpg' },
  { kind: 'item', label: 'Student Table', imageUrl: '/item-images/student-table.jpg' },
  { kind: 'item', label: 'Table Fan Fixed', imageUrl: '/item-images/table-fan-fixed.jpg' },
  { kind: 'item', label: 'Ceiling Fan', imageUrl: '/item-images/ceiling-fan.jpg' },
  { kind: 'item', label: 'Rechargeable Cells', imageUrl: '/item-images/rechargeable-cells.jpg' },
  { kind: 'item', label: 'Rechargeable Cells (Small)', imageUrl: '/item-images/rechargeable-cells.jpg' },
  { kind: 'item', label: 'Rechargeable Sockets (Everyday)', imageUrl: '/item-images/rechargeable-cells.jpg' },
  { kind: 'item', label: 'Mic Receiver Box', imageUrl: '/item-images/mic-receiver-box.jpg' },
  { kind: 'item', label: 'Almirah – Two-Door (Big)', imageUrl: '/item-images/almirah-big.jpg' },
  { kind: 'item', label: 'Almirah – Two-Door (Small)', imageUrl: '/item-images/almirah-small.jpg' },
  { kind: 'item', label: 'ESSL Face Biometric Device', imageUrl: '/item-images/frs-device.jpg' },
  { kind: 'item', label: 'Samsung TV', imageUrl: '/item-images/tv.jpg' },
  { kind: 'item', label: 'Samsung', imageUrl: '/item-images/tv.jpg' },
  { kind: 'item', label: 'MI Company', imageUrl: '/item-images/tv.jpg' },
  { kind: 'item', label: 'Novo Touch TV', imageUrl: '/item-images/tv.jpg' },
  { kind: 'item', label: 'Wooden Easel Stands', imageUrl: '/item-images/wooden-easel-stand.jpg' },

  // Default Main Category pictures
  { kind: 'category', label: 'Chairs', imageUrl: '/item-images/red-staff-chair.jpg' },
  { kind: 'category', label: 'Tables', imageUrl: '/item-images/staff-table.jpg' },
  { kind: 'category', label: 'Lights', imageUrl: '/item-images/lights-led-panel.jpg' },
  { kind: 'category', label: 'Fans & Cooling', imageUrl: '/item-images/ceiling-fan.jpg' },
  { kind: 'category', label: 'Electrical & Power', imageUrl: '/item-images/extension-box-fixed.jpg' },
  { kind: 'category', label: 'Storage & Fixtures', imageUrl: '/item-images/almirah-small.jpg' },
  { kind: 'category', label: 'Electronics & Audio-Visual', imageUrl: '/item-images/tv.jpg' },
];

async function seedDefaultAssetImages({ alreadyChecked = false } = {}) {
  if (!alreadyChecked) {
    const alreadySeeded = await AssetImage.findOne({ kind: 'meta', key: SEED_MARKER }).lean();
    if (alreadySeeded) return;
  }

  const ops = DEFAULT_ASSET_IMAGES.map((entry) => ({
    updateOne: {
      filter: { kind: entry.kind, key: entry.label.toLowerCase().trim() },
      update: {
        $setOnInsert: {
          kind: entry.kind,
          key: entry.label.toLowerCase().trim(),
          label: entry.label,
          imageUrl: entry.imageUrl,
        },
      },
      upsert: true,
    },
  }));

  if (ops.length > 0) {
    await AssetImage.bulkWrite(ops, { ordered: false });
  }
  await AssetImage.findOneAndUpdate(
    { kind: 'meta', key: SEED_MARKER },
    { kind: 'meta', key: SEED_MARKER, label: SEED_MARKER, imageUrl: 'done' },
    { upsert: true }
  );
}

module.exports = { DEFAULT_ASSET_IMAGES, SEED_MARKER, seedDefaultAssetImages };
