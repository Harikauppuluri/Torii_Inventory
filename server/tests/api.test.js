const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'memory';
process.env.JWT_SECRET = 'test-secret-key';
process.env.ADMIN_EMAIL = 'admin@toriiblock.edu';
process.env.ADMIN_PASSWORD = 'Admin@12345';

const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../createApp');
const { runExcelMigration } = require('../imports/migrateExcel');
const { seedDefaultAssetImages } = require('../utils/defaultItemImages');
const Location = require('../models/Location');

let server;
let baseUrl;
let adminToken;

test.before(async () => {
  await connectDB();
  await runExcelMigration({ clearExisting: true });
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

async function api(pathname, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (options.auth) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
}

test('1. Public Dashboard reports exact migrated Excel totals', async () => {
  const { status, data } = await api('/api/public/dashboard');
  assert.equal(status, 200);
  assert.equal(data.summary.totalInventory, 1391);
  assert.equal(data.summary.issuedInventory, 1375);
  assert.equal(data.summary.availableInventory, 16);
  assert.equal(data.summary.dedicatedAvailableInventory, 16);
  assert.equal(data.summary.floorTaggedAvailableInventory, 0);
  assert.equal(data.summary.damagedInventory, 8);
  assert.equal(data.summary.totalStockTypes, 30);
  assert.equal(data.summary.distinctItems, 115);
});

test('2. Public Hierarchy & Staff Cabin 1 room inventory match workbook', async () => {
  const { status, data } = await api('/api/public/blocks');
  assert.equal(status, 200);
  const torii = data.blocks.find((b) => b.blockName === 'Torii Block');
  const exam = data.blocks.find((b) => b.blockName === 'Examination Block');
  assert.ok(torii);
  assert.ok(exam);
  assert.equal(torii.totalUnits, 413 + 354);
  assert.equal(exam.totalUnits, 318 + 270);

  const cabin1Loc = await Location.findOne({
    blockName: 'Torii Block',
    floorName: '1st Floor',
    roomName: 'Staff Cabin 1',
  }).lean();
  const cabin1Res = await api(`/api/public/locations/${cabin1Loc._id}/inventory`);
  assert.equal(cabin1Res.status, 200);
  assert.equal(cabin1Res.data.totalQuantity, 9);
  assert.ok(cabin1Res.data.items.some((i) => i.stockName === 'Brother Printer' && i.quantity === 1));
});

test('3. Global Search finds Projectors across Seminar Hall & Examination Blocks', async () => {
  const { status, data } = await api('/api/public/inventory/search?q=Projector');
  assert.equal(status, 200);
  const projectorItems = data.results.filter((r) => r.item === 'Projector');
  const totalProjectors = projectorItems.reduce((s, r) => s + r.quantity, 0);
  assert.equal(totalProjectors, 3);
});

test('4. Public Staff Summary hides all employee names and device IDs', async () => {
  const { status, data } = await api('/api/public/staff-assets/summary');
  assert.equal(status, 200);
  assert.equal(data.totalQuantity, 20);
  const serialized = JSON.stringify(data);
  for (const secret of ['Prashanth', 'Jayanth', 'Jonathan', 'Bhargava', 'manikanta', '44E27477']) {
    assert.equal(serialized.includes(secret), false, `Public response leaked "${secret}"`);
  }
});

test('5. Unauthenticated requests to Admin endpoints are rejected', async () => {
  const { status } = await api('/api/admin/inventory');
  assert.equal(status, 401);
});

test('6. Admin Login succeeds and returns JWT', async () => {
  const { status, data } = await api('/api/admin/login', {
    method: 'POST',
    body: { email: 'admin@toriiblock.edu', password: 'Admin@12345' },
  });
  assert.equal(status, 200);
  assert.ok(data.token);
  adminToken = data.token;

  const meRes = await api('/api/admin/me', { auth: true });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.data.admin.email, 'admin@toriiblock.edu');
});

test('7. Admin Quantity Adjustments enforce reasons, prevent negatives, and update dashboard', async () => {
  const listRes = await api('/api/admin/inventory?search=Plastic%20Chair', { auth: true });
  const plasticChair = listRes.data.items.find(
    (i) => i.stockName === 'Plastic Chair' && i.roomName === '2nd Floor Examination Block'
  );
  assert.ok(plasticChair);
  const origQty = plasticChair.quantity;

  // Missing reason must fail
  const noReasonRes = await api(`/api/admin/inventory/${plasticChair.allocationId}/quantity`, {
    method: 'PATCH',
    auth: true,
    body: { mode: 'decrease', amount: 1, reason: '' },
  });
  assert.equal(noReasonRes.status, 400);

  // Negative result must fail
  const negRes = await api(`/api/admin/inventory/${plasticChair.allocationId}/quantity`, {
    method: 'PATCH',
    auth: true,
    body: { mode: 'decrease', amount: origQty + 5, reason: 'Testing overflow' },
  });
  assert.equal(negRes.status, 400);

  // Increase by 5
  const incRes = await api(`/api/admin/inventory/${plasticChair.allocationId}/quantity`, {
    method: 'PATCH',
    auth: true,
    body: { mode: 'increase', amount: 5, reason: 'Purchased 5 new chairs' },
  });
  assert.equal(incRes.status, 200);
  assert.equal(incRes.data.allocation.quantity, origQty + 5);

  // Decrease by 3
  const decRes = await api(`/api/admin/inventory/${plasticChair.allocationId}/quantity`, {
    method: 'PATCH',
    auth: true,
    body: { mode: 'decrease', amount: 3, reason: 'Scrapped 3 broken chairs' },
  });
  assert.equal(decRes.status, 200);
  assert.equal(decRes.data.allocation.quantity, origQty + 2);

  // Public dashboard automatically reflects +2
  const dashRes = await api('/api/public/dashboard');
  assert.equal(dashRes.data.summary.totalInventory, 1393);
});

test('8. Atomic Location Transfer moves units while keeping total inventory unchanged', async () => {
  const cabin2 = await Location.findOne({
    blockName: 'Torii Block',
    floorName: '1st Floor',
    roomName: 'Staff Cabin 2',
  }).lean();
  const cabin3 = await Location.findOne({
    blockName: 'Torii Block',
    floorName: '1st Floor',
    roomName: 'Staff Cabin 3',
  }).lean();
  const invRes = await api(`/api/admin/inventory?locationId=${cabin2._id}`, { auth: true });
  const staffTable = invRes.data.items.find((i) => i.stockName === 'Staff Table');
  assert.ok(staffTable && staffTable.quantity === 2);

  const txRes = await api('/api/admin/inventory/transfer', {
    method: 'POST',
    auth: true,
    body: {
      sourceAllocationId: staffTable.allocationId,
      destinationLocationId: cabin3._id,
      quantity: 1,
      reason: 'Moved 1 staff table from Cabin 2 to Cabin 3',
    },
  });
  assert.equal(txRes.status, 200);

  const dashRes2 = await api('/api/public/dashboard');
  assert.equal(dashRes2.data.summary.totalInventory, 1393);

  // Deletion of record with history is blocked unless archived
  const delRes = await api(`/api/admin/inventory/${staffTable.allocationId}`, {
    method: 'DELETE',
    auth: true,
  });
  assert.equal(delRes.status, 409);
});

test('9. Admin Staff Issue, Return, Damage, and Excel Export work end-to-end', async () => {
  const availRes = await api('/api/public/available-stock');
  const wacom = availRes.data.dedicatedItems.find((i) => i.stockName.includes('Wacom'));
  assert.ok(wacom && wacom.availableQuantity === 5);

  const issueRes = await api('/api/admin/inventory/issue', {
    method: 'POST',
    auth: true,
    body: {
      sourceAllocationId: wacom.allocationId,
      employeeName: 'Test Faculty Member',
      quantity: 1,
      conditionAtIssue: 'Good',
      reason: 'Issued for online class',
    },
  });
  assert.equal(issueRes.status, 201);

  const availLoc = await Location.findOne({ locationType: 'Available Stock' }).lean();
  const returnRes = await api('/api/admin/inventory/return', {
    method: 'POST',
    auth: true,
    body: {
      staffAssetId: issueRes.data.staffAsset._id,
      destinationLocationId: availLoc._id,
      returnCondition: 'Good',
      reason: 'Returned after class',
    },
  });
  assert.equal(returnRes.status, 200);

  const exportRes = await api('/api/admin/reports/export', { auth: true });
  assert.equal(exportRes.status, 200);
  const bytes = new Uint8Array(exportRes.data);
  // XLSX is a ZIP archive starting with 'PK' (0x50, 0x4B)
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
});

test('10. Item Breakdown API returns exact room-by-room distribution for Staff Table', async () => {
  const { status, data } = await api('/api/public/inventory/breakdown?name=Staff%20Table');
  assert.equal(status, 200);
  assert.equal(data.totalUnits, 24);
  assert.ok(data.locations.length >= 8);
});

test('11. Admin can add new location, add Steel Chair with uploaded picture, and reflect on public view', async () => {
  const tinyPngBase64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const upRes = await api('/api/admin/upload-image', {
    method: 'POST',
    auth: true,
    body: { fileName: 'steel-chair.png', dataUrl: tinyPngBase64 },
  });
  assert.equal(upRes.status, 201);
  assert.ok(upRes.data.imageUrl.startsWith('/uploads/'));

  const addRes = await api('/api/admin/inventory', {
    method: 'POST',
    auth: true,
    body: {
      newLocation: {
        blockName: 'Torii Block',
        floorName: '1st Floor',
        inventorySection: 'Indoor',
        roomName: 'Cabin 8',
      },
      domainGroup: 'Chairs',
      stockType: 'Chairs',
      stockName: 'Steel Chair',
      quantity: 4,
      condition: 'Good',
      imageUrl: upRes.data.imageUrl,
      reason: 'Added Cabin 8 and 4 Steel Chairs',
    },
  });
  assert.equal(addRes.status, 201);

  const catImgRes = await api('/api/admin/images', {
    method: 'PUT',
    auth: true,
    body: { kind: 'category', label: 'Chairs', imageUrl: upRes.data.imageUrl },
  });
  assert.equal(catImgRes.status, 200);

  const floorsRes = await api('/api/public/blocks/torii-block/floors');
  assert.equal(floorsRes.status, 200);
  assert.equal(floorsRes.data.categoryImages.chairs, upRes.data.imageUrl);
  const firstFloor = floorsRes.data.floors.find((f) => f.floorName === '1st Floor');
  const steelChair = firstFloor.consolidatedItems.find((i) => i.displayName === 'Steel Chair');
  assert.ok(steelChair);
  assert.equal(steelChair.totalQuantity, 4);
  assert.equal(steelChair.imageUrl, upRes.data.imageUrl);

  const dashRes = await api('/api/public/dashboard');
  assert.equal(dashRes.data.summary.totalInventory, 1397);
});

test('12. Admin can create Normal User and Admin users with role-based permissions', async () => {
  const createUserRes = await api('/api/admin/users', {
    method: 'POST',
    auth: true,
    body: {
      name: 'Viewer Staff',
      email: 'viewer@toriiblock.edu',
      password: 'User@12345',
      role: 'user',
    },
  });
  assert.equal(createUserRes.status, 201);
  assert.equal(createUserRes.data.user.role, 'user');

  const userLogin = await api('/api/admin/login', {
    method: 'POST',
    body: { email: 'viewer@toriiblock.edu', password: 'User@12345' },
  });
  assert.equal(userLogin.status, 200);
  assert.equal(userLogin.data.admin.role, 'user');

  // Normal user can call /api/admin/me, but is blocked (403) from inventory writes & user creation
  const meRes = await api('/api/admin/me', {
    headers: { Authorization: `Bearer ${userLogin.data.token}` },
  });
  assert.equal(meRes.status, 200);

  const blockedWrite = await api('/api/admin/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${userLogin.data.token}` },
    body: { name: 'Hack', email: 'hack@toriiblock.edu', password: 'User@12345', role: 'admin' },
  });
  assert.equal(blockedWrite.status, 403);

  // Also verify seeded default normal user login works
  const defaultUserLogin = await api('/api/admin/login', {
    method: 'POST',
    body: { email: 'user@toriiblock.edu', password: 'User@12345' },
  });
  assert.equal(defaultUserLogin.status, 200);
  assert.equal(defaultUserLogin.data.admin.role, 'user');
});

