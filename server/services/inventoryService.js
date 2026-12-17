const mongoose = require('mongoose');
const InventoryAllocation = require('../models/InventoryAllocation');
const InventoryItem = require('../models/InventoryItem');
const Location = require('../models/Location');
const StaffAsset = require('../models/StaffAsset');

function isDamagedRecord(allocation) {
  if (!allocation) return false;
  return allocation.status === 'Damaged' || /damage/i.test(allocation.condition || '');
}

function isAvailableRecord(allocation) {
  if (!allocation) return false;
  return Boolean(allocation.isAvailableUnit) || allocation.status === 'Available';
}

function redactPrivateIdentifiers(text = '', isStaffUsage = false) {
  if (!text) return '';
  if (isStaffUsage) {
    return 'Staff-assigned hardware specification restricted in public view';
  }
  // Remove device IDs, product IDs, MAC addresses, serial numbers
  return String(text)
    .replace(/Device ID:\s*[A-Za-z0-9-]+/gi, '[Protected ID]')
    .replace(/Product ID:\s*[A-Za-z0-9-]+/gi, '[Protected ID]')
    .replace(/MAC:\s*[A-Fa-f0-9:-]+/gi, '[Protected MAC]')
    .replace(/ST:\s*[A-Za-z0-9-]+/gi, '')
    .replace(/EX:\s*[A-Za-z0-9-]+/gi, '')
    .trim();
}

async function getDashboardMetrics() {
  const [allocations, items, locations, staffActiveCount] = await Promise.all([
    InventoryAllocation.find({ status: { $ne: 'Archived' }, quantity: { $gt: 0 } })
      .select('inventoryItemId locationId quantity status condition isAvailableUnit')
      .lean(),
    InventoryItem.find({})
      .select('_id stockType isArchived quantity')
      .lean(),
    Location.find({})
      .select('_id blockName floorName inventorySection roomName locationType sortOrder')
      .lean(),
    StaffAsset.countDocuments({ returnStatus: { $ne: 'Returned' } }),
  ]);

  const itemMap = new Map(items.map((i) => [String(i._id), i]));
  const locMap = new Map(locations.map((l) => [String(l._id), l]));

  let totalInventory = 0;
  let issuedInventory = 0;
  let availableInventory = 0;
  let dedicatedAvailableInventory = 0;
  let floorTaggedAvailableInventory = 0;
  let damagedInventory = 0;

  const stockTypeMap = new Map();
  const locationMap = new Map();
  const blockMap = new Map();

  for (const alloc of allocations) {
    const qty = Number(alloc.quantity) || 0;
    if (qty <= 0) continue;

    const item = itemMap.get(String(alloc.inventoryItemId));
    const loc = locMap.get(String(alloc.locationId));
    const avail = isAvailableRecord(alloc);
    const dmg = isDamagedRecord(alloc);

    totalInventory += qty;
    if (avail) {
      availableInventory += qty;
      if (loc?.locationType === 'Available Stock') {
        dedicatedAvailableInventory += qty;
      } else {
        floorTaggedAvailableInventory += qty;
      }
    } else {
      issuedInventory += qty;
    }

    if (dmg) {
      damagedInventory += qty;
    }

    const stockType = item?.stockType || 'Uncategorized';
    if (!stockTypeMap.has(stockType)) {
      stockTypeMap.set(stockType, { stockType, total: 0, issued: 0, available: 0, damaged: 0 });
    }
    const typeEntry = stockTypeMap.get(stockType);
    typeEntry.total += qty;
    if (avail) typeEntry.available += qty;
    else typeEntry.issued += qty;
    if (dmg) typeEntry.damaged += qty;

    if (loc) {
      const locKey = String(loc._id);
      if (!locationMap.has(locKey)) {
        locationMap.set(locKey, {
          locationId: loc._id,
          blockName: loc.blockName,
          floorName: loc.floorName,
          inventorySection: loc.inventorySection,
          roomName: loc.roomName,
          locationType: loc.locationType,
          sortOrder: loc.sortOrder || 0,
          total: 0,
          issued: 0,
          available: 0,
          damaged: 0,
        });
      }
      const locEntry = locationMap.get(locKey);
      locEntry.total += qty;
      if (avail) locEntry.available += qty;
      else locEntry.issued += qty;
      if (dmg) locEntry.damaged += qty;

      if (!blockMap.has(loc.blockName)) {
        blockMap.set(loc.blockName, {
          blockName: loc.blockName,
          total: 0,
          issued: 0,
          available: 0,
          damaged: 0,
        });
      }
      const blkEntry = blockMap.get(loc.blockName);
      blkEntry.total += qty;
      if (avail) blkEntry.available += qty;
      else blkEntry.issued += qty;
      if (dmg) blkEntry.damaged += qty;
    }
  }

  const distinctItems = items.reduce(
    (count, it) => (it.isArchived !== true && (Number(it.quantity) || 0) > 0 ? count + 1 : count),
    0
  );

  return {
    totalInventory,
    issuedInventory,
    availableInventory,
    dedicatedAvailableInventory,
    floorTaggedAvailableInventory,
    damagedInventory,
    totalStockTypes: stockTypeMap.size,
    distinctItems,
    staffAssignmentsCount: staffActiveCount,
    stockByType: Array.from(stockTypeMap.values()).sort((a, b) => b.total - a.total),
    locationTotals: Array.from(locationMap.values()).sort((a, b) => a.sortOrder - b.sortOrder),
    blockTotals: Array.from(blockMap.values()),
  };
}

