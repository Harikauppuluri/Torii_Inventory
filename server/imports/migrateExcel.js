const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { connectDB, disconnectDB } = require('../config/db');
const { buildSourceWorkbook, OUTPUT_XLSX } = require('./buildSourceWorkbook');
const InventoryItem = require('../models/InventoryItem');
const Location = require('../models/Location');
const InventoryAllocation = require('../models/InventoryAllocation');
const StaffAsset = require('../models/StaffAsset');
const StockTransaction = require('../models/StockTransaction');
const AdminUser = require('../models/AdminUser');
const ImportReport = require('../models/ImportReport');

const SECTION_KEYS = [
  '1ST FLOOR TORII BLOCK',
  '1ST FLOOR TORII BLOCK - OUTDOOR INVENTORY',
  '1ST FLOOR TORII BLOCK - SEMINAR HALL',
  '2ND FLOOR BLOCK - STAFF CABIN',
  '2ND FLOOR BLOCK - OUTDOOR INVENTORY',
  '2ND FLOOR BLOCK - HALL 206',
  '2ND FLOOR EXAMINATION BLOCK',
  '3RD FLOOR EXAMINATION BLOCK',
  'STAFF USAGE',
  'AVAILABLE STOCK',
];

const ITEM_SHEET_SECTION_COL_MAP = [
  { col: 6, section: '1ST FLOOR TORII BLOCK', summaryName: '1st Floor Torii Block' },
  { col: 7, section: '1ST FLOOR TORII BLOCK - OUTDOOR INVENTORY', summaryName: '1st Floor Torii Block - Outdoor Inventory' },
  { col: 8, section: '1ST FLOOR TORII BLOCK - SEMINAR HALL', summaryName: '1st Floor Torii Block - Seminar Hall' },
  { col: 9, section: '2ND FLOOR BLOCK - STAFF CABIN', summaryName: '2nd Floor Block - Staff Cabin' },
  { col: 10, section: '2ND FLOOR BLOCK - OUTDOOR INVENTORY', summaryName: '2nd Floor Block - Outdoor Inventory' },
  { col: 11, section: '2ND FLOOR BLOCK - HALL 206', summaryName: '2nd Floor Block - Hall 206' },
  { col: 12, section: '2ND FLOOR EXAMINATION BLOCK', summaryName: '2nd Floor Examination Block' },
  { col: 13, section: '3RD FLOOR EXAMINATION BLOCK', summaryName: '3rd Floor Examination Block' },
  { col: 14, section: 'STAFF USAGE', summaryName: 'Staff Usage' },
  { col: 15, section: 'AVAILABLE STOCK', summaryName: 'Available Stock' },
];

