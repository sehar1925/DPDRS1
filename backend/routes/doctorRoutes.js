const express = require('express');
const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

const {
  getDoctorRecommendations,
  getDoctorDirectory,
} = require('../controllers/doctorController');

// Independent Doctor Directory (Patient only)
router.get(
  '/directory',
  protect,
  authorize('patient'),
  getDoctorDirectory
);

// Disease-based Doctor Recommendations (Patient only)
router.get(
  '/recommendations',
  protect,
  authorize('patient'),
  getDoctorRecommendations
);

module.exports = router;