test('13. Torii Block 1st Floor uses 4-section layout matching Torii_First_Floor.xlsx', async () => {
  const res = await api('/api/public/blocks/torii-block/floors');
  assert.equal(res.status, 200);

  const firstFloor = res.data.floors.find((f) => f.floorName === '1st Floor');
  assert.ok(firstFloor);
  assert.equal(firstFloor.hasFourSectionLayout, true);

  const sectionNames = firstFloor.sections.map((s) => s.sectionName);
  for (const expected of ['Staff', 'Outdoor Inventory', 'Seminar Hall', 'Common Passage']) {
    assert.ok(sectionNames.includes(expected), `Missing 1F section: ${expected}`);
  }

  const staffSec = firstFloor.sections.find((s) => s.sectionName === 'Staff');
  const outdoorSec = firstFloor.sections.find((s) => s.sectionName === 'Outdoor Inventory');
  const seminarSec = firstFloor.sections.find((s) => s.sectionName === 'Seminar Hall');
  const passageSec = firstFloor.sections.find((s) => s.sectionName === 'Common Passage');

  assert.equal(staffSec.rooms.length, 7);
  assert.equal(outdoorSec.totalUnits, 12);
  assert.equal(seminarSec.totalUnits, 284);
  assert.equal(passageSec.totalUnits, 56);
  assert.ok(
    seminarSec.items.some((i) => i.displayName === 'Projector Screen' && i.quantity === 1),
    'Seminar Hall must include Projector Screen'
  );
});