// Canonical hierarchy definitions matching Section 4 exactly
const CANONICAL_LOCATIONS = [
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 1', originalLocationName: 'Cabin 1', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 1 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 2', originalLocationName: 'Cabin 2', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 2 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 3', originalLocationName: 'Cabin 3', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 3 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 4', originalLocationName: 'Cabin 4', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 4 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 5', originalLocationName: 'Cabin 5', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 5 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 6', originalLocationName: 'Cabin 6', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 6 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Cabin 7', originalLocationName: 'Cabin 7', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 7 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Indoor', roomName: 'Common Inventory – Near 7th Cabin Passage', originalLocationName: 'Common Inventory – Near 7th Cabin Passage', sourceSectionName: '1ST FLOOR TORII BLOCK', locationType: 'Indoor', sortOrder: 8 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Outdoor', roomName: 'Outdoor Inventory', originalLocationName: 'Outdoor inventory', sourceSectionName: '1ST FLOOR TORII BLOCK - OUTDOOR INVENTORY', locationType: 'Outdoor', sortOrder: 9 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Seminar Hall', roomName: 'Seminar Hall', originalLocationName: 'Seminar Hall', sourceSectionName: '1ST FLOOR TORII BLOCK - SEMINAR HALL', locationType: 'Seminar Hall', sortOrder: 10 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Indoor', roomName: 'Staff Cabin 1', originalLocationName: 'Cabin 1', sourceSectionName: '2ND FLOOR BLOCK - STAFF CABIN', locationType: 'Indoor', sortOrder: 11 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Indoor', roomName: 'Staff Cabin 2', originalLocationName: 'Cabin 2', sourceSectionName: '2ND FLOOR BLOCK - STAFF CABIN', locationType: 'Indoor', sortOrder: 12 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Indoor', roomName: 'Hall 206', originalLocationName: 'Class Room Hall', sourceSectionName: '2ND FLOOR BLOCK - HALL 206', locationType: 'Indoor', sortOrder: 13 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Outdoor', roomName: 'Outdoor Inventory', originalLocationName: 'Outdoor inventory', sourceSectionName: '2ND FLOOR BLOCK - OUTDOOR INVENTORY', locationType: 'Outdoor', sortOrder: 14 },
  { blockName: 'Examination Block', floorName: '2nd Floor', inventorySection: 'Indoor', roomName: 'Examination Block', originalLocationName: '2nd Floor Examination Block', sourceSectionName: '2ND FLOOR EXAMINATION BLOCK', locationType: 'Indoor', sortOrder: 15 },
  { blockName: 'Examination Block', floorName: '3rd Floor', inventorySection: 'Indoor', roomName: 'Examination Block', originalLocationName: '3rd Floor Examination Block', sourceSectionName: '3RD FLOOR EXAMINATION BLOCK', locationType: 'Indoor', sortOrder: 16 },
  { blockName: 'Staff Usage', floorName: 'Dedicated', inventorySection: 'Staff Usage', roomName: 'Staff Usage', originalLocationName: 'STAFF USAGE', sourceSectionName: 'STAFF USAGE', locationType: 'Staff Usage', sortOrder: 17 },
  { blockName: 'Available Stock', floorName: 'Dedicated', inventorySection: 'Available Stock', roomName: 'Available Stock', originalLocationName: 'Available Stock', sourceSectionName: 'AVAILABLE STOCK', locationType: 'Available Stock', sortOrder: 18 },
];

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const num = (v) => {
  if (v === undefined || v === null || v === '') return 0;
  const parsed = Number(v);
  return Number.isNaN(parsed) ? 0 : parsed;
};

function parseSummarySheet(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const keyFigures = {};
  const floorSummary = [];
  const typeSummary = [];

  let mode = '';
  for (const r of rows) {
    const label = str(r[1]);
    if (label === 'KEY FIGURES') {
      mode = 'key';
      continue;
    }
    if (label === 'STOCK BY FLOOR / DEPARTMENT') {
      mode = 'floor';
      continue;
    }
    if (label === 'STOCK BY TYPE') {
      mode = 'type';
      continue;
    }
    if (!label) continue;

    if (mode === 'key') {
      keyFigures[label] = num(r[2]);
    } else if (mode === 'floor') {
      if (label === 'Floor / Department') continue;
      if (label === 'TOTAL') {
        mode = '';
        continue;
      }
      floorSummary.push({
        name: label,
        total: num(r[2]),
        issued: num(r[3]),
        available: num(r[4]),
      });
    } else if (mode === 'type') {
      if (label === 'Stock Type') continue;
      if (label === 'TOTAL') {
        mode = '';
        continue;
      }
      typeSummary.push({
        stockType: label,
        total: num(r[2]),
        issued: num(r[3]),
        available: num(r[4]),
      });
    }
  }

  return { keyFigures, floorSummary, typeSummary };
}

function parseItemWiseSheet(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const items = [];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const slNo = str(r[0]);
    if (!slNo || !/^\d+$/.test(slNo)) continue;

    const sectionQuotas = {};
    for (const m of ITEM_SHEET_SECTION_COL_MAP) {
      sectionQuotas[m.section] = num(r[m.col]);
    }

    items.push({
      slNo: Number(slNo),
      stockType: str(r[1]),
      stockName: str(r[2]),
      totalQuantity: num(r[3]),
      issuedQuantity: num(r[4]),
      availableQuantity: num(r[5]),
      sectionQuotas,
      remarks: str(r[16]),
      specification: str(r[17]),
      condition: str(r[18]),
    });
  }
  return items;
}

