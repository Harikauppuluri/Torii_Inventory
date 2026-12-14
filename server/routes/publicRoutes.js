const express = require('express');
const publicController = require('../controllers/publicController');

const router = express.Router();

router.get('/dashboard', publicController.getDashboard);
router.get('/blocks', publicController.getBlocks);
router.get('/blocks/:blockId/floors', publicController.getBlockFloors);
router.get('/locations/:locationId/inventory', publicController.getLocationInventory);
router.get('/inventory/search', publicController.searchInventory);
router.get('/inventory/breakdown', publicController.getItemBreakdown);
router.get('/inventory/item/:id', publicController.getItemById);
router.get('/available-stock', publicController.getAvailableStock);
router.get('/staff-assets/summary', publicController.getStaffAssetsSummary);

module.exports = router;
