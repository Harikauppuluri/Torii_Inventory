const express = require('express');
const rateLimit = require('express-rate-limit');
const adminAuthController = require('../controllers/adminAuthController');
const adminInventoryController = require('../controllers/adminInventoryController');
const adminUserController = require('../controllers/adminUserController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
});

// Authentication
router.post('/login', loginLimiter, adminAuthController.login);
router.post('/logout', adminAuthController.logout);
router.get('/me', requireAuth, adminAuthController.me);

// All routes below require authenticated Admin
router.use(requireAdmin);

// User Management (Admin & Normal User accounts)
router.get('/users', adminUserController.listUsers);
router.post('/users', adminUserController.createUser);
router.patch('/users/:id', adminUserController.updateUser);
router.delete('/users/:id', adminUserController.deleteUser);

router.get('/dashboard', adminInventoryController.getAdminDashboard);

// Inventory CRUD & Quantity Adjustments
router.get('/inventory', adminInventoryController.getInventoryList);
router.get('/inventory/:id', adminInventoryController.getInventoryItemById);
router.post('/inventory', adminInventoryController.addInventory);
router.put('/inventory/:id', adminInventoryController.updateInventoryDetails);
router.patch('/inventory/:id/quantity', adminInventoryController.adjustQuantity);
router.delete('/inventory/:id', adminInventoryController.deleteOrArchiveInventory);

// Movements & Staff Issuance
router.post('/inventory/transfer', adminInventoryController.transferInventory);
router.post('/inventory/issue', adminInventoryController.issueToStaff);
router.post('/inventory/return', adminInventoryController.returnStaffAsset);
router.post('/inventory/damage', adminInventoryController.recordDamage);

router.get('/staff-assets', adminInventoryController.getAdminStaffAssets);
router.put('/staff-assets/:id', adminInventoryController.updateStaffAsset);
router.delete('/staff-assets/:id', adminInventoryController.deleteStaffAsset);
router.get('/transactions', adminInventoryController.getTransactions);

// Locations
router.get('/locations', adminInventoryController.getLocations);
router.post('/locations', adminInventoryController.createLocation);
router.put('/locations/:id', adminInventoryController.updateLocation);

// Reports & Excel Export
router.get('/reports', adminInventoryController.getAdminReports);
router.get('/reports/export', adminInventoryController.exportAdminReportExcel);
router.get('/excel/summary', adminInventoryController.getExcelScopesSummary);
router.get('/excel/export', adminInventoryController.exportScopedExcel);

// Category & Sub-Inventory Pictures
router.post('/upload-image', adminInventoryController.uploadImage);
router.get('/images', adminInventoryController.getAssetImages);
router.put('/images', adminInventoryController.saveAssetImage);

module.exports = router;
