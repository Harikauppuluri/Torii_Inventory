const InventoryAllocation = require('../models/InventoryAllocation');
const InventoryItem = require('../models/InventoryItem');
const Location = require('../models/Location');
const StaffAsset = require('../models/StaffAsset');
const AssetImage = require('../models/AssetImage');
const {
  getDashboardMetrics,
  buildBlocksHierarchy,
  isAvailableRecord,
  isDamagedRecord,
  redactPrivateIdentifiers,
} = require('../services/inventoryService');
const { getCached } = require('../utils/responseCache');
const {
  normalizeStockName,
  normalizeStockType,
  normalizeCategoryLabel,
  getDomainGroup,
  DOMAIN_GROUP_ORDER,
} = require('../utils/displayNormalizer');

async function loadImageLookup() {
  const docs = await AssetImage.find({}).lean();
  const itemImages = {};
  const categoryImages = {};
  for (const d of docs) {
    if (d.kind === 'item') itemImages[d.key] = d.imageUrl;
    if (d.kind === 'category') categoryImages[d.key] = d.imageUrl;
  }
  return { itemImages, categoryImages };
}

function resolveItemImage(itemDoc, displayName, domainGroup, lookup) {
  if (itemDoc?.imageUrl) return itemDoc.imageUrl;
  const itemKey = String(displayName || '').toLowerCase().trim();
  if (lookup.itemImages[itemKey]) return lookup.itemImages[itemKey];
  const catKey = String(domainGroup || '').toLowerCase().trim();
  return lookup.categoryImages[catKey] || '';
}

