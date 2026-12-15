const express = require('express');
const router = express.Router();

const {
  getSymptoms,
  predictDisease,
  getMyPredictionHistory,
} = require('../controllers/diseasePredictionController');

const {
  protect,
  authorize,
} = require('../middleware/authMiddleware');

// Patient routes
router.get(
  '/symptoms',
  protect,
  authorize('patient'),
  getSymptoms
);

router.get(
  '/history',
  protect,
  authorize('patient'),
  getMyPredictionHistory
);

router.post(
  '/predict',
  protect,
  authorize('patient'),
  predictDisease
);

module.exports = router;