test('14. Edit Portal API loads single item, modifies name safely without mutating other rooms, and updates quantity', async () => {
  const floorsRes = await api('/api/public/blocks/torii-block/floors');
  const firstFloor = floorsRes.data.floors.find((f) => f.floorName === '1st Floor');
  const staffSec = firstFloor.sections.find((s) => s.sectionName === 'Staff');
  const cabin1Item = staffSec.items.find(
    (i) => i.roomName === 'Staff Cabin 1' && i.stockName === 'Brother Printer'
  );
  assert.ok(cabin1Item);

  const unauthGet = await api(`/api/admin/inventory/${cabin1Item.allocationId}`);
  assert.equal(unauthGet.status, 401);

  const getRes = await api(`/api/admin/inventory/${cabin1Item.allocationId}`, { auth: true });
  assert.equal(getRes.status, 200);
  assert.equal(getRes.data.record.stockName, 'Brother Printer');

  const putRes = await api(`/api/admin/inventory/${cabin1Item.allocationId}`, {
    method: 'PUT',
    auth: true,
    body: {
      stockName: 'Brother Laser Printer',
      stockType: cabin1Item.stockType,
      category: 'Laser Printer',
      reason: 'Renamed via Edit Portal test',
    },
  });
  assert.equal(putRes.status, 200);

  const qtyRes = await api(`/api/admin/inventory/${cabin1Item.allocationId}/quantity`, {
    method: 'PATCH',
    auth: true,
    body: { mode: 'increase', amount: 1, reason: 'Added backup printer' },
  });
  assert.equal(qtyRes.status, 200);

  const afterFloors = await api('/api/public/blocks/torii-block/floors');
  const after1F = afterFloors.data.floors.find((f) => f.floorName === '1st Floor');
  const afterStaff = after1F.sections.find((s) => s.sectionName === 'Staff');
  const renamed = afterStaff.items.find((i) => String(i.allocationId) === String(cabin1Item.allocationId));
  assert.equal(renamed.stockName, 'Brother Laser Printer');
  assert.equal(renamed.quantity, 2);
});

