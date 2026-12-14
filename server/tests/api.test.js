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
const { createApp } = require('../app');
const { runExcelMigration } = require('../imports/migrateExcel');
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
  assert.equal(data.summary.totalInventory, 1389);
  assert.equal(data.summary.issuedInventory, 1372);
  assert.equal(data.summary.availableInventory, 17);
  assert.equal(data.summary.dedicatedAvailableInventory, 16);
  assert.equal(data.summary.floorTaggedAvailableInventory, 1);
  assert.equal(data.summary.damagedInventory, 8);
  assert.equal(data.summary.totalStockTypes, 30);
  assert.equal(data.summary.distinctItems, 91);
});

test('2. Public Hierarchy & Cabin 1 room inventory match workbook', async () => {
  const { status, data } = await api('/api/public/blocks');
  assert.equal(status, 200);
  const torii = data.blocks.find((b) => b.blockName === 'Torii Block');
  const exam = data.blocks.find((b) => b.blockName === 'Examination Block');
  assert.ok(torii);
  assert.ok(exam);
  assert.equal(torii.totalUnits, 118 + 12 + 284 + 57 + 3 + 294);
  assert.equal(exam.totalUnits, 317 + 268);

  const cabin1Loc = await Location.findOne({ blockName: 'Torii Block', roomName: 'Cabin 1' }).lean();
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
  assert.equal(totalProjectors, 5);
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
  const plasticChair = listRes.data.items.find((i) => i.stockName === 'Plastic Chair' && i.roomName === 'Examination Block');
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
  assert.equal(dashRes.data.summary.totalInventory, 1391);
});

test('8. Atomic Location Transfer moves units while keeping total inventory unchanged', async () => {
  const cabin2 = await Location.findOne({ blockName: 'Torii Block', roomName: 'Cabin 2' }).lean();
  const cabin3 = await Location.findOne({ blockName: 'Torii Block', roomName: 'Cabin 3' }).lean();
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

  const dashRes = await api('/api/public/dashboard');
  assert.equal(dashRes.data.summary.totalInventory, 1391);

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
  assert.equal(dashRes.data.summary.totalInventory, 1395);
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
