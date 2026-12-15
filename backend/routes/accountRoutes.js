
const express = require('express');
const router = express.Router();

// Import controller
const {
  deactivateAccount,
} = require('../controllers/accountController');

// Import authentication middleware
const {
  protect,
} = require('../middleware/authMiddleware');

// ==========================================
// TEMPORARY ACCOUNT DEACTIVATION ROUTE
// ==========================================

// POST: /api/account/deactivate

router.post(
  '/deactivate',
  protect,
  deactivateAccount
);

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