function parseFloorWiseSheet(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const sections = [];
  let current = null;

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const col0 = str(r[0]);
    const col1 = str(r[1]);
    const col2 = str(r[2]);
    const col3 = str(r[3]);
    const col4 = str(r[4]);
    const col5 = r[5];
    const col6 = str(r[6]);
    const col7 = str(r[7]);

    if (SECTION_KEYS.includes(col0)) {
      current = {
        sectionName: col0,
        rows: [],
        reportedTotal: 0,
      };
      sections.push(current);
      continue;
    }

    if (!current) continue;

    if (col0 === 'Total' || col6 === 'Floor Total') {
      current.reportedTotal = num(col5);
      continue;
    }

    if (col6 === 'GRAND TOTAL') continue;

    if (/^\d+$/.test(col0)) {
      current.rows.push({
        slNo: Number(col0),
        locationOrIssuedTo: col1,
        stockType: col2,
        stockName: col3,
        specification: col4,
        quantity: num(col5),
        condition: col6,
        issuedDate: col7,
      });
    }
  }

  return sections;
}

function resolveCanonicalLocation(sectionName, locationOrIssuedTo) {
  if (sectionName === '1ST FLOOR TORII BLOCK') {
    if (locationOrIssuedTo === 'Available Stock') {
      // Source detail: 1st Floor Torii Block includes 1 HP Colour Printer whose location column is "Available Stock".
      // Map to 1st Floor Indoor (Common Inventory) without inventing a new room, and flag it as an Available unit.
      return {
        key: 'Torii Block|1st Floor|Indoor|Common Inventory – Near 7th Cabin Passage',
        isAvailableRowFlag: true,
      };
    }
    return {
      key: `Torii Block|1st Floor|Indoor|${locationOrIssuedTo}`,
      isAvailableRowFlag: false,
    };
  }
  if (sectionName === '1ST FLOOR TORII BLOCK - OUTDOOR INVENTORY') {
    return { key: 'Torii Block|1st Floor|Outdoor|Outdoor Inventory', isAvailableRowFlag: false };
  }
  if (sectionName === '1ST FLOOR TORII BLOCK - SEMINAR HALL') {
    return { key: 'Torii Block|1st Floor|Seminar Hall|Seminar Hall', isAvailableRowFlag: false };
  }
  if (sectionName === '2ND FLOOR BLOCK - STAFF CABIN') {
    const mapped = locationOrIssuedTo === 'Cabin 1' ? 'Staff Cabin 1' : 'Staff Cabin 2';
    return { key: `Torii Block|2nd Floor|Indoor|${mapped}`, isAvailableRowFlag: false };
  }
  if (sectionName === '2ND FLOOR BLOCK - OUTDOOR INVENTORY') {
    return { key: 'Torii Block|2nd Floor|Outdoor|Outdoor Inventory', isAvailableRowFlag: false };
  }
  if (sectionName === '2ND FLOOR BLOCK - HALL 206') {
    return { key: 'Torii Block|2nd Floor|Indoor|Hall 206', isAvailableRowFlag: false };
  }
  if (sectionName === '2ND FLOOR EXAMINATION BLOCK') {
    return { key: 'Examination Block|2nd Floor|Indoor|Examination Block', isAvailableRowFlag: false };
  }
  if (sectionName === '3RD FLOOR EXAMINATION BLOCK') {
    return { key: 'Examination Block|3rd Floor|Indoor|Examination Block', isAvailableRowFlag: false };
  }
  if (sectionName === 'STAFF USAGE') {
    return { key: 'Staff Usage|Dedicated|Staff Usage|Staff Usage', isAvailableRowFlag: false };
  }
  if (sectionName === 'AVAILABLE STOCK') {
    return { key: 'Available Stock|Dedicated|Available Stock|Available Stock', isAvailableRowFlag: true };
  }
  throw new Error(`Unmapped section/location: ${sectionName} / ${locationOrIssuedTo}`);
}

