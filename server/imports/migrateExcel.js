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

const TORII_1F_RAW_DIR = path.join(__dirname, 'raw', 'torii-1f');
const TORII_2F_RAW_DIR = path.join(__dirname, 'raw', 'torii-2f');
const EXAM_BLOCK_RAW_DIR = path.join(__dirname, 'raw', 'exam-block');

const SUPERSEDED_FLOOR_WISE_SECTIONS = new Set([
  '1ST FLOOR TORII BLOCK',
  '1ST FLOOR TORII BLOCK - OUTDOOR INVENTORY',
  '1ST FLOOR TORII BLOCK - SEMINAR HALL',
  '2ND FLOOR BLOCK - STAFF CABIN',
  '2ND FLOOR BLOCK - OUTDOOR INVENTORY',
  '2ND FLOOR BLOCK - HALL 206',
  '2ND FLOOR EXAMINATION BLOCK',
  '3RD FLOOR EXAMINATION BLOCK',
]);

// Canonical hierarchy definitions
const CANONICAL_LOCATIONS = [
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 1', originalLocationName: 'Staff cabin 1', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 1 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 2', originalLocationName: 'Staff cabin 2', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 2 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 3', originalLocationName: 'Staff cabin 3', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 3 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 4', originalLocationName: 'Staff cabin 4', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 4 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 5', originalLocationName: 'Staff cabin 5', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 5 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 6', originalLocationName: 'Staff cabin 6', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 6 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 7', originalLocationName: 'Staff cabin 7', sourceSectionName: 'TORII – 1F STAFF CABINS', locationType: 'Indoor', sortOrder: 7 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Outdoor Inventory', roomName: 'Outdoor Inventory', originalLocationName: 'Outdoor inventory', sourceSectionName: 'TORII – 1F OUTDOOR INVENTORY', locationType: 'Outdoor', sortOrder: 8 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Seminar Hall', roomName: 'Seminar Hall', originalLocationName: 'Seminar Hall', sourceSectionName: 'TORII – 1F SEMINAR HALL', locationType: 'Seminar Hall', sortOrder: 9 },
  { blockName: 'Torii Block', floorName: '1st Floor', inventorySection: 'Common Passage', roomName: 'Common Inventory Passage – Near Staff Cabin 7', originalLocationName: 'Common Inventory Passage – Near Staff Cabin 7', sourceSectionName: 'TORII – 1F COMMON PASSAGE', locationType: 'Indoor', sortOrder: 10 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 1', originalLocationName: 'Staff Cabin 1', sourceSectionName: 'TORII – 2F STAFF CABINS', locationType: 'Indoor', sortOrder: 11 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Staff', roomName: 'Staff Cabin 2', originalLocationName: 'Staff Cabin 2', sourceSectionName: 'TORII – 2F STAFF CABINS', locationType: 'Indoor', sortOrder: 12 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Outdoor Inventory', roomName: 'Outdoor Inventory', originalLocationName: 'Outdoor inventory', sourceSectionName: 'TORII – 2F OUTDOOR INVENTORY', locationType: 'Outdoor', sortOrder: 13 },
  { blockName: 'Torii Block', floorName: '2nd Floor', inventorySection: 'Classroom 206', roomName: 'Classroom 206', originalLocationName: 'Class Room Hall - 206', sourceSectionName: 'TORII – 2F HALL 206', locationType: 'Indoor', sortOrder: 14 },
  { blockName: 'Examination Block', floorName: '2nd Floor', inventorySection: '2nd Floor Examination Block', roomName: '2nd Floor Examination Block', originalLocationName: '2nd Floor Examination Block', sourceSectionName: 'TORII – EXAM BLOCK 2F', locationType: 'Indoor', sortOrder: 15 },
  { blockName: 'Examination Block', floorName: '3rd Floor', inventorySection: '3rd Floor Examination Block', roomName: '3rd Floor Examination Block', originalLocationName: '3rd Floor Examination Block', sourceSectionName: 'TORII – EXAM BLOCK 3F', locationType: 'Indoor', sortOrder: 16 },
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
  let targetXlsx = xlsxPath;
  if (!fs.existsSync(targetXlsx)) {
    if (process.env.VERCEL || process.env.VERCEL_ENV) {
      targetXlsx = '/tmp/Torii_Stock_Inventory_Report.xlsx';
    }
    buildSourceWorkbook(targetXlsx);
  }

  const workbook = XLSX.readFile(targetXlsx);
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
    if (SUPERSEDED_FLOOR_WISE_SECTIONS.has(section.sectionName)) {
      continue;
    }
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

  // 3b. Import updated Torii Block (1F & 2F) and Examination Block (2F & 3F) section CSV sheets
  async function importFloorCsvSheets({ rawDir, blockName = 'Torii Block', floorName, sheets }) {
    const itemCache = new Map();
    let importedTotal = 0;

    for (const sheetInfo of sheets) {
      const targetFloorName = sheetInfo.floorName || floorName;
      const csvText = fs.readFileSync(path.join(rawDir, sheetInfo.file), 'utf8');
      const wb = XLSX.read(csvText, { type: 'string' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

      for (let i = 1; i < rows.length; i += 1) {
        const r = rows[i];
        const allocLabel = str(r[1]);
        const stockType = str(r[2]);
        const category = str(r[3]);
        const subCategory = str(r[4]);
        const qty = num(r[5]);
        const specification = str(r[6]);
        const condition = str(r[7]);

        if (!allocLabel || !stockType || qty <= 0) continue;

        const stockName = subCategory || category || stockType;
        let targetRoomName = allocLabel;
        if (/^Staff cabin (\d+)$/i.test(allocLabel)) {
          targetRoomName = allocLabel.replace(/^Staff cabin (\d+)$/i, 'Staff Cabin $1');
        } else if (/^Outdoor inventory$/i.test(allocLabel)) {
          targetRoomName = 'Outdoor Inventory';
        } else if (/^Class Room Hall - 206$/i.test(allocLabel)) {
          targetRoomName = 'Classroom 206';
        }

        const locKey = `${blockName}|${targetFloorName}|${sheetInfo.inventorySection}|${targetRoomName}`;
        const locationDoc = locationMap.get(locKey);
        if (!locationDoc) {
          throw new Error(`Missing ${blockName} ${targetFloorName} canonical location for key: ${locKey}`);
        }

        const itemCacheKey = [stockType, category, subCategory, stockName, specification, condition].join('||');
        let itemDoc = itemCache.get(itemCacheKey);
        if (!itemDoc) {
          itemDoc = await InventoryItem.create({
            stockType,
            category,
            subCategory,
            stockName,
            originalStockName: stockName,
            specification,
            quantity: 0,
            condition,
            remarks: '',
            needsReview: !category && !subCategory,
            sourceRowRef: `${blockName}/${targetFloorName}/${sheetInfo.file}!Row ${i + 1}`,
          });
          itemCache.set(itemCacheKey, itemDoc);
        }

        const isDamaged = /damage/i.test(condition);
        const status = isDamaged ? 'Damaged' : 'Issued';

        const allocationDoc = await InventoryAllocation.create({
          inventoryItemId: itemDoc._id,
          locationId: locationDoc._id,
          quantity: qty,
          status,
          condition,
          remarks: '',
          sourceRowLocation: allocLabel,
          sourceSection: sheetInfo.sectionName,
          sourceSlNo: i,
          isAvailableUnit: false,
        });

        totalImportedAllocations += 1;
        importedTotal += qty;

        await StockTransaction.create({
          inventoryItemId: itemDoc._id,
          allocationId: allocationDoc._id,
          transactionType: 'STOCK_IN',
          destinationLocation: locationDoc._id,
          previousQuantity: 0,
          changeQuantity: qty,
          newQuantity: qty,
          reason: `Initial Excel import from ${sheetInfo.sectionName} (Row ${i})`,
          performedBy: admin.email,
          performedById: admin._id,
          metadata: {
            sourceSection: sheetInfo.sectionName,
            sourceLocation: allocLabel,
            category,
            subCategory,
            status,
          },
        });
      }
    }

    return importedTotal;
  }

  const torii1FImportedTotal = await importFloorCsvSheets({
    rawDir: TORII_1F_RAW_DIR,
    floorName: '1st Floor',
    sheets: [
      { file: 'Staff Cabins.csv', sectionName: 'TORII – 1F STAFF CABINS', inventorySection: 'Staff' },
      { file: 'Outdoor Inventory.csv', sectionName: 'TORII – 1F OUTDOOR INVENTORY', inventorySection: 'Outdoor Inventory' },
      { file: 'Seminar Hall.csv', sectionName: 'TORII – 1F SEMINAR HALL', inventorySection: 'Seminar Hall' },
      { file: 'Common Passage.csv', sectionName: 'TORII – 1F COMMON PASSAGE', inventorySection: 'Common Passage' },
    ],
  });

  const torii2FImportedTotal = await importFloorCsvSheets({
    rawDir: TORII_2F_RAW_DIR,
    floorName: '2nd Floor',
    sheets: [
      { file: 'Staff Cabins.csv', sectionName: 'TORII – 2F STAFF CABINS', inventorySection: 'Staff' },
      { file: 'Outdoor Inventory.csv', sectionName: 'TORII – 2F OUTDOOR INVENTORY', inventorySection: 'Outdoor Inventory' },
      { file: 'Hall 206.csv', sectionName: 'TORII – 2F HALL 206', inventorySection: 'Classroom 206' },
    ],
  });

  const examBlockImportedTotal = await importFloorCsvSheets({
    rawDir: EXAM_BLOCK_RAW_DIR,
    blockName: 'Examination Block',
    sheets: [
      { file: 'Exam Block 2F.csv', floorName: '2nd Floor', sectionName: 'TORII – EXAM BLOCK 2F', inventorySection: '2nd Floor Examination Block' },
      { file: 'Exam Block 3F.csv', floorName: '3rd Floor', sectionName: 'TORII – EXAM BLOCK 3F', inventorySection: '3rd Floor Examination Block' },
    ],
  });

  // Recalculate consolidated InventoryItem.quantity values across all active allocations
  const allItemIds = await InventoryItem.distinct('_id');
  for (const itemId of allItemIds) {
    const allocs = await InventoryAllocation.find({
      inventoryItemId: itemId,
      status: { $ne: 'Archived' },
    }).lean();
    const sumQty = allocs.reduce((s, a) => s + (Number(a.quantity) || 0), 0);
    await InventoryItem.findByIdAndUpdate(itemId, { quantity: sumQty });
  }

  // 4. Validate imported DB state against source sheets
  const readSummaryTotal = (rawDir, fallback) => {
    const csvText = fs.readFileSync(path.join(rawDir, 'Summary.csv'), 'utf8');
    const wb = XLSX.read(csvText, { type: 'string' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    const grandRow = rows.find((r) => str(r[0]) === 'GRAND TOTAL');
    return grandRow ? num(grandRow[3]) : fallback;
  };
  const torii1FExpectedTotal = readSummaryTotal(TORII_1F_RAW_DIR, 413);
  const torii2FExpectedTotal = readSummaryTotal(TORII_2F_RAW_DIR, 354);
  const examBlockExpectedTotal = readSummaryTotal(EXAM_BLOCK_RAW_DIR, 588);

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

  const distinctItemsDb = await InventoryItem.countDocuments({ quantity: { $gt: 0 } });
  const distinctTypesDb = (await InventoryItem.distinct('stockType', { quantity: { $gt: 0 } })).length;
  const staffAssetsCountDb = await StaffAsset.aggregate([
    { $group: { _id: null, total: { $sum: '$quantity' } } },
  ]);
  const staffUnitsDb = staffAssetsCountDb[0]?.total || 0;

  const toriiFloorSectionTargets = [
    { sectionName: 'Torii 1F – Staff Cabins', sourceSection: 'TORII – 1F STAFF CABINS', expected: 61 },
    { sectionName: 'Torii 1F – Outdoor Inventory', sourceSection: 'TORII – 1F OUTDOOR INVENTORY', expected: 12 },
    { sectionName: 'Torii 1F – Seminar Hall', sourceSection: 'TORII – 1F SEMINAR HALL', expected: 284 },
    { sectionName: 'Torii 1F – Common Passage', sourceSection: 'TORII – 1F COMMON PASSAGE', expected: 56 },
    { sectionName: 'Torii 2F – Staff Cabins', sourceSection: 'TORII – 2F STAFF CABINS', expected: 57 },
    { sectionName: 'Torii 2F – Outdoor Inventory', sourceSection: 'TORII – 2F OUTDOOR INVENTORY', expected: 3 },
    { sectionName: 'Torii 2F – Hall 206', sourceSection: 'TORII – 2F HALL 206', expected: 294 },
    { sectionName: 'Examination Block – 2nd Floor', sourceSection: 'TORII – EXAM BLOCK 2F', expected: 318 },
    { sectionName: 'Examination Block – 3rd Floor', sourceSection: 'TORII – EXAM BLOCK 3F', expected: 270 },
  ];

  const remainingSectionMap = ITEM_SHEET_SECTION_COL_MAP.filter(
    (m) => !SUPERSEDED_FLOOR_WISE_SECTIONS.has(m.section)
  );

  const locationComparison = [
    ...toriiFloorSectionTargets.map((t) => {
      const dbTotal = allAllocations
        .filter((a) => a.sourceSection === t.sourceSection)
        .reduce((s, a) => s + a.quantity, 0);
      return {
        sectionName: t.sectionName,
        sourceTotal: t.expected,
        dbTotal,
        sourceIssued: t.expected,
        dbIssued: dbTotal,
        sourceAvailable: 0,
        dbAvailable: 0,
        matched: t.expected === dbTotal,
      };
    }),
    ...remainingSectionMap.map((m) => {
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
    }),
  ];

  const discrepancies = locationComparison
    .filter((l) => !l.matched)
    .map((l) => ({ type: 'LOCATION_MISMATCH', detail: l }));

  if (torii1FImportedTotal !== torii1FExpectedTotal) {
    discrepancies.push({
      type: 'TORII_1F_TOTAL_MISMATCH',
      detail: { expected: torii1FExpectedTotal, actual: torii1FImportedTotal },
    });
  }

  if (torii2FImportedTotal !== torii2FExpectedTotal) {
    discrepancies.push({
      type: 'TORII_2F_TOTAL_MISMATCH',
      detail: { expected: torii2FExpectedTotal, actual: torii2FImportedTotal },
    });
  }

  if (examBlockImportedTotal !== examBlockExpectedTotal) {
    discrepancies.push({
      type: 'EXAM_BLOCK_TOTAL_MISMATCH',
      detail: { expected: examBlockExpectedTotal, actual: examBlockImportedTotal },
    });
  }

  const summaryMetrics = {
    sourceTotalUnits: 1391,
    dbTotalUnits: totalUnitsDb,
    torii1FExpectedTotal,
    torii1FImportedTotal,
    torii2FExpectedTotal,
    torii2FImportedTotal,
    examBlockExpectedTotal,
    examBlockImportedTotal,
    sourceIssuedUnits: 1375,
    dbIssuedUnits: issuedUnitsDb,
    sourceAvailableUnits: 16,
    dbAvailableUnits: availableUnitsDb,
    dedicatedAvailableSectionUnits:
      allAllocations
        .filter((a) => a.sourceSection === 'AVAILABLE STOCK')
        .reduce((s, a) => s + a.quantity, 0),
    floorTaggedAvailableUnits: 0,
    dbDistinctItems: distinctItemsDb,
    dbStockTypes: distinctTypesDb,
    sourceDamagedUnits: 8,
    dbDamagedUnits: damagedUnitsDb,
    staffIssuedUnits: staffUnitsDb,
    totalAllocationsImported: totalImportedAllocations,
  };

  const validationPassed =
    discrepancies.length === 0 &&
    summaryMetrics.sourceTotalUnits === summaryMetrics.dbTotalUnits &&
    summaryMetrics.sourceIssuedUnits === summaryMetrics.dbIssuedUnits &&
    summaryMetrics.sourceAvailableUnits === summaryMetrics.dbAvailableUnits &&
    summaryMetrics.sourceDamagedUnits === summaryMetrics.dbDamagedUnits;

  const reconciliationNotes = [
    'Torii Block 1st Floor updated from the 4-section workbook: Staff Cabins (61), Outdoor Inventory (12), Seminar Hall (284), and Common Passage (56) = 413 total units.',
    'Torii Block 2nd Floor updated from the 3-section workbook: Staff Cabins (57), Outdoor Inventory (3), and Classroom 206 (294) = 354 total units.',
    'Examination Block updated from the 2-floor workbook: 2nd Floor (318) and 3rd Floor (270, with 2 damaged Wireless Mics) = 588 total units.',
    'Campus total across all blocks & dedicated sections is 1,391 units (767 Torii + 588 Examination + 20 Staff Usage + 16 Available Stock).',
  ];

  const report = await ImportReport.create({
    sourceFile: `${path.basename(xlsxPath)} + Torii 1F Workbook`,
    summaryMetrics,
    locationComparison,
    stockTypeComparison: [],
    itemWiseComparison: {
      torii1FExpectedTotal,
      torii1FImportedTotal,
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
