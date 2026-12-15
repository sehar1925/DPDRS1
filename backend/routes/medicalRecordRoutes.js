
const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/authMiddleware');

const uploadMedicalReport = require('../middleware/uploadMedicalReport');

const {
  addMedicalRecord,
  getMyMedicalRecords,
  getMedicalRecordById,
  updateMedicalRecord,
  deleteMedicalRecord,
} = require('../controllers/medicalRecordController');

// -----------------------------------------
// MEDICAL RECORD ROUTES
// -----------------------------------------

// Add medical record (with optional file upload)
router.post(
  '/',
  protect,
  uploadMedicalReport.single('reportFile'),
  addMedicalRecord
);

// Get all patient medical records
router.get(
  '/',
  protect,
  getMyMedicalRecords
);

// Get one medical record
router.get(
  '/:id',
  protect,
  getMedicalRecordById
);

// Update medical record (with optional new file)
router.put(
  '/:id',
  protect,
  uploadMedicalReport.single('reportFile'),
  updateMedicalRecord
);

// Delete medical record
router.delete(
  '/:id',
  protect,
  deleteMedicalRecord
);

module.exports = router;