function consolidateFloorRows(rows = []) {
  const map = new Map();
  for (const r of rows) {
    const key = `${r.displayType}||${r.displayCategory || ''}||${r.displayName}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        displayName: r.displayName,
        displayType: r.displayType,
        displayCategory: r.displayCategory || '',
        subCategory: r.subCategory || '',
        domainGroup: r.domainGroup || getDomainGroup(r.displayType),
        imageUrl: r.imageUrl || '',
        totalQuantity: 0,
        issuedQuantity: 0,
        availableQuantity: 0,
        damagedQuantity: 0,
        specifications: new Set(),
        locations: [],
      });
    }
    const entry = map.get(key);
    const qty = Number(r.quantity) || 0;
    const isAvail = r.status === 'Available';
    const isDmg = r.status === 'Damaged' || /damage/i.test(r.condition || '');

    entry.totalQuantity += qty;
    if (!entry.imageUrl && r.imageUrl) entry.imageUrl = r.imageUrl;
    if (isAvail) entry.availableQuantity += qty;
    else entry.issuedQuantity += qty;
    if (isDmg) entry.damagedQuantity += qty;
    if (r.specification) entry.specifications.add(r.specification);

    const existingLoc = entry.locations.find(
      (l) => String(l.locationId) === String(r.locationId) && l.status === r.status && l.condition === r.condition
    );
    if (existingLoc) {
      existingLoc.quantity += qty;
    } else {
      entry.locations.push({
        allocationId: r.allocationId,
        locationId: r.locationId,
        roomName: r.roomName,
        inventorySection: r.inventorySection,
        isStaffCabin: r.isStaffCabin,
        quantity: qty,
        condition: r.condition,
        status: r.status,
        specification: r.specification,
        sourceRowLocation: r.sourceRowLocation,
      });
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      specifications: Array.from(entry.specifications),
      locations: entry.locations.sort((a, b) => b.quantity - a.quantity || a.roomName.localeCompare(b.roomName)),
    }))
    .sort((a, b) => b.totalQuantity - a.totalQuantity || a.displayName.localeCompare(b.displayName));
}

function normalizeBlockParam(blockParam = '') {
  const cleaned = decodeURIComponent(blockParam).toLowerCase().trim();
  if (cleaned === 'torii' || cleaned === 'torii-block' || cleaned === 'torii block') {
    return 'Torii Block';
  }
  if (
    cleaned === 'examination' ||
    cleaned === 'examination-block' ||
    cleaned === 'examination block'
  ) {
    return 'Examination Block';
  }
  return null;
}

exports.getDashboard = async (req, res, next) => {
  try {
    const payload = await getCached('public:dashboard', 20000, async () => {
      const [metrics, locations] = await Promise.all([
        getDashboardMetrics(),
        Location.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
      ]);
      const blocks = buildBlocksHierarchy(locations, metrics.locationTotals);
      return {
        summary: {
          totalInventory: metrics.totalInventory,
          issuedInventory: metrics.issuedInventory,
          availableInventory: metrics.availableInventory,
          dedicatedAvailableInventory: metrics.dedicatedAvailableInventory,
          floorTaggedAvailableInventory: metrics.floorTaggedAvailableInventory,
          damagedInventory: metrics.damagedInventory,
          totalStockTypes: metrics.totalStockTypes,
          distinctItems: metrics.distinctItems,
          staffAssignmentsCount: metrics.staffAssignmentsCount,
        },
        blockTotals: metrics.blockTotals,
        stockByType: metrics.stockByType,
        blocks,
      };
    });
    res.json(payload);
  } catch (err) {
    next(err);
  }
};

exports.getBlocks = async (req, res, next) => {
  try {
    const payload = await getCached('public:blocks', 20000, async () => {
      const [locations, metrics] = await Promise.all([
        Location.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
        getDashboardMetrics(),
      ]);
      return { blocks: buildBlocksHierarchy(locations, metrics.locationTotals) };
    });
    res.json(payload);
  } catch (err) {
    next(err);
  }
};

exports.getBlockFloors = async (req, res, next) => {
  try {
    const blockName = normalizeBlockParam(req.params.blockId);
    if (!blockName) {
      return res.status(404).json({ error: 'Block not found' });
    }

    const payload = await getCached(`public:floors:${blockName}`, 20000, async () => {
      const locations = await Location.find({ blockName, isActive: true }).sort({ sortOrder: 1 }).lean();
      const locationIds = locations.map((l) => l._id);
      const locLookup = new Map(locations.map((l) => [String(l._id), l]));

      const [floorAllocations, imgLookup] = await Promise.all([
        InventoryAllocation.find({
          locationId: { $in: locationIds },
          status: { $ne: 'Archived' },
          quantity: { $gt: 0 },
        })
          .populate('inventoryItemId')
          .sort({ sourceSlNo: 1, createdAt: 1 })
          .lean(),
        loadImageLookup(),
      ]);

      const locMetricsMap = new Map();
      for (const alloc of floorAllocations) {
        const qty = Number(alloc.quantity) || 0;
        if (qty <= 0) continue;
        const k = String(alloc.locationId);
        if (!locMetricsMap.has(k)) {
          locMetricsMap.set(k, { total: 0, issued: 0, available: 0, damaged: 0 });
        }
        const entry = locMetricsMap.get(k);
        const avail = isAvailableRecord(alloc);
        const dmg = isDamagedRecord(alloc);
        entry.total += qty;
        if (avail) entry.available += qty;
        else entry.issued += qty;
        if (dmg) entry.damaged += qty;
      }

    const isStaffCabinRoom = (roomName = '') =>
      /^Staff Cabin \d+$/i.test(roomName) || /^Cabin \d+$/i.test(roomName);

    const floorsMap = new Map();
    for (const loc of locations) {
      if (!floorsMap.has(loc.floorName)) {
        floorsMap.set(loc.floorName, {
          floorName: loc.floorName,
          totalUnits: 0,
          issuedUnits: 0,
          availableUnits: 0,
          damagedUnits: 0,
          staffCabinUnits: 0,
          sections: new Map(),
          items: [],
          staffItems: [],
          stockTypes: new Set(),
        });
      }
      const floor = floorsMap.get(loc.floorName);
      const m = locMetricsMap.get(String(loc._id)) || { total: 0, issued: 0, available: 0, damaged: 0 };
      floor.totalUnits += m.total;
      floor.issuedUnits += m.issued;
      floor.availableUnits += m.available;
      floor.damagedUnits += m.damaged;
      if (isStaffCabinRoom(loc.roomName)) {
        floor.staffCabinUnits += m.total;
      }

      if (!floor.sections.has(loc.inventorySection)) {
        floor.sections.set(loc.inventorySection, {
          sectionName: loc.inventorySection,
          slug: loc.inventorySection.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
          totalUnits: 0,
          damagedUnits: 0,
          availableUnits: 0,
          rooms: [],
          items: [],
        });
      }
      const sec = floor.sections.get(loc.inventorySection);
      sec.totalUnits += m.total;
      sec.damagedUnits += m.damaged;
      sec.availableUnits += m.available;
      sec.rooms.push({
        locationId: loc._id,
        roomName: loc.roomName,
        originalLocationName: loc.originalLocationName,
        locationType: loc.locationType,
        isStaffCabin: isStaffCabinRoom(loc.roomName),
        totalUnits: m.total,
        issuedUnits: m.issued,
        availableUnits: m.available,
        damagedUnits: m.damaged,
      });
    }

    for (const alloc of floorAllocations) {
      const loc = locLookup.get(String(alloc.locationId));
      if (!loc) continue;
      const floor = floorsMap.get(loc.floorName);
      if (!floor) continue;

      const staffCabin = isStaffCabinRoom(loc.roomName);
      const rawName = alloc.inventoryItemId?.stockName || '';
      const rawType = alloc.inventoryItemId?.stockType || '';
      const rawCategory = alloc.inventoryItemId?.category || '';
      const rawSubCategory = alloc.inventoryItemId?.subCategory || '';
      const displayName = normalizeStockName(rawName, rawType);
      const displayType = normalizeStockType(rawType);
      const displayCategory = normalizeCategoryLabel(rawCategory);
      const domainGroup = alloc.inventoryItemId?.domainGroup || getDomainGroup(rawType);
      const imageUrl = resolveItemImage(
        alloc.inventoryItemId,
        displayName,
        domainGroup,
        imgLookup
      );

      const row = {
        allocationId: alloc._id,
        inventoryItemId: alloc.inventoryItemId?._id,
        locationId: loc._id,
        blockName: loc.blockName,
        floorName: loc.floorName,
        inventorySection: loc.inventorySection,
        roomName: loc.roomName,
        isStaffCabin: staffCabin,
        stockName: rawName,
        stockType: rawType,
        category: rawCategory,
        subCategory: rawSubCategory,
        displayCategory,
        displayName,
        displayType,
        domainGroup,
        imageUrl,
        quantity: alloc.quantity,
        condition: alloc.condition || alloc.inventoryItemId?.condition || 'Good',
        specification: redactPrivateIdentifiers(alloc.inventoryItemId?.specification || '', false),
        status: alloc.status,
        sourceRowLocation: alloc.sourceRowLocation || '',
      };

      floor.items.push(row);
      const secObj = floor.sections.get(loc.inventorySection);
      if (secObj) {
        secObj.items.push(row);
      }
      if (staffCabin) {
        floor.staffItems.push(row);
      }
      if (displayType) {
        floor.stockTypes.add(displayType);
      }
    }

      return {
        blockName,
        categoryImages: imgLookup.categoryImages,
        floors: Array.from(floorsMap.values()).map((f) => {
          const sectionsList = Array.from(f.sections.values()).map((sec) => ({
            sectionName: sec.sectionName,
            slug: sec.slug,
            totalUnits: sec.totalUnits,
            damagedUnits: sec.damagedUnits,
            availableUnits: sec.availableUnits,
            rooms: sec.rooms,
            items: sec.items.map((it, idx) => ({ ...it, serialNumber: idx + 1 })),
            consolidatedItems: consolidateFloorRows(sec.items),
          }));

          const hasFourSectionLayout =
            (blockName === 'Torii Block' || blockName === 'Examination Block') &&
            sectionsList.some(
              (s) => s.sectionName === 'Staff' || /Examination Block/i.test(s.sectionName)
            );

          return {
            floorName: f.floorName,
            hasFourSectionLayout,
            totalUnits: f.totalUnits,
            issuedUnits: f.issuedUnits,
            availableUnits: f.availableUnits,
            damagedUnits: f.damagedUnits,
            staffCabinUnits: f.staffCabinUnits,
            stockTypes: Array.from(f.stockTypes).sort(),
            domainGroupOrder: DOMAIN_GROUP_ORDER,
            sections: sectionsList,
            items: f.items.map((it, idx) => ({ ...it, serialNumber: idx + 1 })),
            staffItems: f.staffItems.map((it, idx) => ({ ...it, serialNumber: idx + 1 })),
            consolidatedItems: consolidateFloorRows(f.items),
            consolidatedStaffItems: consolidateFloorRows(f.staffItems),
          };
        }),
      };
    });
    res.json(payload);
  } catch (err) {
    next(err);
  }
};

exports.getLocationInventory = async (req, res, next) => {
  try {
    const location = await Location.findById(req.params.locationId).lean();
    if (!location) {
      return res.status(404).json({ error: 'Location not found' });
    }

    if (location.locationType === 'Staff Usage') {
      // Redirect/restrict to aggregated summary so employee PII is never returned on public endpoint
      return exports.getStaffAssetsSummary(req, res, next);
    }

    const [allocations, imgLookup] = await Promise.all([
      InventoryAllocation.find({
        locationId: location._id,
        status: { $ne: 'Archived' },
        quantity: { $gt: 0 },
      })
        .populate('inventoryItemId')
        .sort({ sourceSlNo: 1, createdAt: 1 })
        .lean(),
      loadImageLookup(),
    ]);

    const items = allocations.map((alloc, idx) => {
      const rawName = alloc.inventoryItemId?.stockName || '';
      const rawType = alloc.inventoryItemId?.stockType || '';
      const displayName = normalizeStockName(rawName, rawType);
      const displayType = normalizeStockType(rawType);
      const domainGroup = alloc.inventoryItemId?.domainGroup || getDomainGroup(rawType);
      return {
        serialNumber: idx + 1,
        allocationId: alloc._id,
        inventoryItemId: alloc.inventoryItemId?._id,
        stockName: rawName,
        originalStockName: alloc.inventoryItemId?.originalStockName || '',
        stockType: rawType,
        displayName,
        displayType,
        domainGroup,
        imageUrl: resolveItemImage(alloc.inventoryItemId, displayName, domainGroup, imgLookup),
        quantity: alloc.quantity,
        condition: alloc.condition || alloc.inventoryItemId?.condition || 'Good',
        specification: redactPrivateIdentifiers(alloc.inventoryItemId?.specification || '', false),
        status: alloc.status,
        isAvailableUnit: isAvailableRecord(alloc),
        isDamaged: isDamagedRecord(alloc),
        sourceRowLocation: alloc.sourceRowLocation || '',
        remarks: alloc.remarks || alloc.inventoryItemId?.remarks || '',
      };
    });

    const stockTypes = [...new Set(items.map((i) => i.displayType).filter(Boolean))].sort();
    const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);

    res.json({
      location,
      totalQuantity,
      stockTypes,
      items,
    });
  } catch (err) {
    next(err);
  }
};

exports.searchInventory = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim().toLowerCase();
    const stockTypeFilter = (req.query.stockType || '').trim();
    const blockFilter = (req.query.block || '').trim();
    const conditionFilter = (req.query.condition || '').trim().toLowerCase();

    const [allocations, imgLookup] = await Promise.all([
      InventoryAllocation.find({
        status: { $ne: 'Archived' },
        quantity: { $gt: 0 },
      })
        .populate('inventoryItemId')
        .populate('locationId')
        .lean(),
      loadImageLookup(),
    ]);

    const results = [];
    const allDisplayTypes = new Set();
    for (const alloc of allocations) {
      const item = alloc.inventoryItemId;
      const loc = alloc.locationId;
      if (!item || !loc) continue;

      const isStaff = loc.locationType === 'Staff Usage';
      const safeSpec = redactPrivateIdentifiers(item.specification || '', isStaff);
      const safeRoom = isStaff ? 'Staff Usage (Aggregated)' : loc.roomName;
      const displayName = normalizeStockName(item.stockName, item.stockType);
      const displayType = normalizeStockType(item.stockType);
      const domainGroup = item.domainGroup || getDomainGroup(item.stockType);
      const imageUrl = resolveItemImage(item, displayName, domainGroup, imgLookup);
      allDisplayTypes.add(displayType);

      if (
        stockTypeFilter &&
        item.stockType !== stockTypeFilter &&
        displayType !== stockTypeFilter
      ) {
        continue;
      }
      if (blockFilter && loc.blockName !== blockFilter) continue;
      if (conditionFilter) {
        const cond = (alloc.condition || item.condition || 'Good').toLowerCase();
        if (conditionFilter === 'damaged' && !cond.includes('damage')) continue;
        if (conditionFilter !== 'damaged' && !cond.includes(conditionFilter)) continue;
      }

      if (q) {
        const haystack = [
          item.stockName,
          item.originalStockName,
          item.stockType,
          displayName,
          displayType,
          domainGroup,
          loc.blockName,
          loc.floorName,
          loc.inventorySection,
          safeRoom,
          loc.originalLocationName,
          safeSpec,
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(q)) continue;
      }

      results.push({
        allocationId: alloc._id,
        inventoryItemId: item._id,
        locationId: loc._id,
        item: item.stockName || displayName,
        displayName,
        stockType: item.stockType,
        displayType,
        domainGroup,
        imageUrl,
        block: loc.blockName,
        floor: loc.floorName === 'Dedicated' ? loc.inventorySection : loc.floorName,
        section: loc.inventorySection,
        location: safeRoom,
        quantity: alloc.quantity,
        condition: alloc.condition || item.condition || 'Good',
        status: alloc.status,
        specification: safeSpec,
      });
    }

    results.sort((a, b) => b.quantity - a.quantity || a.displayName.localeCompare(b.displayName));

    res.json({
      query: req.query.q || '',
      totalResults: results.length,
      totalUnits: results.reduce((s, r) => s + r.quantity, 0),
      stockTypes: Array.from(allDisplayTypes).sort(),
      results,
    });
  } catch (err) {
    next(err);
  }
};

exports.getItemById = async (req, res, next) => {
  try {
    const item = await InventoryItem.findById(req.params.id).lean();
    if (!item || item.isArchived) {
      return res.status(404).json({ error: 'Inventory item not found' });
    }

    const allocations = await InventoryAllocation.find({
      inventoryItemId: item._id,
      status: { $ne: 'Archived' },
      quantity: { $gt: 0 },
    })
      .populate('locationId')
      .lean();

    const hasStaffUsage = allocations.some((a) => a.locationId?.locationType === 'Staff Usage');

    res.json({
      item: {
        _id: item._id,
        stockType: item.stockType,
        stockName: item.stockName,
        originalStockName: item.originalStockName,
        specification: redactPrivateIdentifiers(item.specification, hasStaffUsage),
        quantity: item.quantity,
        condition: item.condition,
      },
      locations: allocations.map((a) => ({
        allocationId: a._id,
        locationId: a.locationId?._id,
        blockName: a.locationId?.blockName,
        floorName: a.locationId?.floorName,
        inventorySection: a.locationId?.inventorySection,
        roomName:
          a.locationId?.locationType === 'Staff Usage'
            ? 'Staff Usage (Restricted)'
            : a.locationId?.roomName,
        quantity: a.quantity,
        status: a.status,
        condition: a.condition,
      })),
    });
  } catch (err) {
    next(err);
  }
};

exports.getAvailableStock = async (req, res, next) => {
  try {
    const payload = await getCached('public:available-stock', 20000, async () => {
      const [allocations, imgLookup] = await Promise.all([
        InventoryAllocation.find({
          status: { $ne: 'Archived' },
          quantity: { $gt: 0 },
          $or: [{ isAvailableUnit: true }, { status: 'Available' }],
        })
          .populate('inventoryItemId')
          .populate('locationId')
          .sort({ sourceSlNo: 1, createdAt: 1 })
          .lean(),
        loadImageLookup(),
      ]);

      const dedicatedItems = [];
      const floorTaggedAvailable = [];

      for (const alloc of allocations) {
        const rawName = alloc.inventoryItemId?.stockName || '';
        const rawType = alloc.inventoryItemId?.stockType || '';
        const displayName = normalizeStockName(rawName, rawType);
        const domainGroup = alloc.inventoryItemId?.domainGroup || getDomainGroup(rawType);
        const entry = {
          allocationId: alloc._id,
          inventoryItemId: alloc.inventoryItemId?._id,
          stockType: rawType,
          stockName: rawName,
          displayType: normalizeStockType(rawType),
          displayName,
          imageUrl: resolveItemImage(alloc.inventoryItemId, displayName, domainGroup, imgLookup),
          availableQuantity: alloc.quantity,
          specification: redactPrivateIdentifiers(alloc.inventoryItemId?.specification || '', false),
          condition: alloc.condition || alloc.inventoryItemId?.condition || 'Good',
          physicalLocation:
            alloc.locationId?.locationType === 'Available Stock'
              ? 'Available Stock Store'
              : `${alloc.locationId?.blockName} → ${alloc.locationId?.floorName} → ${alloc.locationId?.roomName}`,
          remarks: alloc.remarks || alloc.inventoryItemId?.remarks || '',
          isDedicatedSection: alloc.locationId?.locationType === 'Available Stock',
        };

        if (entry.isDedicatedSection) {
          dedicatedItems.push(entry);
        } else {
          floorTaggedAvailable.push(entry);
        }
      }

      const dedicatedTotal = dedicatedItems.reduce((s, i) => s + i.availableQuantity, 0);
      const floorTaggedTotal = floorTaggedAvailable.reduce((s, i) => s + i.availableQuantity, 0);

      return {
        dedicatedTotal,
        floorTaggedTotal,
        overallAvailableTotal: dedicatedTotal + floorTaggedTotal,
        dedicatedItems,
        floorTaggedAvailable,
      };
    });
    res.json(payload);
  } catch (err) {
    next(err);
  }
};

exports.getStaffAssetsSummary = async (req, res, next) => {
  try {
    const payload = await getCached('public:staff-summary', 20000, async () => {
      // Public read-only summary: NO employee names, NO private device IDs, NO personal remarks
      const [staffAssets, imgLookup] = await Promise.all([
        StaffAsset.find({ returnStatus: { $ne: 'Returned' } })
          .populate('inventoryItemId')
          .lean(),
        loadImageLookup(),
      ]);

      const grouped = new Map();
      let totalQuantity = 0;
      let damagedCount = 0;
      let goodCount = 0;

      for (const sa of staffAssets) {
        const qty = Number(sa.quantity) || 0;
        if (qty <= 0) continue;

        const rawType = sa.inventoryItemId?.stockType || 'Other';
        const rawName = sa.inventoryItemId?.stockName || 'Unnamed Asset';
        const stockType = normalizeStockType(rawType);
        const stockName = normalizeStockName(rawName, rawType);
        const domainGroup = sa.inventoryItemId?.domainGroup || getDomainGroup(rawType);
        const imageUrl = resolveItemImage(sa.inventoryItemId, stockName, domainGroup, imgLookup);
        const key = `${stockType}||${stockName}`;
        const isDmg = sa.returnStatus === 'Damaged' || /damage/i.test(sa.currentCondition || '');

        totalQuantity += qty;
        if (isDmg) damagedCount += qty;
        else goodCount += qty;

        if (!grouped.has(key)) {
          grouped.set(key, {
            stockType,
            stockName,
            imageUrl,
            totalQuantity: 0,
            goodQuantity: 0,
            damagedQuantity: 0,
            notReturnedQuantity: 0,
            issuedDates: new Set(),
            returnDates: new Set(),
          });
        }
        const entry = grouped.get(key);
        entry.totalQuantity += qty;
        if (isDmg) entry.damagedQuantity += qty;
        else entry.goodQuantity += qty;
        if (sa.returnStatus === 'Not Returned') {
          entry.notReturnedQuantity += qty;
        }
        if (sa.issuedDate && String(sa.issuedDate).trim()) {
          const rawIssued = String(sa.issuedDate).trim();
          entry.issuedDates.add(/^\d{4}-\d{2}-\d{2}T/.test(rawIssued) ? rawIssued.slice(0, 10) : rawIssued);
        }
        if (sa.returnDate) {
          const rd = new Date(sa.returnDate);
          if (!Number.isNaN(rd.getTime())) {
            entry.returnDates.add(rd.toISOString().slice(0, 10));
          }
        }
      }

      return {
        privacyNotice:
          'Employee names, device IDs, and individual assignment details are restricted to authorized administrators.',
        totalQuantity,
        goodCount,
        damagedCount,
        aggregatedItems: Array.from(grouped.values())
          .map((e) => ({
            ...e,
            issuedDates: Array.from(e.issuedDates).sort(),
            returnDates: Array.from(e.returnDates).sort(),
          }))
          .sort(
            (a, b) => b.totalQuantity - a.totalQuantity || a.stockName.localeCompare(b.stockName)
          ),
      };
    });
    res.json(payload);
  } catch (err) {
    next(err);
  }
};

exports.getItemBreakdown = async (req, res, next) => {
  try {
    const targetName = (req.query.name || '').trim();
    const targetType = (req.query.type || '').trim();
    if (!targetName) {
      return res.status(400).json({ error: 'Item name is required.' });
    }

    const [allocations, imgLookup] = await Promise.all([
      InventoryAllocation.find({
        status: { $ne: 'Archived' },
        quantity: { $gt: 0 },
      })
        .populate('inventoryItemId')
        .populate('locationId')
        .lean(),
      loadImageLookup(),
    ]);

    const locations = [];
    const specs = new Set();
    let totalUnits = 0;
    let issuedUnits = 0;
    let availableUnits = 0;
    let damagedUnits = 0;
    let resolvedImageUrl = '';

    for (const alloc of allocations) {
      const item = alloc.inventoryItemId;
      const loc = alloc.locationId;
      if (!item || !loc) continue;

      const dName = normalizeStockName(item.stockName, item.stockType);
      const dType = normalizeStockType(item.stockType);
      const dGroup = item.domainGroup || getDomainGroup(item.stockType);

      if (dName.toLowerCase() !== targetName.toLowerCase()) continue;
      if (targetType && dType.toLowerCase() !== targetType.toLowerCase()) continue;

      if (!resolvedImageUrl) {
        resolvedImageUrl = resolveItemImage(item, dName, dGroup, imgLookup);
      }

      const qty = Number(alloc.quantity) || 0;
      const isAvail = isAvailableRecord(alloc);
      const isDmg = isDamagedRecord(alloc);
      const isStaff = loc.locationType === 'Staff Usage';

      totalUnits += qty;
      if (isAvail) availableUnits += qty;
      else issuedUnits += qty;
      if (isDmg) damagedUnits += qty;

      const safeSpec = redactPrivateIdentifiers(item.specification || '', isStaff);
      if (safeSpec && !isStaff) specs.add(safeSpec);

      locations.push({
        allocationId: alloc._id,
        locationId: loc._id,
        blockName: loc.blockName,
        floorName: loc.floorName === 'Dedicated' ? loc.inventorySection : loc.floorName,
        inventorySection: loc.inventorySection,
        roomName: isStaff ? 'Staff Usage (Restricted)' : loc.roomName,
        isStaffUsage: isStaff,
        quantity: qty,
        status: alloc.status,
        condition: alloc.condition || item.condition || 'Good',
        specification: safeSpec,
      });
    }

    // Group staff usage entries into a single aggregated row for privacy
    const nonStaffLocations = locations.filter((l) => !l.isStaffUsage);
    const staffLocations = locations.filter((l) => l.isStaffUsage);
    if (staffLocations.length > 0) {
      nonStaffLocations.push({
        allocationId: 'staff-usage-agg',
        locationId: null,
        blockName: 'Staff Usage',
        floorName: 'Staff Usage',
        inventorySection: 'Staff Usage',
        roomName: 'Issued to Staff (Aggregated)',
        isStaffUsage: true,
        quantity: staffLocations.reduce((s, l) => s + l.quantity, 0),
        status: staffLocations.some((l) => l.status === 'Damaged') ? 'Mixed' : 'Issued',
        condition: staffLocations.some((l) => /damage/i.test(l.condition))
          ? `${staffLocations.filter((l) => /damage/i.test(l.condition)).reduce((s, l) => s + l.quantity, 0)} Damaged`
          : 'Good',
        specification: '',
      });
    }

    res.json({
      displayName: targetName,
      displayType: targetType || (locations[0] ? normalizeStockType(targetType) : ''),
      imageUrl: resolvedImageUrl,
      totalUnits,
      issuedUnits,
      availableUnits,
      damagedUnits,
      specifications: Array.from(specs),
      locations: nonStaffLocations.sort((a, b) => b.quantity - a.quantity),
    });
  } catch (err) {
    next(err);
  }
};