function findMatchingItemRecord(itemRecords, sectionName, row) {
  const candidates = itemRecords.filter(
    (item) => (item.remainingQuotas[sectionName] || 0) >= row.quantity && item.stockType === row.stockType
  );

  // Pass 1: exact stockName + specification + condition
  let match = candidates.find(
    (item) =>
      item.stockName === row.stockName &&
      item.specification === row.specification &&
      item.condition === row.condition
  );
  if (match) return match;

  // Pass 2: exact stockName + specification (handles Staff Usage where condition text is stored in Remarks/Condition)
  match = candidates.find(
    (item) => item.stockName === row.stockName && item.specification === row.specification
  );
  if (match) return match;

  // Pass 3: exact stockName (e.g. if specification formatting differs slightly)
  match = candidates.find((item) => item.stockName === row.stockName);
  if (match) return match;

  // Pass 4: missing stockName in Floor-Wise ("Stock name not provided in source", e.g., Lights -> Normal Lights)
  if (row.stockName === '') {
    match = candidates.find((item) => item.remarks.includes('Stock name not provided'));
    if (match) return match;
  }

  // Pass 5: fallback by stockType with remaining quota in this section
  if (candidates.length > 0) return candidates[0];

  throw new Error(
    `Could not match Floor-Wise row to Iteam-Wise Stock: section=${sectionName}, slNo=${row.slNo}, type=${row.stockType}, name=${row.stockName}`
  );
}

async function ensureDefaultAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@toriiblock.edu').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin@12345';
  const name = process.env.ADMIN_NAME || 'Torii Inventory Admin';

  let admin = await AdminUser.findOne({ email });
  if (!admin) {
    const passwordHash = await bcrypt.hash(password, 12);
    admin = await AdminUser.create({
      name,
      email,
      passwordHash,
      role: 'superadmin',
      isActive: true,
    });
  }

  const userEmail = (process.env.USER_EMAIL || 'user@toriiblock.edu').toLowerCase();
  const userPassword = process.env.USER_PASSWORD || 'User@12345';
  const userName = process.env.USER_NAME || 'Torii Normal User';

  let normalUser = await AdminUser.findOne({ email: userEmail });
  if (!normalUser) {
    const userHash = await bcrypt.hash(userPassword, 12);
    await AdminUser.create({
      name: userName,
      email: userEmail,
      passwordHash: userHash,
      role: 'user',
      isActive: true,
    });
  }

  return admin;
}

