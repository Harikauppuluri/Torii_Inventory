const express = require('express');
const publicController = require('../controllers/publicController');

const router = express.Router();

router.use((req, res, next) => {
  if (req.query._fresh) {
    res.set('Cache-Control', 'no-store');
  } else if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    res.set('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=60');
  }
  next();
});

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