async function recalculateItemTotalQuantity(inventoryItemId, session = null) {
  const query = InventoryAllocation.find({
    inventoryItemId,
    status: { $ne: 'Archived' },
  });
  if (session) query.session(session);
  const allocations = await query.lean();
  const total = allocations.reduce((sum, a) => sum + (Number(a.quantity) || 0), 0);

  await InventoryItem.findByIdAndUpdate(
    inventoryItemId,
    { quantity: total },
    session ? { session } : {}
  );
  return total;
}

function isReplicaSetTopology() {
  try {
    const topologyType = mongoose.connection?.client?.topology?.description?.type || '';
    return topologyType.includes('ReplicaSet') || topologyType === 'Sharded';
  } catch {
    return false;
  }
}

async function runAtomicOperation(workFn) {
  if (isReplicaSetTopology()) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await workFn(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }
  return workFn(null);
}

function buildBlocksHierarchy(locations = [], locationTotals = []) {
  const locMetricsMap = new Map(locationTotals.map((l) => [String(l.locationId), l]));
  const blocks = {};
  for (const loc of locations) {
    if (!blocks[loc.blockName]) {
      blocks[loc.blockName] = {
        blockName: loc.blockName,
        slug: loc.blockName.toLowerCase().replace(/\s+/g, '-'),
        totalUnits: 0,
        issuedUnits: 0,
        availableUnits: 0,
        damagedUnits: 0,
        floors: {},
      };
    }
    const blk = blocks[loc.blockName];
    const m = locMetricsMap.get(String(loc._id)) || { total: 0, issued: 0, available: 0, damaged: 0 };

    blk.totalUnits += m.total;
    blk.issuedUnits += m.issued;
    blk.availableUnits += m.available;
    blk.damagedUnits += m.damaged;

    if (!blk.floors[loc.floorName]) {
      blk.floors[loc.floorName] = {
        floorName: loc.floorName,
        totalUnits: 0,
        issuedUnits: 0,
        availableUnits: 0,
        damagedUnits: 0,
        sections: {},
      };
    }
    const flr = blk.floors[loc.floorName];
    flr.totalUnits += m.total;
    flr.issuedUnits += m.issued;
    flr.availableUnits += m.available;
    flr.damagedUnits += m.damaged;

    if (!flr.sections[loc.inventorySection]) {
      flr.sections[loc.inventorySection] = {
        sectionName: loc.inventorySection,
        totalUnits: 0,
        rooms: [],
      };
    }
    const sec = flr.sections[loc.inventorySection];
    sec.totalUnits += m.total;
    sec.rooms.push({
      locationId: loc._id,
      roomName: loc.roomName,
      originalLocationName: loc.originalLocationName,
      locationType: loc.locationType,
      totalUnits: m.total,
      issuedUnits: m.issued,
      availableUnits: m.available,
      damagedUnits: m.damaged,
    });
  }

  return Object.values(blocks).map((b) => ({
    ...b,
    floors: Object.values(b.floors).map((f) => ({
      ...f,
      sections: Object.values(f.sections),
    })),
  }));
}

module.exports = {
  isDamagedRecord,
  isAvailableRecord,
  redactPrivateIdentifiers,
  getDashboardMetrics,
  buildBlocksHierarchy,
  recalculateItemTotalQuantity,
  runAtomicOperation,
};
