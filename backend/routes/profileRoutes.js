
const express = require('express');
const router = express.Router();

// Import Profile Controller Functions
const {
  getMyProfile,
  updateMyProfile,
} = require('../controllers/profileController');

// Import Authentication Middleware
const { protect } = require('../middleware/authMiddleware');


// ==========================================
// GET LOGGED-IN USER PROFILE
// GET /api/profile/me
// ==========================================

router.get('/me', protect, getMyProfile);


// ==========================================
// UPDATE LOGGED-IN USER PROFILE
// PUT /api/profile/update
// ==========================================

router.put('/update', protect, updateMyProfile);


// Export Router
module.exports = router;