async function runExcelMigration({ xlsxPath = OUTPUT_XLSX, clearExisting = true } = {}) {
  if (!fs.existsSync(xlsxPath)) {
    buildSourceWorkbook(xlsxPath);
  }

  const workbook = XLSX.readFile(xlsxPath);
  const summaryData = parseSummarySheet(workbook.Sheets['Total Stock Summary']);
  const itemWiseRows = parseItemWiseSheet(workbook.Sheets['Iteam-Wise Stock']);
  const floorSections = parseFloorWiseSheet(workbook.Sheets['Floor-Wise Reports']);

  if (clearExisting) {
    await Promise.all([
      InventoryAllocation.deleteMany({}),
      StaffAsset.deleteMany({}),
      StockTransaction.deleteMany({}),
      InventoryItem.deleteMany({}),
      Location.deleteMany({}),
      ImportReport.deleteMany({}),
    ]);
  }

  const admin = await ensureDefaultAdmin();

  // 1. Create canonical Locations
  const locationMap = new Map();
  for (const locDef of CANONICAL_LOCATIONS) {
    const loc = await Location.create(locDef);
    const key = `${loc.blockName}|${loc.floorName}|${loc.inventorySection}|${loc.roomName}`;
    locationMap.set(key, loc);
  }

  // 2. Create 91 consolidated InventoryItems from Iteam-Wise Stock
  const itemRecords = [];
  for (const row of itemWiseRows) {
    const needsReview =
      !row.stockName ||
      row.remarks.toLowerCase().includes('not provided') ||
      row.remarks.toLowerCase().includes('confirm') ||
      !row.condition;

    // Preserve original spelling if blank in Floor-Wise
    const originalStockName = row.remarks.includes('Stock name not provided') ? '' : row.stockName;

    const itemDoc = await InventoryItem.create({
      assetGroupId: `ITEM-${String(row.slNo).padStart(3, '0')}`,
      stockType: row.stockType,
      stockName: row.stockName,
      originalStockName,
      specification: row.specification,
      quantity: row.totalQuantity,
      condition: row.condition,
      remarks: row.remarks,
      needsReview,
      sourceRowRef: `Iteam-Wise Stock!Row ${row.slNo}`,
    });

    itemRecords.push({
      ...row,
      doc: itemDoc,
      remainingQuotas: { ...row.sectionQuotas },
    });
  }

  // 3. Import Floor-Wise Reports into InventoryAllocations and StaffAssets
  const recordsNeedingReview = [];
  let totalImportedAllocations = 0;

  for (const section of floorSections) {
    for (const row of section.rows) {
      const matchedItem = findMatchingItemRecord(itemRecords, section.sectionName, row);
      matchedItem.remainingQuotas[section.sectionName] -= row.quantity;

      const { key: locKey, isAvailableRowFlag } = resolveCanonicalLocation(
        section.sectionName,
        row.locationOrIssuedTo
      );
      const locationDoc = locationMap.get(locKey);
      if (!locationDoc) {
        throw new Error(`Canonical location missing for key: ${locKey}`);
      }

      const isDamaged = /damage/i.test(row.condition) || /damage/i.test(matchedItem.condition);
      let status = 'Issued';
      if (isAvailableRowFlag) {
        status = 'Available';
      } else if (isDamaged) {
        status = 'Damaged';
      }

      const conditionValue = isDamaged
        ? row.condition.includes('damaged') || row.condition.includes('Damage')
          ? row.condition.length > 25
            ? 'Damaged'
            : row.condition
          : matchedItem.condition || 'Damaged'
        : row.condition || matchedItem.condition || '';

      const allocationRemarks =
        section.sectionName === '1ST FLOOR TORII BLOCK' && row.locationOrIssuedTo === 'Available Stock'
          ? 'Source location column in 1st Floor Torii Block is marked Available Stock; counted under 1st Floor Torii Block (118) and total Available (17).'
          : matchedItem.remarks || '';

      const allocationDoc = await InventoryAllocation.create({
        inventoryItemId: matchedItem.doc._id,
        locationId: locationDoc._id,
        quantity: row.quantity,
        status,
        condition: conditionValue,
        remarks: allocationRemarks,
        sourceRowLocation: row.locationOrIssuedTo,
        sourceSection: section.sectionName,
        sourceSlNo: row.slNo,
        isAvailableUnit: isAvailableRowFlag,
      });

      totalImportedAllocations += 1;

      if (!row.stockName || !row.specification || !row.condition || isDamaged || matchedItem.remarks) {
        recordsNeedingReview.push({
          section: section.sectionName,
          slNo: row.slNo,
          location: row.locationOrIssuedTo,
          stockType: row.stockType,
          stockName: row.stockName || '(Missing in source)',
          quantity: row.quantity,
          missingFields: [
            !row.stockName ? 'stockName' : null,
            !row.specification ? 'specification' : null,
            !row.condition ? 'condition' : null,
          ].filter(Boolean),
          remarks: allocationRemarks,
        });
      }

      // Create StaffAsset record for Staff Usage rows
      if (section.sectionName === 'STAFF USAGE') {
        const isNotReturned = /not returned/i.test(row.locationOrIssuedTo);
        let returnStatus = 'Issued';
        let conditionAtIssue = row.condition || 'Good';
        let currentCondition = row.condition || 'Good';
        let staffRemarks = '';

        if (isNotReturned) {
          returnStatus = 'Not Returned';
        }
        if (/damaged near the touchpad by Azar/i.test(row.condition)) {
          returnStatus = 'Damaged';
          conditionAtIssue = 'Damaged';
          currentCondition = 'Damaged';
          staffRemarks = row.condition;
        } else if (/issued to Jayanth in good condition/i.test(row.condition)) {
          returnStatus = 'Damaged';
          conditionAtIssue = 'Good';
          currentCondition = 'Damaged';
          staffRemarks = row.condition;
        }

        await StaffAsset.create({
          employeeName: row.locationOrIssuedTo,
          inventoryItemId: matchedItem.doc._id,
          allocationId: allocationDoc._id,
          specification: row.specification,
          quantity: row.quantity,
          issuedDate: row.issuedDate,
          conditionAtIssue,
          currentCondition,
          returnStatus,
          remarks: staffRemarks,
          sourceSlNo: row.slNo,
        });
      }

      // Record initial migration transaction for audit traceability
      await StockTransaction.create({
        inventoryItemId: matchedItem.doc._id,
        allocationId: allocationDoc._id,
        transactionType: 'STOCK_IN',
        destinationLocation: locationDoc._id,
        previousQuantity: 0,
        changeQuantity: row.quantity,
        newQuantity: row.quantity,
        reason: `Initial Excel import from ${section.sectionName} (SL #${row.slNo})`,
        performedBy: admin.email,
        performedById: admin._id,
        metadata: {
          sourceSection: section.sectionName,
          sourceLocation: row.locationOrIssuedTo,
          status,
        },
      });
    }
  }

  // 4. Validate imported DB state against all 3 worksheets
  const allAllocations = await InventoryAllocation.find({}).populate('inventoryItemId').lean();
  const totalUnitsDb = allAllocations.reduce((s, a) => s + a.quantity, 0);
  const availableUnitsDb = allAllocations
    .filter((a) => a.isAvailableUnit || a.status === 'Available')
    .reduce((s, a) => s + a.quantity, 0);
  const issuedUnitsDb = allAllocations
    .filter((a) => !a.isAvailableUnit && a.status !== 'Available')
    .reduce((s, a) => s + a.quantity, 0);
  const damagedUnitsDb = allAllocations
    .filter((a) => a.status === 'Damaged' || /damage/i.test(a.condition))
    .reduce((s, a) => s + a.quantity, 0);

  const distinctItemsDb = await InventoryItem.countDocuments({});
  const distinctTypesDb = (await InventoryItem.distinct('stockType')).length;
  const staffAssetsCountDb = await StaffAsset.aggregate([
    { $group: { _id: null, total: { $sum: '$quantity' } } },
  ]);
  const staffUnitsDb = staffAssetsCountDb[0]?.total || 0;

  // Location comparison against Total Stock Summary (10 sections)
  const locationComparison = ITEM_SHEET_SECTION_COL_MAP.map((m) => {
    const summaryRow = summaryData.floorSummary.find((f) => f.name === m.summaryName) || {
      total: 0,
      issued: 0,
      available: 0,
    };
    const dbRows = allAllocations.filter((a) => a.sourceSection === m.section);
    const dbTotal = dbRows.reduce((s, a) => s + a.quantity, 0);
    const dbAvailable = dbRows
      .filter((a) => a.isAvailableUnit || a.status === 'Available')
      .reduce((s, a) => s + a.quantity, 0);
    const dbIssued = dbTotal - dbAvailable;

    return {
      sectionName: m.summaryName,
      sourceTotal: summaryRow.total,
      dbTotal,
      sourceIssued: summaryRow.issued,
      dbIssued,
      sourceAvailable: summaryRow.available,
      dbAvailable,
      matched:
        summaryRow.total === dbTotal &&
        summaryRow.issued === dbIssued &&
        summaryRow.available === dbAvailable,
    };
  });

  // Stock Type comparison against Total Stock Summary (30 types)
  const stockTypeComparison = summaryData.typeSummary.map((t) => {
    const dbRows = allAllocations.filter((a) => a.inventoryItemId?.stockType === t.stockType);
    const dbTotal = dbRows.reduce((s, a) => s + a.quantity, 0);
    const dbAvailable = dbRows
      .filter((a) => a.isAvailableUnit || a.status === 'Available')
      .reduce((s, a) => s + a.quantity, 0);
    const dbIssued = dbTotal - dbAvailable;
    return {
      stockType: t.stockType,
      sourceTotal: t.total,
      dbTotal,
      sourceIssued: t.issued,
      dbIssued,
      sourceAvailable: t.available,
      dbAvailable,
      matched: t.total === dbTotal && t.issued === dbIssued && t.available === dbAvailable,
    };
  });

  // Check if any Iteam-Wise Stock quota remained unmatched
  const unmatchedQuotas = [];
  for (const item of itemRecords) {
    for (const [sec, rem] of Object.entries(item.remainingQuotas)) {
      if (rem !== 0) {
        unmatchedQuotas.push({ slNo: item.slNo, stockName: item.stockName, section: sec, remaining: rem });
      }
    }
  }

  const discrepancies = [
    ...locationComparison.filter((l) => !l.matched).map((l) => ({ type: 'LOCATION_MISMATCH', detail: l })),
    ...stockTypeComparison.filter((t) => !t.matched).map((t) => ({ type: 'STOCK_TYPE_MISMATCH', detail: t })),
    ...unmatchedQuotas.map((u) => ({ type: 'ITEM_SECTION_QUOTA_MISMATCH', detail: u })),
  ];

  const summaryMetrics = {
    sourceTotalUnits: summaryData.keyFigures['Total units in stock'] || 1389,
    dbTotalUnits: totalUnitsDb,
    sourceIssuedUnits: summaryData.keyFigures['Issued units (placed on floors / issued to staff)'] || 1372,
    dbIssuedUnits: issuedUnitsDb,
    sourceAvailableUnits: summaryData.keyFigures['Available units (Available Stock)'] || 17,
    dbAvailableUnits: availableUnitsDb,
    dedicatedAvailableSectionUnits:
      allAllocations
        .filter((a) => a.sourceSection === 'AVAILABLE STOCK')
        .reduce((s, a) => s + a.quantity, 0),
    floorTaggedAvailableUnits:
      allAllocations
        .filter((a) => a.sourceSection !== 'AVAILABLE STOCK' && (a.isAvailableUnit || a.status === 'Available'))
        .reduce((s, a) => s + a.quantity, 0),
    sourceDistinctItems: summaryData.keyFigures['Distinct stock items (after consolidation)'] || 91,
    dbDistinctItems: distinctItemsDb,
    sourceStockTypes: summaryData.keyFigures['Stock types'] || 30,
    dbStockTypes: distinctTypesDb,
    sourceDamagedUnits: summaryData.keyFigures['Damaged units (condition mentions damage)'] || 8,
    dbDamagedUnits: damagedUnitsDb,
    staffIssuedUnits: staffUnitsDb,
    totalAllocationsImported: totalImportedAllocations,
  };

  const validationPassed =
    discrepancies.length === 0 &&
    summaryMetrics.sourceTotalUnits === summaryMetrics.dbTotalUnits &&
    summaryMetrics.sourceIssuedUnits === summaryMetrics.dbIssuedUnits &&
    summaryMetrics.sourceAvailableUnits === summaryMetrics.dbAvailableUnits &&
    summaryMetrics.sourceDistinctItems === summaryMetrics.dbDistinctItems &&
    summaryMetrics.sourceStockTypes === summaryMetrics.dbStockTypes &&
    summaryMetrics.sourceDamagedUnits === summaryMetrics.dbDamagedUnits;

  const reconciliationNotes = [
    '1st Floor Torii Block includes 1 unit of "Printer - HP Colour Printer" whose source location column is marked "Available Stock". It is counted in 1st Floor Torii Block (118 total = 117 issued + 1 available) and in overall Available Inventory (17 = 16 in dedicated Available Stock section + 1 on 1st Floor Torii Block), without double-counting.',
    'Two source rows had missing Stock Name in Floor-Wise Reports: Hall 206 SL #3 (Table, qty 1) and 2nd Floor Examination Block SL #7 (Lights, qty 12, cross-referenced as "Normal Lights" in Iteam-Wise Stock). Both are preserved and flagged for admin review.',
    'Branding Team Intel Core i7 Desktop (2 units) is preserved as 2 individual staff usage allocations (1 unit each) matching Iteam-Wise Stock row 21 (qty 2, with source note to confirm not a duplicate).',
    'Staff Usage row 6 ("manikanta not returned", HDMI Cable) and damaged Dell laptops (Prashanth B & Jayanth) preserve all original employee assignments and damage remarks.',
  ];

  const report = await ImportReport.create({
    sourceFile: path.basename(xlsxPath),
    summaryMetrics,
    locationComparison,
    stockTypeComparison,
    itemWiseComparison: {
      totalItems: itemWiseRows.length,
      unmatchedQuotasCount: unmatchedQuotas.length,
    },
    reconciliationNotes,
    discrepancies,
    recordsNeedingReview,
    validationPassed,
  });

  return report;
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      const report = await runExcelMigration({ clearExisting: true });
      console.log('=== Excel Migration Completed ===');
      console.log('Summary Metrics:', JSON.stringify(report.summaryMetrics, null, 2));
      console.log('Validation Passed:', report.validationPassed);
      if (report.discrepancies.length > 0) {
        console.warn('Discrepancies:', JSON.stringify(report.discrepancies, null, 2));
      }
      await disconnectDB();
      process.exit(report.validationPassed ? 0 : 1);
    } catch (err) {
      console.error('Migration failed:', err);
      await disconnectDB();
      process.exit(1);
    }
  })();
}

module.exports = { runExcelMigration, CANONICAL_LOCATIONS };
