const express = require('express');
const router = express.Router();

const {
  protect,
  authorize,
} = require('../middleware/authMiddleware');

const {
  createFollowUp,
  getDoctorFollowUps,
  getPatientFollowUps,
  updateFollowUpStatus,
} = require('../controllers/followUpController');

// Doctor: create a follow-up for a completed appointment
router.post(
  '/',
  protect,
  authorize('doctor'),
  createFollowUp
);

// Doctor: view own follow-ups
router.get(
  '/doctor',
  protect,
  authorize('doctor'),
  getDoctorFollowUps
);

// Patient: view own follow-ups
router.get(
  '/patient',
  protect,
  authorize('patient'),
  getPatientFollowUps
);

// Doctor: complete or cancel own follow-up
router.patch(
  '/:id/status',
  protect,
  authorize('doctor'),
  updateFollowUpStatus
);

module.exports = router;
