const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const InventoryItem = require('../models/InventoryItem');
const InventoryAllocation = require('../models/InventoryAllocation');
const Location = require('../models/Location');
const StaffAsset = require('../models/StaffAsset');
const StockTransaction = require('../models/StockTransaction');
const ImportReport = require('../models/ImportReport');
const AssetImage = require('../models/AssetImage');
const {
  getDashboardMetrics,
  recalculateItemTotalQuantity,
  runAtomicOperation,
  isDamagedRecord,
  isAvailableRecord,
} = require('../services/inventoryService');
const {
  normalizeStockName,
  normalizeStockType,
  normalizeCategoryLabel,
  getDomainGroup,
  DOMAIN_GROUP_ORDER,
} = require('../utils/displayNormalizer');

exports.getAdminDashboard = async (req, res, next) => {
  try {
    const [metrics, recentTransactions, latestImportReport, reviewCount] = await Promise.all([
      getDashboardMetrics(),
      StockTransaction.find({})
        .populate('inventoryItemId', 'stockName stockType')
        .populate('sourceLocation', 'blockName floorName roomName')
        .populate('destinationLocation', 'blockName floorName roomName')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      ImportReport.findOne({}).sort({ importedAt: -1 }).lean(),
      InventoryItem.countDocuments({ isArchived: { $ne: true }, needsReview: true }),
    ]);

    res.json({
      summary: {
        totalStock: metrics.totalInventory,
        issuedStock: metrics.issuedInventory,
        availableStock: metrics.availableInventory,
        dedicatedAvailableStock: metrics.dedicatedAvailableInventory,
        floorTaggedAvailableStock: metrics.floorTaggedAvailableInventory,
        damagedStock: metrics.damagedInventory,
        totalStockTypes: metrics.totalStockTypes,
        distinctItems: metrics.distinctItems,
        staffAssignmentsCount: metrics.staffAssignmentsCount,
        needsReviewCount: reviewCount,
      },
      blockTotals: metrics.blockTotals,
      locationTotals: metrics.locationTotals,
      stockByType: metrics.stockByType,
      recentTransactions,
      reconciliationSummary: latestImportReport
        ? {
            importedAt: latestImportReport.importedAt,
            validationPassed: latestImportReport.validationPassed,
            summaryMetrics: latestImportReport.summaryMetrics,
            reconciliationNotes: latestImportReport.reconciliationNotes,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
};

exports.getInventoryList = async (req, res, next) => {
  try {
    const {
      blockName,
      floorName,
      locationId,
      stockType,
      status,
      search,
      needsReview,
      includeZero,
    } = req.query;

    const filter = { status: { $ne: 'Archived' } };
    if (includeZero !== 'true') {
      filter.quantity = { $gt: 0 };
    }
    if (locationId) filter.locationId = locationId;
    if (status) filter.status = status;

    const [allocations, assetImages] = await Promise.all([
      InventoryAllocation.find(filter)
        .populate('inventoryItemId')
        .populate('locationId')
        .sort({ updatedAt: -1 })
        .lean(),
      AssetImage.find({}).lean(),
    ]);

    const itemImgMap = {};
    const catImgMap = {};
    for (const img of assetImages) {
      if (img.kind === 'item') itemImgMap[img.key] = img.imageUrl;
      if (img.kind === 'category') catImgMap[img.key] = img.imageUrl;
    }

    const q = (search || '').trim().toLowerCase();

    const filtered = allocations.filter((a) => {
      const item = a.inventoryItemId;
      const loc = a.locationId;
      if (!item || !loc) return false;
      if (blockName && loc.blockName !== blockName) return false;
      if (floorName && loc.floorName !== floorName) return false;
      if (stockType && item.stockType !== stockType) return false;
      if (needsReview === 'true' && !item.needsReview) return false;
      if (q) {
        const hay = [
          item.stockName,
          item.originalStockName,
          item.stockType,
          item.specification,
          a.condition,
          a.remarks,
          loc.blockName,
          loc.floorName,
          loc.roomName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const allStockTypes = await InventoryItem.distinct('stockType', { isArchived: { $ne: true } });
    const allStockNames = await InventoryItem.distinct('stockName', {
      isArchived: { $ne: true },
      stockName: { $ne: '' },
    });
    const displayTypes = [
      ...new Set(allStockTypes.filter(Boolean).map((t) => normalizeStockType(t))),
    ].sort();

    res.json({
      count: filtered.length,
      totalQuantity: filtered.reduce((s, a) => s + a.quantity, 0),
      stockTypes: displayTypes,
      rawStockTypes: allStockTypes.filter(Boolean).sort(),
      stockNames: allStockNames.filter(Boolean).sort(),
      items: filtered.map((a) => {
        const dName = normalizeStockName(a.inventoryItemId.stockName, a.inventoryItemId.stockType);
        const dGroup = a.inventoryItemId.domainGroup || getDomainGroup(a.inventoryItemId.stockType);
        const resolvedImg =
          a.inventoryItemId.imageUrl ||
          itemImgMap[dName.toLowerCase().trim()] ||
          catImgMap[dGroup.toLowerCase().trim()] ||
          '';
        return {
          allocationId: a._id,
          inventoryItemId: a.inventoryItemId._id,
          locationId: a.locationId._id,
          blockName: a.locationId.blockName,
          floorName: a.locationId.floorName,
          inventorySection: a.locationId.inventorySection,
          roomName: a.locationId.roomName,
          locationType: a.locationId.locationType,
          stockType: a.inventoryItemId.stockType,
          stockName: a.inventoryItemId.stockName,
          domainGroup: dGroup,
          displayType: normalizeStockType(a.inventoryItemId.stockType),
          displayName: dName,
          imageUrl: resolvedImg,
          originalStockName: a.inventoryItemId.originalStockName,
          specification: a.inventoryItemId.specification,
          quantity: a.quantity,
          condition: a.condition || a.inventoryItemId.condition || '',
          status: a.status,
          isAvailableUnit: isAvailableRecord(a),
          isDamaged: isDamagedRecord(a),
          remarks: a.remarks || a.inventoryItemId.remarks || '',
          needsReview: a.inventoryItemId.needsReview,
          updatedAt: a.updatedAt,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
};

exports.addInventory = async (req, res, next) => {
  try {
    const {
      locationId,
      newLocation,
      blockName,
      floorName,
      inventorySection,
      roomName,
      stockType,
      domainGroup = '',
      stockName,
      quantity,
      specification = '',
      condition = 'Good',
      remarks = '',
      imageUrl = '',
      reason = 'New stock added by administrator',
      markAsAvailable = false,
    } = req.body || {};

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer.' });
    }
    if (!stockType || !String(stockType).trim()) {
      return res.status(400).json({ error: 'Stock Type is required.' });
    }
    if (!stockName || !String(stockName).trim()) {
      return res.status(400).json({ error: 'Stock Name is required.' });
    }

    let location = null;
    if (newLocation && newLocation.blockName && newLocation.floorName && newLocation.roomName) {
      const bName = String(newLocation.blockName).trim();
      const fName = String(newLocation.floorName).trim();
      const sName = String(newLocation.inventorySection || 'Indoor').trim();
      const rName = String(newLocation.roomName).trim();
      const lType =
        newLocation.locationType ||
        (sName === 'Outdoor'
          ? 'Outdoor'
          : sName === 'Seminar Hall'
          ? 'Seminar Hall'
          : bName === 'Available Stock'
          ? 'Available Stock'
          : bName === 'Staff Usage'
          ? 'Staff Usage'
          : 'Indoor');

      location = await Location.findOne({
        blockName: bName,
        floorName: fName,
        inventorySection: sName,
        roomName: rName,
      });

      if (!location) {
        const maxSort = await Location.findOne({}).sort({ sortOrder: -1 }).lean();
        location = await Location.create({
          blockName: bName,
          floorName: fName,
          inventorySection: sName,
          roomName: rName,
          originalLocationName: rName,
          locationType: lType,
          sortOrder: (maxSort?.sortOrder || 18) + 1,
        });
      }
    } else if (locationId) {
      location = await Location.findById(locationId);
    } else if (blockName && floorName && inventorySection && roomName) {
      location = await Location.findOne({ blockName, floorName, inventorySection, roomName });
    }

    if (!location) {
      return res.status(400).json({ error: 'Valid target Location is required.' });
    }

    const cleanStockType = String(stockType).trim();
    const cleanStockName = String(stockName).trim();
    const cleanDomainGroup = String(domainGroup || '').trim() || getDomainGroup(cleanStockType);
    const cleanImageUrl = String(imageUrl || '').trim();

    const isAvailable =
      Boolean(markAsAvailable) || location.locationType === 'Available Stock';
    const isDamaged = /damage/i.test(condition);
    const status = isAvailable ? 'Available' : isDamaged ? 'Damaged' : 'Issued';

    const result = await runAtomicOperation(async (session) => {
      const opts = session ? { session } : {};
      const [item] = await InventoryItem.create(
        [
          {
            stockType: cleanStockType,
            domainGroup: cleanDomainGroup,
            stockName: cleanStockName,
            originalStockName: cleanStockName,
            imageUrl: cleanImageUrl,
            specification: String(specification).trim(),
            quantity: qty,
            condition: String(condition).trim(),
            remarks: String(remarks).trim(),
            needsReview: false,
          },
        ],
        opts
      );

      if (cleanImageUrl) {
        const dName = normalizeStockName(cleanStockName, cleanStockType);
        await AssetImage.findOneAndUpdate(
          { kind: 'item', key: dName.toLowerCase() },
          { kind: 'item', key: dName.toLowerCase(), label: dName, imageUrl: cleanImageUrl },
          { upsert: true, new: true, ...opts }
        );
      }

      const [allocation] = await InventoryAllocation.create(
        [
          {
            inventoryItemId: item._id,
            locationId: location._id,
            quantity: qty,
            status,
            condition: String(condition).trim(),
            remarks: String(remarks).trim(),
            sourceRowLocation: location.roomName,
            isAvailableUnit: isAvailable,
          },
        ],
        opts
      );

      const [tx] = await StockTransaction.create(
        [
          {
            inventoryItemId: item._id,
            allocationId: allocation._id,
            transactionType: 'STOCK_IN',
            destinationLocation: location._id,
            previousQuantity: 0,
            changeQuantity: qty,
            newQuantity: qty,
            reason: String(reason).trim() || 'New inventory added',
            performedBy: req.admin.email,
            performedById: req.admin._id,
          },
        ],
        opts
      );

      return { item, allocation, tx };
    });

    res.status(201).json({
      message: 'Inventory item added successfully.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

exports.getInventoryItemById = async (req, res, next) => {
  try {
    const allocation = await InventoryAllocation.findById(req.params.id)
      .populate('inventoryItemId')
      .populate('locationId')
      .lean();

    if (!allocation || !allocation.inventoryItemId || !allocation.locationId) {
      return res.status(404).json({ error: 'Inventory allocation record not found.' });
    }

    const item = allocation.inventoryItemId;
    const loc = allocation.locationId;
    const displayType = normalizeStockType(item.stockType);
    const displayName = normalizeStockName(item.stockName, item.stockType);
    const displayCategory = normalizeCategoryLabel(item.category || '');

    res.json({
      record: {
        allocationId: allocation._id,
        inventoryItemId: item._id,
        locationId: loc._id,
        blockName: loc.blockName,
        floorName: loc.floorName,
        inventorySection: loc.inventorySection,
        roomName: loc.roomName,
        locationType: loc.locationType,
        stockType: item.stockType,
        domainGroup: item.domainGroup || getDomainGroup(item.stockType),
        category: item.category || '',
        subCategory: item.subCategory || '',
        stockName: item.stockName,
        originalStockName: item.originalStockName,
        displayType,
        displayName,
        displayCategory,
        imageUrl: item.imageUrl || '',
        specification: item.specification || '',
        quantity: allocation.quantity,
        condition: allocation.condition || item.condition || 'Good',
        status: allocation.status,
        isAvailableUnit: isAvailableRecord(allocation),
        isDamaged: isDamagedRecord(allocation),
        remarks: allocation.remarks || item.remarks || '',
        updatedAt: allocation.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.updateInventoryDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      stockType,
      domainGroup,
      category,
      stockName,
      specification,
      condition,
      remarks,
      imageUrl,
      reason,
    } = req.body || {};

    const allocation = await InventoryAllocation.findById(id).populate('inventoryItemId');
    if (!allocation || !allocation.inventoryItemId) {
      return res.status(404).json({ error: 'Inventory allocation record not found.' });
    }

    const originalItem = allocation.inventoryItemId;
    const prevSnapshot = {
      stockType: originalItem.stockType,
      category: originalItem.category || '',
      stockName: originalItem.stockName,
      specification: originalItem.specification,
      condition: allocation.condition,
      remarks: allocation.remarks,
    };

    const nextStockType = stockType !== undefined ? String(stockType).trim() : originalItem.stockType;
    const nextDomainGroup =
      domainGroup !== undefined
        ? String(domainGroup).trim()
        : originalItem.domainGroup || getDomainGroup(nextStockType);
    const nextCategory =
      category !== undefined ? String(category).trim() : originalItem.category || '';
    const nextStockName =
      stockName !== undefined ? String(stockName).trim() : originalItem.stockName;
    const nextSpec =
      specification !== undefined ? String(specification).trim() : originalItem.specification;
    const nextImageUrl =
      imageUrl !== undefined ? String(imageUrl).trim() : originalItem.imageUrl || '';

    const identityChanged =
      nextStockName !== originalItem.stockName ||
      nextStockType !== originalItem.stockType ||
      nextCategory !== (originalItem.category || '') ||
      nextSpec !== (originalItem.specification || '');

    // If multiple active locations share this InventoryItem and the admin renamed/edited its identity,
    // split a dedicated InventoryItem for this allocation so other rooms stay untouched.
    let item = originalItem;
    const siblingCount = await InventoryAllocation.countDocuments({
      inventoryItemId: originalItem._id,
      status: { $ne: 'Archived' },
    });

    if (identityChanged && siblingCount > 1) {
      item = await InventoryItem.create({
        assetGroupId: originalItem.assetGroupId,
        stockType: nextStockType,
        domainGroup: nextDomainGroup,
        category: nextCategory,
        subCategory: originalItem.subCategory || '',
        stockName: nextStockName,
        originalStockName: originalItem.originalStockName || originalItem.stockName,
        imageUrl: nextImageUrl,
        specification: nextSpec,
        quantity: allocation.quantity,
        condition: condition !== undefined ? String(condition).trim() : allocation.condition,
        remarks: remarks !== undefined ? String(remarks).trim() : allocation.remarks,
        needsReview: !nextStockName,
      });
      allocation.inventoryItemId = item._id;
    } else {
      item.stockType = nextStockType;
      item.domainGroup = nextDomainGroup;
      item.category = nextCategory;
      item.stockName = nextStockName;
      if (!item.originalStockName) item.originalStockName = nextStockName;
      item.specification = nextSpec;
      item.imageUrl = nextImageUrl;
      item.needsReview = !item.stockName;
    }

    if (item.imageUrl) {
      const dName = normalizeStockName(item.stockName, item.stockType);
      await AssetImage.findOneAndUpdate(
        { kind: 'item', key: dName.toLowerCase() },
        { kind: 'item', key: dName.toLowerCase(), label: dName, imageUrl: item.imageUrl },
        { upsert: true, new: true }
      );
    }

    if (condition !== undefined) {
      const cond = String(condition).trim();
      allocation.condition = cond;
      item.condition = cond;
      if (/damage/i.test(cond)) {
        allocation.status = 'Damaged';
      } else if (allocation.isAvailableUnit) {
        allocation.status = 'Available';
      } else {
        allocation.status = 'Issued';
      }
    }
    if (remarks !== undefined) {
      allocation.remarks = String(remarks).trim();
      item.remarks = String(remarks).trim();
    }

    await item.save();
    await allocation.save();
    await recalculateItemTotalQuantity(originalItem._id);
    if (String(item._id) !== String(originalItem._id)) {
      await recalculateItemTotalQuantity(item._id);
    }

    await StockTransaction.create({
      inventoryItemId: item._id,
      allocationId: allocation._id,
      transactionType: 'CORRECTION',
      sourceLocation: allocation.locationId,
      destinationLocation: allocation.locationId,
      previousQuantity: allocation.quantity,
      changeQuantity: 0,
      newQuantity: allocation.quantity,
      reason: String(reason || 'Updated item details / name').trim(),
      performedBy: req.admin.email,
      performedById: req.admin._id,
      metadata: {
        previous: prevSnapshot,
        updated: {
          stockType: item.stockType,
          category: item.category,
          stockName: item.stockName,
          specification: item.specification,
          condition: allocation.condition,
          remarks: allocation.remarks,
        },
      },
    });

    res.json({ message: 'Inventory record updated.', allocation, item });
  } catch (err) {
    next(err);
  }
};

exports.adjustQuantity = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { mode, amount, reason } = req.body || {};

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'A reason is required for every quantity adjustment.' });
    }

    const deltaInput = Number(amount);
    if (!Number.isInteger(deltaInput) || deltaInput <= 0) {
      return res.status(400).json({ error: 'Adjustment amount must be a positive integer.' });
    }
    if (!['increase', 'decrease'].includes(mode)) {
      return res.status(400).json({ error: 'Mode must be "increase" or "decrease".' });
    }

    const allocation = await InventoryAllocation.findById(id);
    if (!allocation || allocation.status === 'Archived') {
      return res.status(404).json({ error: 'Active inventory allocation not found.' });
    }

    const previousQuantity = allocation.quantity;
    const changeQuantity = mode === 'increase' ? deltaInput : -deltaInput;
    const newQuantity = previousQuantity + changeQuantity;

    if (newQuantity < 0) {
      return res.status(400).json({
        error: `Cannot reduce quantity by ${deltaInput}. Current quantity is ${previousQuantity}; negative quantities are not permitted.`,
      });
    }

    const result = await runAtomicOperation(async (session) => {
      const opts = session ? { session } : {};
      allocation.quantity = newQuantity;
      await allocation.save(opts);

      await recalculateItemTotalQuantity(allocation.inventoryItemId, session);

      const [tx] = await StockTransaction.create(
        [
          {
            inventoryItemId: allocation.inventoryItemId,
            allocationId: allocation._id,
            transactionType: mode === 'increase' ? 'STOCK_IN' : 'STOCK_OUT',
            sourceLocation: mode === 'decrease' ? allocation.locationId : null,
            destinationLocation: mode === 'increase' ? allocation.locationId : null,
            previousQuantity,
            changeQuantity,
            newQuantity,
            reason: String(reason).trim(),
            performedBy: req.admin.email,
            performedById: req.admin._id,
          },
        ],
        opts
      );

      return { allocation, transaction: tx };
    });

    res.json({
      message: `Quantity ${mode === 'increase' ? 'increased' : 'decreased'} from ${previousQuantity} to ${newQuantity}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

exports.deleteOrArchiveInventory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { archive, reason } = req.query;

    const allocation = await InventoryAllocation.findById(id);
    if (!allocation) {
      return res.status(404).json({ error: 'Inventory allocation not found.' });
    }

    const historyCount = await StockTransaction.countDocuments({
      $or: [{ allocationId: allocation._id }, { inventoryItemId: allocation.inventoryItemId }],
    });

    if (historyCount > 0 && archive !== 'true') {
      return res.status(409).json({
        error:
          'Cannot delete inventory records that have transaction history. Archive/deactivate this record instead.',
        hasHistory: true,
        historyCount,
      });
    }

    if (historyCount > 0) {
      const previousQuantity = allocation.quantity;
      allocation.status = 'Archived';
      allocation.quantity = 0;
      await allocation.save();
      await recalculateItemTotalQuantity(allocation.inventoryItemId);

      await StockTransaction.create({
        inventoryItemId: allocation.inventoryItemId,
        allocationId: allocation._id,
        transactionType: 'CORRECTION',
        sourceLocation: allocation.locationId,
        previousQuantity,
        changeQuantity: -previousQuantity,
        newQuantity: 0,
        reason: reason || 'Archived inventory allocation by administrator',
        performedBy: req.admin.email,
        performedById: req.admin._id,
      });

      return res.json({ message: 'Inventory allocation archived while preserving transaction history.' });
    }

    await InventoryAllocation.deleteOne({ _id: allocation._id });
    const remainingAllocations = await InventoryAllocation.countDocuments({
      inventoryItemId: allocation.inventoryItemId,
    });
    if (remainingAllocations === 0) {
      await InventoryItem.deleteOne({ _id: allocation.inventoryItemId });
    } else {
      await recalculateItemTotalQuantity(allocation.inventoryItemId);
    }

    return res.json({ message: 'Inventory record deleted.' });
  } catch (err) {
    next(err);
  }
};

exports.transferInventory = async (req, res, next) => {
  try {
    const {
      sourceAllocationId,
      destinationLocationId,
      quantity,
      moveToAvailableStock = false,
      reason,
    } = req.body || {};

    const transferQty = Number(quantity);
    if (!Number.isInteger(transferQty) || transferQty <= 0) {
      return res.status(400).json({ error: 'Transfer quantity must be a positive integer.' });
    }
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'Transfer reason is required.' });
    }

    const sourceAllocation = await InventoryAllocation.findById(sourceAllocationId);
    if (!sourceAllocation || sourceAllocation.status === 'Archived') {
      return res.status(404).json({ error: 'Source allocation not found.' });
    }
    if (sourceAllocation.quantity < transferQty) {
      return res.status(400).json({
        error: `Insufficient quantity in source location. Available: ${sourceAllocation.quantity}, requested: ${transferQty}.`,
      });
    }

    let destinationLocation = null;
    if (moveToAvailableStock) {
      destinationLocation = await Location.findOne({ locationType: 'Available Stock' });
    } else if (destinationLocationId) {
      destinationLocation = await Location.findById(destinationLocationId);
    }

    if (!destinationLocation) {
      return res.status(400).json({ error: 'Destination location not found.' });
    }

    if (
      String(sourceAllocation.locationId) === String(destinationLocation._id) &&
      Boolean(moveToAvailableStock) === isAvailableRecord(sourceAllocation)
    ) {
      return res.status(400).json({ error: 'Source and destination locations are identical.' });
    }

    const isDestAvailable =
      Boolean(moveToAvailableStock) || destinationLocation.locationType === 'Available Stock';
    const destStatus = isDestAvailable
      ? 'Available'
      : sourceAllocation.status === 'Damaged'
      ? 'Damaged'
      : 'Issued';

    const result = await runAtomicOperation(async (session) => {
      const opts = session ? { session } : {};
      const prevSourceQty = sourceAllocation.quantity;
      const newSourceQty = prevSourceQty - transferQty;

      sourceAllocation.quantity = newSourceQty;
      await sourceAllocation.save(opts);

      let destAllocation = await InventoryAllocation.findOne(
        {
          inventoryItemId: sourceAllocation.inventoryItemId,
          locationId: destinationLocation._id,
          status: destStatus,
          condition: sourceAllocation.condition,
        },
        null,
        opts
      );

      if (destAllocation) {
        destAllocation.quantity += transferQty;
        destAllocation.isAvailableUnit = isDestAvailable;
        await destAllocation.save(opts);
      } else {
        const [created] = await InventoryAllocation.create(
          [
            {
              inventoryItemId: sourceAllocation.inventoryItemId,
              locationId: destinationLocation._id,
              quantity: transferQty,
              status: destStatus,
              condition: sourceAllocation.condition,
              remarks: sourceAllocation.remarks,
              sourceRowLocation: destinationLocation.roomName,
              isAvailableUnit: isDestAvailable,
            },
          ],
          opts
        );
        destAllocation = created;
      }

      await recalculateItemTotalQuantity(sourceAllocation.inventoryItemId, session);

      const [tx] = await StockTransaction.create(
        [
          {
            inventoryItemId: sourceAllocation.inventoryItemId,
            allocationId: sourceAllocation._id,
            transactionType: 'TRANSFER',
            sourceLocation: sourceAllocation.locationId,
            destinationLocation: destinationLocation._id,
            previousQuantity: prevSourceQty,
            changeQuantity: transferQty,
            newQuantity: newSourceQty,
            reason: String(reason).trim(),
            performedBy: req.admin.email,
            performedById: req.admin._id,
            metadata: {
              destinationAllocationId: destAllocation._id,
              destinationNewQuantity: destAllocation.quantity,
              movedToAvailableStock: isDestAvailable,
            },
          },
        ],
        opts
      );

      return { sourceAllocation, destAllocation, transaction: tx };
    });

    res.json({
      message: `Successfully transferred ${transferQty} unit(s) to ${destinationLocation.blockName} → ${destinationLocation.roomName}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

exports.issueToStaff = async (req, res, next) => {
  try {
    const {
      sourceAllocationId,
      employeeName,
      quantity = 1,
      issuedDate,
      returnDate = null,
      returnStatus,
      conditionAtIssue = 'Good',
      specification = '',
      remarks = '',
      reason = 'Issued asset to employee',
      stockType,
      stockName,
    } = req.body || {};

    if (!employeeName || !String(employeeName).trim()) {
      return res.status(400).json({ error: 'Employee name is required.' });
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Issued quantity must be a positive integer.' });
    }

    const staffLoc = await Location.findOne({ locationType: 'Staff Usage' });
    if (!staffLoc) {
      return res.status(500).json({ error: 'Staff Usage location not configured.' });
    }

    const result = await runAtomicOperation(async (session) => {
      const opts = session ? { session } : {};
      let itemId = null;
      let sourceLocId = null;
      let specToUse = String(specification).trim();

      if (sourceAllocationId) {
        const sourceAlloc = await InventoryAllocation.findById(sourceAllocationId, null, opts).populate(
          'inventoryItemId'
        );
        if (!sourceAlloc || sourceAlloc.status === 'Archived') {
          const err = new Error('Source allocation not found.');
          err.statusCode = 404;
          throw err;
        }
        if (sourceAlloc.quantity < qty) {
          const err = new Error(
            `Insufficient stock at source location. Available: ${sourceAlloc.quantity}`
          );
          err.statusCode = 400;
          throw err;
        }
        sourceAlloc.quantity -= qty;
        await sourceAlloc.save(opts);
        itemId = sourceAlloc.inventoryItemId._id;
        sourceLocId = sourceAlloc.locationId;
        if (!specToUse) specToUse = sourceAlloc.inventoryItemId.specification || '';
      } else {
        if (!stockType || !stockName) {
          const err = new Error('Either sourceAllocationId or stockType + stockName is required.');
          err.statusCode = 400;
          throw err;
        }
        const [newItem] = await InventoryItem.create(
          [
            {
              stockType: String(stockType).trim(),
              stockName: String(stockName).trim(),
              originalStockName: String(stockName).trim(),
              specification: specToUse,
              quantity: qty,
              condition: String(conditionAtIssue).trim(),
              remarks: String(remarks).trim(),
            },
          ],
          opts
        );
        itemId = newItem._id;
      }

      const isDmg = /damage/i.test(conditionAtIssue);
      const [staffAlloc] = await InventoryAllocation.create(
        [
          {
            inventoryItemId: itemId,
            locationId: staffLoc._id,
            quantity: qty,
            status: isDmg ? 'Damaged' : 'Issued',
            condition: String(conditionAtIssue).trim(),
            remarks: String(remarks).trim(),
            sourceRowLocation: String(employeeName).trim(),
            isAvailableUnit: false,
          },
        ],
        opts
      );

      const parsedReturnDate = returnDate ? new Date(returnDate) : null;
      const validReturnStatuses = ['Issued', 'Returned', 'Not Returned', 'Damaged'];
      const effectiveStatus = validReturnStatuses.includes(returnStatus)
        ? returnStatus
        : isDmg
        ? 'Damaged'
        : 'Issued';

      const [staffAsset] = await StaffAsset.create(
        [
          {
            employeeName: String(employeeName).trim(),
            inventoryItemId: itemId,
            allocationId: staffAlloc._id,
            specification: specToUse,
            quantity: qty,
            issuedDate: issuedDate || new Date().toISOString().slice(0, 10),
            returnDate: parsedReturnDate && !Number.isNaN(parsedReturnDate.getTime()) ? parsedReturnDate : null,
            conditionAtIssue: String(conditionAtIssue).trim(),
            currentCondition: String(conditionAtIssue).trim(),
            returnStatus: effectiveStatus,
            remarks: String(remarks).trim(),
          },
        ],
        opts
      );

      await recalculateItemTotalQuantity(itemId, session);

      const [tx] = await StockTransaction.create(
        [
          {
            inventoryItemId: itemId,
            allocationId: staffAlloc._id,
            transactionType: 'ISSUE',
            sourceLocation: sourceLocId,
            destinationLocation: staffLoc._id,
            previousQuantity: 0,
            changeQuantity: qty,
            newQuantity: qty,
            reason: String(reason).trim(),
            performedBy: req.admin.email,
            performedById: req.admin._id,
            metadata: {
              employeeName: staffAsset.employeeName,
              conditionAtIssue,
              issuedDate: staffAsset.issuedDate,
            },
          },
        ],
        opts
      );

      return { staffAsset, staffAlloc, transaction: tx };
    });

    res.status(201).json({
      message: `Asset issued to ${employeeName}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

exports.returnStaffAsset = async (req, res, next) => {
  try {
    const {
      staffAssetId,
      destinationLocationId,
      returnDate,
      returnCondition = 'Good',
      remarks = '',
      reason = 'Asset returned by employee',
    } = req.body || {};

    const staffAsset = await StaffAsset.findById(staffAssetId);
    if (!staffAsset) {
      return res.status(404).json({ error: 'Staff asset record not found.' });
    }
    if (staffAsset.returnStatus === 'Returned') {
      return res.status(400).json({ error: 'This asset has already been returned.' });
    }

    let destinationLocation = null;
    if (destinationLocationId) {
      destinationLocation = await Location.findById(destinationLocationId);
    } else {
      destinationLocation = await Location.findOne({ locationType: 'Available Stock' });
    }

    if (!destinationLocation) {
      return res.status(400).json({ error: 'Valid destination return location is required.' });
    }

    const isAvailable = destinationLocation.locationType === 'Available Stock';
    const isDmg = /damage/i.test(returnCondition);
    const destStatus = isDmg ? 'Damaged' : isAvailable ? 'Available' : 'Issued';

    const result = await runAtomicOperation(async (session) => {
      const opts = session ? { session } : {};
      const staffLoc = await Location.findOne({ locationType: 'Staff Usage' }, null, opts);

      let staffAlloc = null;
      if (staffAsset.allocationId) {
        staffAlloc = await InventoryAllocation.findById(staffAsset.allocationId, null, opts);
      }
      const prevStaffQty = staffAlloc ? staffAlloc.quantity : staffAsset.quantity;

      if (staffAlloc) {
        staffAlloc.quantity = Math.max(0, staffAlloc.quantity - staffAsset.quantity);
        if (staffAlloc.quantity === 0) staffAlloc.status = 'Archived';
        await staffAlloc.save(opts);
      }

      const [destAlloc] = await InventoryAllocation.create(
        [
          {
            inventoryItemId: staffAsset.inventoryItemId,
            locationId: destinationLocation._id,
            quantity: staffAsset.quantity,
            status: destStatus,
            condition: String(returnCondition).trim(),
            remarks: String(remarks || staffAsset.remarks || '').trim(),
            sourceRowLocation: destinationLocation.roomName,
            isAvailableUnit: isAvailable && !isDmg,
          },
        ],
        opts
      );

      const parsedRetDate = returnDate ? new Date(returnDate) : new Date();
      staffAsset.returnStatus = 'Returned';
      staffAsset.returnDate = !Number.isNaN(parsedRetDate.getTime()) ? parsedRetDate : new Date();
      staffAsset.currentCondition = String(returnCondition).trim();
      if (remarks) staffAsset.remarks = String(remarks).trim();
      await staffAsset.save(opts);

      await recalculateItemTotalQuantity(staffAsset.inventoryItemId, session);

      const [tx] = await StockTransaction.create(
        [
          {
            inventoryItemId: staffAsset.inventoryItemId,
            allocationId: destAlloc._id,
            transactionType: 'RETURN',
            sourceLocation: staffLoc?._id || null,
            destinationLocation: destinationLocation._id,
            previousQuantity: prevStaffQty,
            changeQuantity: staffAsset.quantity,
            newQuantity: destAlloc.quantity,
            reason: String(reason).trim(),
            performedBy: req.admin.email,
            performedById: req.admin._id,
            metadata: {
              employeeName: staffAsset.employeeName,
              returnCondition,
              returnDate: staffAsset.returnDate,
            },
          },
        ],
        opts
      );

      return { staffAsset, destAlloc, transaction: tx };
    });

    res.json({
      message: `Asset returned from ${staffAsset.employeeName} to ${destinationLocation.roomName}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

exports.recordDamage = async (req, res, next) => {
  try {
    const {
      allocationId,
      damagedQuantity,
      damageCondition = 'Damaged',
      remarks = '',
      reason,
    } = req.body || {};

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'Reason / incident note is required when recording damage.' });
    }

    const allocation = await InventoryAllocation.findById(allocationId);
    if (!allocation || allocation.status === 'Archived') {
      return res.status(404).json({ error: 'Inventory allocation not found.' });
    }

    const qty = Number(damagedQuantity || allocation.quantity);
    if (!Number.isInteger(qty) || qty <= 0 || qty > allocation.quantity) {
      return res.status(400).json({
        error: `Damaged quantity must be between 1 and ${allocation.quantity}.`,
      });
    }

    const result = await runAtomicOperation(async (session) => {
      const opts = session ? { session } : {};
      const condText = /damage/i.test(damageCondition) ? String(damageCondition).trim() : `Damaged - ${damageCondition}`;
      let damagedAlloc = allocation;

      if (qty < allocation.quantity) {
        allocation.quantity -= qty;
        await allocation.save(opts);

        const [split] = await InventoryAllocation.create(
          [
            {
              inventoryItemId: allocation.inventoryItemId,
              locationId: allocation.locationId,
              quantity: qty,
              status: 'Damaged',
              condition: condText,
              remarks: String(remarks).trim(),
              sourceRowLocation: allocation.sourceRowLocation,
              isAvailableUnit: false,
            },
          ],
          opts
        );
        damagedAlloc = split;
      } else {
        allocation.status = 'Damaged';
        allocation.condition = condText;
        allocation.isAvailableUnit = false;
        if (remarks) allocation.remarks = String(remarks).trim();
        await allocation.save(opts);
      }

      // Sync StaffAsset if linked
      await StaffAsset.updateMany(
        { allocationId: allocation._id, returnStatus: { $ne: 'Returned' } },
        {
          currentCondition: condText,
          returnStatus: 'Damaged',
          ...(remarks ? { remarks: String(remarks).trim() } : {}),
        },
        opts
      );

      const [tx] = await StockTransaction.create(
        [
          {
            inventoryItemId: allocation.inventoryItemId,
            allocationId: damagedAlloc._id,
            transactionType: 'DAMAGE',
            sourceLocation: allocation.locationId,
            destinationLocation: allocation.locationId,
            previousQuantity: allocation.quantity + (qty < allocation.quantity ? qty : 0),
            changeQuantity: qty,
            newQuantity: damagedAlloc.quantity,
            reason: String(reason).trim(),
            performedBy: req.admin.email,
            performedById: req.admin._id,
            metadata: { condition: condText, remarks },
          },
        ],
        opts
      );

      return { damagedAllocation: damagedAlloc, transaction: tx };
    });

    res.json({
      message: `Recorded ${qty} damaged unit(s).`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

exports.getAdminStaffAssets = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {};
    if (status) filter.returnStatus = status;

    const [assets, assetImages] = await Promise.all([
      StaffAsset.find(filter)
        .populate('inventoryItemId', 'stockType stockName specification condition imageUrl domainGroup')
        .sort({ createdAt: 1, sourceSlNo: 1 })
        .lean(),
      AssetImage.find({}).lean(),
    ]);

    const itemImgMap = {};
    const catImgMap = {};
    for (const img of assetImages) {
      if (img.kind === 'item') itemImgMap[img.key] = img.imageUrl;
      if (img.kind === 'category') catImgMap[img.key] = img.imageUrl;
    }

    const q = (search || '').trim().toLowerCase();
    const filtered = assets
      .filter((a) => {
        if (!q) return true;
        const hay = [
          a.employeeName,
          a.inventoryItemId?.stockType,
          a.inventoryItemId?.stockName,
          a.specification,
          a.currentCondition,
          a.remarks,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .map((a) => {
        const rawName = a.inventoryItemId?.stockName || '';
        const rawType = a.inventoryItemId?.stockType || '';
        const dName = normalizeStockName(rawName, rawType);
        const dGroup = a.inventoryItemId?.domainGroup || getDomainGroup(rawType);
        return {
          ...a,
          displayName: dName,
          imageUrl:
            a.inventoryItemId?.imageUrl ||
            itemImgMap[dName.toLowerCase().trim()] ||
            catImgMap[dGroup.toLowerCase().trim()] ||
            '',
        };
      });

    res.json({
      count: filtered.length,
      totalUnits: filtered.reduce((s, a) => s + (a.returnStatus === 'Returned' ? 0 : a.quantity), 0),
      assets: filtered,
    });
  } catch (err) {
    next(err);
  }
};

exports.updateStaffAsset = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      employeeName,
      stockType,
      stockName,
      quantity,
      specification,
      issuedDate,
      returnDate,
      conditionAtIssue,
      currentCondition,
      returnStatus,
      remarks,
      reason = 'Updated staff inventory record',
    } = req.body || {};

    const staffAsset = await StaffAsset.findById(id).populate('inventoryItemId');
    if (!staffAsset) {
      return res.status(404).json({ error: 'Staff asset record not found.' });
    }

    if (employeeName !== undefined && !String(employeeName).trim()) {
      return res.status(400).json({ error: 'Employee name cannot be empty.' });
    }
    if (quantity !== undefined) {
      const q = Number(quantity);
      if (!Number.isInteger(q) || q < 0) {
        return res.status(400).json({ error: 'Quantity must be a non-negative integer.' });
      }
    }

    const validStatuses = ['Issued', 'Returned', 'Not Returned', 'Damaged'];
    if (returnStatus !== undefined && !validStatuses.includes(returnStatus)) {
      return res.status(400).json({ error: 'Invalid return status.' });
    }

    const prevQty = staffAsset.quantity;
    const item = staffAsset.inventoryItemId;

    if (item && (stockType !== undefined || stockName !== undefined || specification !== undefined)) {
      const nextType = stockType !== undefined ? String(stockType).trim() : item.stockType;
      const nextName = stockName !== undefined ? String(stockName).trim() : item.stockName;
      const nextSpec = specification !== undefined ? String(specification).trim() : item.specification;

      const siblingAllocs = await InventoryAllocation.countDocuments({
        inventoryItemId: item._id,
        status: { $ne: 'Archived' },
      });
      const siblingStaff = await StaffAsset.countDocuments({ inventoryItemId: item._id });

      if ((siblingAllocs > 1 || siblingStaff > 1) && (nextType !== item.stockType || nextName !== item.stockName)) {
        const cloned = await InventoryItem.create({
          stockType: nextType,
          stockName: nextName,
          originalStockName: nextName,
          specification: nextSpec,
          quantity: staffAsset.quantity,
          condition: currentCondition || staffAsset.currentCondition || 'Good',
          remarks: remarks !== undefined ? String(remarks).trim() : staffAsset.remarks,
        });
        staffAsset.inventoryItemId = cloned._id;
        if (staffAsset.allocationId) {
          await InventoryAllocation.findByIdAndUpdate(staffAsset.allocationId, {
            inventoryItemId: cloned._id,
          });
        }
      } else {
        item.stockType = nextType;
        item.stockName = nextName;
        item.specification = nextSpec;
        await item.save();
      }
    }

    if (employeeName !== undefined) staffAsset.employeeName = String(employeeName).trim();
    if (quantity !== undefined) staffAsset.quantity = Number(quantity);
    if (specification !== undefined) staffAsset.specification = String(specification).trim();
    if (issuedDate !== undefined) staffAsset.issuedDate = String(issuedDate).trim();
    if (returnDate !== undefined) {
      if (!returnDate) {
        staffAsset.returnDate = null;
      } else {
        const parsed = new Date(returnDate);
        staffAsset.returnDate = !Number.isNaN(parsed.getTime()) ? parsed : null;
      }
    }
    if (conditionAtIssue !== undefined) staffAsset.conditionAtIssue = String(conditionAtIssue).trim();
    if (currentCondition !== undefined) staffAsset.currentCondition = String(currentCondition).trim();
    if (returnStatus !== undefined) staffAsset.returnStatus = returnStatus;
    if (remarks !== undefined) staffAsset.remarks = String(remarks).trim();

    await staffAsset.save();

    if (staffAsset.allocationId) {
      const alloc = await InventoryAllocation.findById(staffAsset.allocationId);
      if (alloc) {
        const condText = staffAsset.currentCondition || 'Good';
        alloc.sourceRowLocation = staffAsset.employeeName;
        alloc.condition = condText;
        alloc.remarks = staffAsset.remarks;
        if (staffAsset.returnStatus === 'Returned' || staffAsset.quantity === 0) {
          alloc.status = 'Archived';
          alloc.quantity = 0;
        } else {
          alloc.status =
            staffAsset.returnStatus === 'Damaged' || /damage/i.test(condText)
              ? 'Damaged'
              : 'Issued';
          alloc.quantity = staffAsset.quantity;
        }
        await alloc.save();
      }
    }

    await recalculateItemTotalQuantity(
      staffAsset.inventoryItemId?._id || staffAsset.inventoryItemId
    );

    const staffLoc = await Location.findOne({ locationType: 'Staff Usage' });
    await StockTransaction.create({
      inventoryItemId: staffAsset.inventoryItemId?._id || staffAsset.inventoryItemId,
      allocationId: staffAsset.allocationId,
      transactionType: 'CORRECTION',
      sourceLocation: staffLoc?._id || null,
      destinationLocation: staffLoc?._id || null,
      previousQuantity: prevQty,
      changeQuantity: staffAsset.quantity - prevQty,
      newQuantity: staffAsset.quantity,
      reason: String(reason).trim(),
      performedBy: req.admin.email,
      performedById: req.admin._id,
      metadata: {
        employeeName: staffAsset.employeeName,
        issuedDate: staffAsset.issuedDate,
        returnDate: staffAsset.returnDate,
        returnStatus: staffAsset.returnStatus,
      },
    });

    const populated = await StaffAsset.findById(staffAsset._id)
      .populate('inventoryItemId', 'stockType stockName specification condition')
      .lean();
    res.json({ message: 'Staff inventory record updated.', staffAsset: populated });
  } catch (err) {
    next(err);
  }
};

exports.deleteStaffAsset = async (req, res, next) => {
  try {
    const { id } = req.params;
    const staffAsset = await StaffAsset.findById(id);
    if (!staffAsset) {
      return res.status(404).json({ error: 'Staff asset record not found.' });
    }

    const prevQty = staffAsset.quantity;
    if (staffAsset.allocationId) {
      const alloc = await InventoryAllocation.findById(staffAsset.allocationId);
      if (alloc) {
        alloc.status = 'Archived';
        alloc.quantity = 0;
        await alloc.save();
      }
    }

    const itemId = staffAsset.inventoryItemId;
    await StaffAsset.deleteOne({ _id: staffAsset._id });
    if (itemId) await recalculateItemTotalQuantity(itemId);

    const staffLoc = await Location.findOne({ locationType: 'Staff Usage' });
    await StockTransaction.create({
      inventoryItemId: itemId,
      allocationId: staffAsset.allocationId,
      transactionType: 'CORRECTION',
      sourceLocation: staffLoc?._id || null,
      previousQuantity: prevQty,
      changeQuantity: -prevQty,
      newQuantity: 0,
      reason: 'Removed staff inventory assignment by administrator',
      performedBy: req.admin.email,
      performedById: req.admin._id,
      metadata: { employeeName: staffAsset.employeeName },
    });

    res.json({ message: 'Staff inventory assignment removed.' });
  } catch (err) {
    next(err);
  }
};

exports.getTransactions = async (req, res, next) => {
  try {
    const { transactionType, search, limit = 100 } = req.query;
    const filter = {};
    if (transactionType) filter.transactionType = transactionType;

    const transactions = await StockTransaction.find(filter)
      .populate('inventoryItemId', 'stockName stockType')
      .populate('sourceLocation', 'blockName floorName roomName')
      .populate('destinationLocation', 'blockName floorName roomName')
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 100, 500))
      .lean();

    const q = (search || '').trim().toLowerCase();
    const filtered = transactions.filter((t) => {
      if (!q) return true;
      const hay = [
        t.transactionType,
        t.reason,
        t.performedBy,
        t.inventoryItemId?.stockName,
        t.inventoryItemId?.stockType,
        t.sourceLocation?.roomName,
        t.destinationLocation?.roomName,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    res.json({ count: filtered.length, transactions: filtered });
  } catch (err) {
    next(err);
  }
};

exports.getLocations = async (req, res, next) => {
  try {
    const locations = await Location.find({}).sort({ sortOrder: 1 }).lean();
    res.json({ locations });
  } catch (err) {
    next(err);
  }
};

exports.createLocation = async (req, res, next) => {
  try {
    const { blockName, floorName, inventorySection, roomName, locationType } = req.body || {};
    if (!blockName || !floorName || !inventorySection || !roomName || !locationType) {
      return res.status(400).json({ error: 'All location hierarchy fields are required.' });
    }
    const maxSort = await Location.findOne({}).sort({ sortOrder: -1 }).lean();
    const loc = await Location.create({
      blockName: String(blockName).trim(),
      floorName: String(floorName).trim(),
      inventorySection: String(inventorySection).trim(),
      roomName: String(roomName).trim(),
      originalLocationName: String(roomName).trim(),
      locationType,
      sortOrder: (maxSort?.sortOrder || 18) + 1,
    });
    res.status(201).json({ location: loc });
  } catch (err) {
    next(err);
  }
};

exports.updateLocation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { roomName, isActive } = req.body || {};
    const loc = await Location.findById(id);
    if (!loc) return res.status(404).json({ error: 'Location not found.' });
    if (roomName !== undefined) loc.roomName = String(roomName).trim();
    if (isActive !== undefined) loc.isActive = Boolean(isActive);
    await loc.save();
    res.json({ location: loc });
  } catch (err) {
    next(err);
  }
};

exports.getAdminReports = async (req, res, next) => {
  try {
    const [metrics, latestImport, staffAssets, reviewItems] = await Promise.all([
      getDashboardMetrics(),
      ImportReport.findOne({}).sort({ importedAt: -1 }).lean(),
      StaffAsset.find({}).populate('inventoryItemId', 'stockType stockName').lean(),
      InventoryItem.find({ isArchived: { $ne: true }, needsReview: true }).lean(),
    ]);

    res.json({
      liveMetrics: metrics,
      importReconciliation: latestImport,
      staffAssetsCount: staffAssets.length,
      reviewItems,
    });
  } catch (err) {
    next(err);
  }
};

exports.exportAdminReportExcel = async (req, res, next) => {
  try {
    const { blockName, floorName, stockType, condition } = req.query;
    const allocations = await InventoryAllocation.find({
      status: { $ne: 'Archived' },
      quantity: { $gt: 0 },
    })
      .populate('inventoryItemId')
      .populate('locationId')
      .sort({ 'locationId.sortOrder': 1 })
      .lean();

    const filtered = allocations.filter((a) => {
      if (!a.inventoryItemId || !a.locationId) return false;
      if (blockName && a.locationId.blockName !== blockName) return false;
      if (floorName && a.locationId.floorName !== floorName) return false;
      if (stockType && a.inventoryItemId.stockType !== stockType) return false;
      if (condition === 'Damaged' && !isDamagedRecord(a)) return false;
      if (condition === 'Available' && !isAvailableRecord(a)) return false;
      return true;
    });

    const inventoryRows = filtered.map((a, idx) => ({
      'SL No': idx + 1,
      Block: a.locationId.blockName,
      Floor: a.locationId.floorName,
      Section: a.locationId.inventorySection,
      'Room / Location': a.locationId.roomName,
      'Stock Type': a.inventoryItemId.stockType,
      'Stock Name': a.inventoryItemId.stockName || '(Missing in source)',
      Quantity: a.quantity,
      Status: a.status,
      Condition: a.condition || a.inventoryItemId.condition || '',
      Specification: a.inventoryItemId.specification || '',
      Remarks: a.remarks || a.inventoryItemId.remarks || '',
    }));

    const staffAssets = await StaffAsset.find({})
      .populate('inventoryItemId', 'stockType stockName')
      .lean();

    const staffRows = staffAssets.map((s, idx) => ({
      'SL No': idx + 1,
      'Employee Name': s.employeeName,
      'Stock Type': s.inventoryItemId?.stockType || '',
      'Item Name': s.inventoryItemId?.stockName || '',
      Quantity: s.quantity,
      Specification: s.specification || '',
      'Condition at Issue': s.conditionAtIssue || '',
      'Current Condition': s.currentCondition || '',
      'Issued Date': s.issuedDate || '',
      'Return Status': s.returnStatus,
      Remarks: s.remarks || '',
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(inventoryRows), 'Inventory Report');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(staffRows), 'Staff Assets (Admin)');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Torii_Inventory_Admin_Report_${new Date().toISOString().slice(0, 10)}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

exports.uploadImage = async (req, res, next) => {
  try {
    const { fileName = 'image.png', dataUrl } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Image dataUrl is required.' });
    }

    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i.exec(dataUrl);
    if (!match) {
      return res.status(400).json({
        error: 'Only PNG, JPG, JPEG, WEBP, or GIF images are supported.',
      });
    }

    const mime = match[1].toLowerCase();
    const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image must be 5 MB or smaller.' });
    }

    // On serverless hosts (e.g., Vercel), store validated data URL directly in MongoDB so images persist
    if (process.env.VERCEL) {
      return res.status(201).json({ imageUrl: dataUrl });
    }

    const uploadsDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const safeBase = String(fileName)
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40) || 'asset';
    const finalName = `${Date.now()}-${safeBase}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, finalName), buffer);

    res.status(201).json({ imageUrl: `/uploads/${finalName}` });
  } catch (err) {
    next(err);
  }
};

exports.getAssetImages = async (req, res, next) => {
  try {
    const [images, items, staffAssets] = await Promise.all([
      AssetImage.find({}).lean(),
      InventoryItem.find({ isArchived: { $ne: true } }).lean(),
      StaffAsset.find({ returnStatus: { $ne: 'Returned' } })
        .populate('inventoryItemId')
        .lean(),
    ]);

    const categorySet = new Set(DOMAIN_GROUP_ORDER);
    const itemMap = new Map();
    const addCandidate = (it) => {
      if (!it) return;
      const cat = it.domainGroup || getDomainGroup(it.stockType);
      if (cat) categorySet.add(cat);
      const dName = normalizeStockName(it.stockName, it.stockType);
      if (dName && !itemMap.has(dName)) {
        itemMap.set(dName, { label: dName, category: cat });
      }
    };

    for (const it of items) addCandidate(it);
    for (const sa of staffAssets) addCandidate(sa.inventoryItemId);

    res.json({
      images,
      categories: Array.from(categorySet),
      subItems: Array.from(itemMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
    });
  } catch (err) {
    next(err);
  }
};

exports.saveAssetImage = async (req, res, next) => {
  try {
    const { kind, label, imageUrl } = req.body || {};
    if (!['category', 'item'].includes(kind)) {
      return res.status(400).json({ error: 'kind must be "category" or "item".' });
    }
    if (!label || !String(label).trim()) {
      return res.status(400).json({ error: 'label is required.' });
    }

    const cleanLabel = String(label).trim();
    const key = cleanLabel.toLowerCase();
    const cleanUrl = String(imageUrl || '').trim();

    if (!cleanUrl) {
      await AssetImage.deleteOne({ kind, key });
      if (kind === 'item') {
        const allItems = await InventoryItem.find({}).lean();
        const matchingIds = allItems
          .filter((it) => normalizeStockName(it.stockName, it.stockType).toLowerCase() === key)
          .map((it) => it._id);
        if (matchingIds.length > 0) {
          await InventoryItem.updateMany({ _id: { $in: matchingIds } }, { $set: { imageUrl: '' } });
        }
      }
      return res.json({ message: `Removed image for ${cleanLabel}.` });
    }

    const doc = await AssetImage.findOneAndUpdate(
      { kind, key },
      { kind, key, label: cleanLabel, imageUrl: cleanUrl },
      { upsert: true, new: true }
    );

    if (kind === 'item') {
      const allItems = await InventoryItem.find({}).lean();
      const matchingIds = allItems
        .filter((it) => normalizeStockName(it.stockName, it.stockType).toLowerCase() === key)
        .map((it) => it._id);
      if (matchingIds.length > 0) {
        await InventoryItem.updateMany(
          { _id: { $in: matchingIds } },
          { $set: { imageUrl: cleanUrl } }
        );
      }
    }

    res.json({ message: `Saved image for ${cleanLabel}.`, image: doc });
  } catch (err) {
    next(err);
  }
};

const EXCEL_SCOPES = {
  'torii-1f': {
    key: 'torii-1f',
    title: 'Torii Block – 1st Floor',
    blockName: 'Torii Block',
    floorName: '1st Floor',
    fileName: 'Torii_Block_1st_Floor_Inventory.xlsx',
  },
  'torii-2f': {
    key: 'torii-2f',
    title: 'Torii Block – 2nd Floor',
    blockName: 'Torii Block',
    floorName: '2nd Floor',
    fileName: 'Torii_Block_2nd_Floor_Inventory.xlsx',
  },
  'torii-all': {
    key: 'torii-all',
    title: 'Entire Torii Block (1st & 2nd Floor)',
    blockName: 'Torii Block',
    floorName: null,
    fileName: 'Entire_Torii_Block_Inventory.xlsx',
  },
  'exam-2f': {
    key: 'exam-2f',
    title: 'Examination Block – 2nd Floor',
    blockName: 'Examination Block',
    floorName: '2nd Floor',
    fileName: 'Examination_Block_2nd_Floor_Inventory.xlsx',
  },
  'exam-3f': {
    key: 'exam-3f',
    title: 'Examination Block – 3rd Floor',
    blockName: 'Examination Block',
    floorName: '3rd Floor',
    fileName: 'Examination_Block_3rd_Floor_Inventory.xlsx',
  },
  'exam-all': {
    key: 'exam-all',
    title: 'Entire Examination Block (2nd & 3rd Floor)',
    blockName: 'Examination Block',
    floorName: null,
    fileName: 'Entire_Examination_Block_Inventory.xlsx',
  },
  full: {
    key: 'full',
    title: 'Full Inventory (Torii Block + Examination Block)',
    blockNames: ['Torii Block', 'Examination Block'],
    floorName: null,
    fileName: 'Full_Torii_And_Examination_Block_Inventory.xlsx',
  },
};

function matchesExcelScope(loc, scopeDef) {
  if (!loc || !scopeDef) return false;
  if (scopeDef.blockNames) {
    return scopeDef.blockNames.includes(loc.blockName);
  }
  if (loc.blockName !== scopeDef.blockName) return false;
  if (scopeDef.floorName && loc.floorName !== scopeDef.floorName) return false;
  return true;
}

function buildScopeConsolidation(allocations) {
  const stockTypeMap = new Map();
  const categoryMap = new Map();
  const sectionMap = new Map();

  let grandTotal = 0;
  let damagedTotal = 0;

  for (const a of allocations) {
    const qty = Number(a.quantity) || 0;
    if (qty <= 0) continue;

    const item = a.inventoryItemId;
    const loc = a.locationId;
    const stockType = normalizeStockType(item.stockType);
    const rawCat = item.category || '';
    const categoryName =
      normalizeCategoryLabel(rawCat) ||
      normalizeStockName(item.stockName, item.stockType) ||
      stockType;
    const itemName = normalizeStockName(item.stockName, item.stockType);
    const damaged = isDamagedRecord(a) ? qty : 0;
    const good = qty - damaged;

    grandTotal += qty;
    damagedTotal += damaged;

    // Stock Type rollup (e.g., Chairs overall)
    if (!stockTypeMap.has(stockType)) {
      stockTypeMap.set(stockType, { stockType, totalQuantity: 0, goodQuantity: 0, damagedQuantity: 0 });
    }
    const stEntry = stockTypeMap.get(stockType);
    stEntry.totalQuantity += qty;
    stEntry.goodQuantity += good;
    stEntry.damagedQuantity += damaged;

    // Category rollup (e.g., Chairs -> Visitor Chair / Staff Chair / Plastic Chair / Student Chair)
    const catKey = `${stockType}||${categoryName}`;
    if (!categoryMap.has(catKey)) {
      categoryMap.set(catKey, {
        stockType,
        category: categoryName,
        totalQuantity: 0,
        goodQuantity: 0,
        damagedQuantity: 0,
        items: new Set(),
      });
    }
    const cEntry = categoryMap.get(catKey);
    cEntry.totalQuantity += qty;
    cEntry.goodQuantity += good;
    cEntry.damagedQuantity += damaged;
    cEntry.items.add(itemName);

    // Section rollup
    const secKey = `${loc.blockName}||${loc.floorName}||${loc.inventorySection}`;
    if (!sectionMap.has(secKey)) {
      sectionMap.set(secKey, {
        blockName: loc.blockName,
        floorName: loc.floorName,
        sectionName: loc.inventorySection,
        totalQuantity: 0,
        goodQuantity: 0,
        damagedQuantity: 0,
      });
    }
    const secEntry = sectionMap.get(secKey);
    secEntry.totalQuantity += qty;
    secEntry.goodQuantity += good;
    secEntry.damagedQuantity += damaged;
  }

  const stockTypeTotals = Array.from(stockTypeMap.values()).sort(
    (a, b) => b.totalQuantity - a.totalQuantity || a.stockType.localeCompare(b.stockType)
  );
  const categoryTotals = Array.from(categoryMap.values())
    .map((c) => ({ ...c, itemsList: Array.from(c.items).sort().join(', ') }))
    .sort((a, b) => a.stockType.localeCompare(b.stockType) || b.totalQuantity - a.totalQuantity);
  const sectionTotals = Array.from(sectionMap.values());

  return { grandTotal, damagedTotal, stockTypeTotals, categoryTotals, sectionTotals };
}

exports.getExcelScopesSummary = async (req, res, next) => {
  try {
    const allocations = await InventoryAllocation.find({
      status: { $ne: 'Archived' },
      quantity: { $gt: 0 },
    })
      .populate('inventoryItemId')
      .populate('locationId')
      .lean();

    const validAllocs = allocations.filter((a) => a.inventoryItemId && a.locationId);
    const scopes = {};

    for (const [key, def] of Object.entries(EXCEL_SCOPES)) {
      const scopedAllocs = validAllocs.filter((a) => matchesExcelScope(a.locationId, def));
      const summary = buildScopeConsolidation(scopedAllocs);
      scopes[key] = {
        key: def.key,
        title: def.title,
        fileName: def.fileName,
        recordCount: scopedAllocs.length,
        ...summary,
      };
    }

    res.json({ scopes });
  } catch (err) {
    next(err);
  }
};

exports.exportScopedExcel = async (req, res, next) => {
  try {
    const scopeKey = String(req.query.scope || 'full').trim();
    const scopeDef = EXCEL_SCOPES[scopeKey];
    if (!scopeDef) {
      return res.status(400).json({ error: `Unsupported Excel scope "${scopeKey}".` });
    }

    const allocations = await InventoryAllocation.find({
      status: { $ne: 'Archived' },
      quantity: { $gt: 0 },
    })
      .populate('inventoryItemId')
      .populate('locationId')
      .lean();

    const scopedAllocs = allocations
      .filter((a) => a.inventoryItemId && a.locationId && matchesExcelScope(a.locationId, scopeDef))
      .sort(
        (a, b) =>
          (a.locationId.sortOrder || 0) - (b.locationId.sortOrder || 0) ||
          (a.sourceSlNo || 0) - (b.sourceSlNo || 0)
      );

    const { grandTotal, damagedTotal, stockTypeTotals, categoryTotals, sectionTotals } =
      buildScopeConsolidation(scopedAllocs);

    // Sheet 1: Category Overall Totals (e.g., Visitor Chair overall, Staff Chair overall, Plastic Chair overall)
    const categorySheetRows = categoryTotals.map((c, idx) => ({
      'SL No': idx + 1,
      'Stock Type': c.stockType,
      'Category (Overall Group)': c.category,
      'Sub-Items Included': c.itemsList,
      'Overall Quantity': c.totalQuantity,
      'Good / Active Qty': c.goodQuantity,
      'Damaged Qty': c.damagedQuantity,
    }));
    categorySheetRows.push({
      'SL No': '',
      'Stock Type': 'GRAND TOTAL',
      'Category (Overall Group)': scopeDef.title,
      'Sub-Items Included': '',
      'Overall Quantity': grandTotal,
      'Good / Active Qty': grandTotal - damagedTotal,
      'Damaged Qty': damagedTotal,
    });

    // Sheet 2: Stock Type Overall Totals (e.g., Chairs overall, Table overall)
    const typeSheetRows = stockTypeTotals.map((t, idx) => ({
      'SL No': idx + 1,
      'Stock Type': t.stockType,
      'Overall Quantity': t.totalQuantity,
      'Good / Active Qty': t.goodQuantity,
      'Damaged Qty': t.damagedQuantity,
    }));
    typeSheetRows.push({
      'SL No': '',
      'Stock Type': 'GRAND TOTAL',
      'Overall Quantity': grandTotal,
      'Good / Active Qty': grandTotal - damagedTotal,
      'Damaged Qty': damagedTotal,
    });

    // Sheet 3: Section & Floor Totals
    const sectionSheetRows = sectionTotals.map((s, idx) => ({
      'SL No': idx + 1,
      Block: s.blockName,
      Floor: s.floorName,
      Section: s.sectionName,
      'Total Quantity': s.totalQuantity,
      'Good / Active Qty': s.goodQuantity,
      'Damaged Qty': s.damagedQuantity,
    }));
    sectionSheetRows.push({
      'SL No': '',
      Block: 'GRAND TOTAL',
      Floor: '',
      Section: scopeDef.title,
      'Total Quantity': grandTotal,
      'Good / Active Qty': grandTotal - damagedTotal,
      'Damaged Qty': damagedTotal,
    });

    // Sheet 4: Room / Location-Wise Details
    const detailRows = scopedAllocs.map((a, idx) => {
      const item = a.inventoryItemId;
      const loc = a.locationId;
      return {
        'SL No': idx + 1,
        Block: loc.blockName,
        Floor: loc.floorName,
        Section: loc.inventorySection,
        'Room / Cabin / Location': loc.roomName,
        'Stock Type': normalizeStockType(item.stockType),
        Category: normalizeCategoryLabel(item.category || '') || '-',
        'Item Name': normalizeStockName(item.stockName, item.stockType),
        Quantity: a.quantity,
        Condition: a.condition || item.condition || 'Good',
        Specification: item.specification || '',
        Remarks: a.remarks || item.remarks || '',
      };
    });

    const wb = XLSX.utils.book_new();
    const wsCat = XLSX.utils.json_to_sheet(categorySheetRows);
    wsCat['!cols'] = [{ wch: 7 }, { wch: 22 }, { wch: 28 }, { wch: 38 }, { wch: 16 }, { wch: 16 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsCat, 'Category Overall');

    const wsType = XLSX.utils.json_to_sheet(typeSheetRows);
    wsType['!cols'] = [{ wch: 7 }, { wch: 24 }, { wch: 18 }, { wch: 18 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsType, 'Stock Type Overall');

    const wsSec = XLSX.utils.json_to_sheet(sectionSheetRows);
    wsSec['!cols'] = [{ wch: 7 }, { wch: 20 }, { wch: 14 }, { wch: 28 }, { wch: 16 }, { wch: 16 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsSec, 'Floor & Section Summary');

    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 7 }, { wch: 18 }, { wch: 12 }, { wch: 22 }, { wch: 30 },
      { wch: 20 }, { wch: 24 }, { wch: 28 }, { wch: 10 }, { wch: 12 }, { wch: 32 }, { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Location-Wise Details');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${scopeDef.fileName}"`
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};