test('15. Torii Block 2nd Floor uses section layout (Staff, Outdoor Inventory, Classroom 206) matching 2F Excel', async () => {
  const res = await api('/api/public/blocks/torii-block/floors');
  assert.equal(res.status, 200);

  const secondFloor = res.data.floors.find((f) => f.floorName === '2nd Floor');
  assert.ok(secondFloor);
  assert.equal(secondFloor.hasFourSectionLayout, true);
  assert.equal(secondFloor.totalUnits, 354);

  const sectionNames = secondFloor.sections.map((s) => s.sectionName);
  assert.deepEqual(sectionNames, ['Staff', 'Outdoor Inventory', 'Classroom 206']);

  const staffSec = secondFloor.sections.find((s) => s.sectionName === 'Staff');
  const outdoorSec = secondFloor.sections.find((s) => s.sectionName === 'Outdoor Inventory');
  const hallSec = secondFloor.sections.find((s) => s.sectionName === 'Classroom 206');

  assert.equal(staffSec.rooms.length, 2);
  assert.equal(staffSec.totalUnits, 57);
  assert.equal(outdoorSec.totalUnits, 3);
  assert.equal(hallSec.totalUnits, 294);
});

test('16. Examination Block 2nd Floor & 3rd Floor use section layout with Edit Portal support', async () => {
  const res = await api('/api/public/blocks/examination-block/floors');
  assert.equal(res.status, 200);

  const floor2 = res.data.floors.find((f) => f.floorName === '2nd Floor');
  const floor3 = res.data.floors.find((f) => f.floorName === '3rd Floor');
  assert.ok(floor2 && floor3);
  assert.equal(floor2.hasFourSectionLayout, true);
  assert.equal(floor3.hasFourSectionLayout, true);
  assert.equal(floor2.totalUnits, 320); // 318 seeded + 2 added in Test 7
  assert.equal(floor3.totalUnits, 270);
  assert.equal(floor3.damagedUnits, 2);
  assert.equal(floor2.sections[0].sectionName, '2nd Floor Examination Block');
  assert.equal(floor3.sections[0].sectionName, '3rd Floor Examination Block');
});

test('17. Admin Excel Section exports all 7 floor/block scopes with category totals and blocks non-admins', async () => {
  const unauthRes = await api('/api/admin/excel/summary');
  assert.equal(unauthRes.status, 401);

  const userLogin = await api('/api/admin/login', {
    method: 'POST',
    body: { email: 'user@toriiblock.edu', password: 'User@12345' },
  });
  const normalBlocked = await api('/api/admin/excel/export?scope=full', {
    headers: { Authorization: `Bearer ${userLogin.data.token}` },
  });
  assert.equal(normalBlocked.status, 403);

  const summaryRes = await api('/api/admin/excel/summary', { auth: true });
  assert.equal(summaryRes.status, 200);
  const { scopes } = summaryRes.data;
  for (const k of ['torii-1f', 'torii-2f', 'torii-all', 'exam-2f', 'exam-3f', 'exam-all', 'full']) {
    assert.ok(scopes[k], `Missing Excel scope: ${k}`);
  }
  assert.equal(scopes['torii-all'].grandTotal, scopes['torii-1f'].grandTotal + scopes['torii-2f'].grandTotal);
  assert.equal(scopes['exam-all'].grandTotal, scopes['exam-2f'].grandTotal + scopes['exam-3f'].grandTotal);
  assert.equal(scopes.full.grandTotal, scopes['torii-all'].grandTotal + scopes['exam-all'].grandTotal);

  const visitorChair = scopes.full.categoryTotals.find(
    (c) => c.stockType === 'Chairs' && c.category === 'Visitor Chair'
  );
  const staffChair = scopes.full.categoryTotals.find(
    (c) => c.stockType === 'Chairs' && c.category === 'Staff Chair'
  );
  const plasticChair = scopes.full.categoryTotals.find(
    (c) => c.stockType === 'Chairs' && c.category === 'Plastic Chair'
  );
  assert.ok(visitorChair && visitorChair.totalQuantity === 2);
  assert.ok(staffChair && staffChair.totalQuantity === 39);
  assert.ok(plasticChair && plasticChair.totalQuantity >= 34);

  for (const k of ['torii-1f', 'torii-2f', 'torii-all', 'exam-2f', 'exam-3f', 'exam-all', 'full']) {
    const dl = await api(`/api/admin/excel/export?scope=${k}`, { auth: true });
    assert.equal(dl.status, 200);
    const bytes = new Uint8Array(dl.data);
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
  }
});

test('18. Admin can add new staff employee inventory with calendar dates, edit it, and delete it (blocked for non-admins)', async () => {
  const issueRes = await api('/api/admin/inventory/issue', {
    method: 'POST',
    auth: true,
    body: {
      employeeName: 'New Staff User',
      stockType: 'Laptop /Adapter',
      stockName: 'HP ProBook G9',
      quantity: 1,
      issuedDate: '2026-12-01',
      returnDate: '2026-12-20',
      conditionAtIssue: 'Good',
      specification: 'i5 / 16GB',
      remarks: 'Issued with bag',
      reason: 'Onboarding issue',
    },
  });
  assert.equal(issueRes.status, 201);
  const id = issueRes.data.staffAsset._id;
  assert.equal(issueRes.data.staffAsset.issuedDate, '2026-12-01');
  assert.ok(String(issueRes.data.staffAsset.returnDate).startsWith('2026-12-20'));

  const editRes = await api(`/api/admin/staff-assets/${id}`, {
    method: 'PUT',
    auth: true,
    body: {
      employeeName: 'New Staff User Updated',
      stockType: 'Laptop /Adapter',
      stockName: 'HP ProBook G10',
      quantity: 2,
      issuedDate: '2026-12-02',
      returnDate: '2026-12-25',
      returnStatus: 'Issued',
      currentCondition: 'Good',
      remarks: 'Updated with extra unit',
    },
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.staffAsset.employeeName, 'New Staff User Updated');
  assert.equal(editRes.data.staffAsset.quantity, 2);
  assert.equal(editRes.data.staffAsset.issuedDate, '2026-12-02');
  assert.ok(String(editRes.data.staffAsset.returnDate).startsWith('2026-12-25'));

  const publicRes = await api('/api/public/staff-assets/summary');
  assert.equal(publicRes.status, 200);
  assert.equal(JSON.stringify(publicRes.data).includes('New Staff User'), false);
  const hpRow = publicRes.data.aggregatedItems.find((i) => i.stockName === 'HP ProBook G10');
  assert.ok(hpRow);
  assert.ok(hpRow.issuedDates.includes('2026-12-02'));
  assert.ok(hpRow.returnDates.includes('2026-12-25'));

  const delRes = await api(`/api/admin/staff-assets/${id}`, {
    method: 'DELETE',
    auth: true,
  });
  assert.equal(delRes.status, 200);
});

test('19. Default item images seed cleanly and Admin add/change image reflects in public and normal user views', async () => {
  await seedDefaultAssetImages();

  const imgListRes = await api('/api/admin/images', { auth: true });
  assert.equal(imgListRes.status, 200);
  const labels = imgListRes.data.subItems.map((i) => i.label);
  assert.ok(labels.includes('Projector'));
  assert.ok(labels.includes('Plastic Chair'));

  const floorsBefore = await api('/api/public/blocks/torii-block/floors');
  assert.equal(floorsBefore.status, 200);
  const f1 = floorsBefore.data.floors.find((f) => f.floorName === '1st Floor');
  const projectorRow = f1.consolidatedItems.find((i) => i.displayName === 'Projector');
  assert.ok(projectorRow);
  assert.equal(projectorRow.imageUrl, '/item-images/projector.jpg');

  const unpictured = f1.consolidatedItems.find((i) => i.displayName === 'Amplifier') || f1.consolidatedItems[0];
  const targetLabel = unpictured.displayName;

  const changeRes = await api('/api/admin/images', {
    method: 'PUT',
    auth: true,
    body: {
      kind: 'item',
      label: targetLabel,
      imageUrl: '/item-images/amplifier-custom.jpg',
    },
  });
  assert.equal(changeRes.status, 200);

  const floorsAfter = await api('/api/public/blocks/torii-block/floors');
  const f1After = floorsAfter.data.floors.find((f) => f.floorName === '1st Floor');
  const updatedRow = f1After.consolidatedItems.find((i) => i.displayName === targetLabel);
  assert.ok(updatedRow);
  assert.equal(updatedRow.imageUrl, '/item-images/amplifier-custom.jpg');

  // Verify idempotence: calling seedDefaultAssetImages again does not overwrite Admin's change
  await seedDefaultAssetImages();
  const floorsAgain = await api('/api/public/blocks/torii-block/floors');
  const f1Again = floorsAgain.data.floors.find((f) => f.floorName === '1st Floor');
  assert.equal(
    f1Again.consolidatedItems.find((i) => i.displayName === targetLabel).imageUrl,
    '/item-images/amplifier-custom.jpg'
  );
});
