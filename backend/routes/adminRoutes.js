const express = require('express');
const router = express.Router();

const {
  protect,
  authorize,
} = require('../middleware/authMiddleware');

const {
  getAdminOverview,
  getAdminAppointments,
  getAdminPredictions,
  getAdminUsers,
  getAdminUserDetails,
  updateAdminUserStatus,
  getAdminDoctors,
  getAdminAnalytics,
  getAdminActivityLogs,
  updateDoctorVerification,
  getAdminDoctorDirectory,
  addAdminDoctorDirectory,
  updateAdminDoctorDirectory,
  updateAdminDoctorDirectoryStatus,
  deleteAdminDoctorDirectory,
} = require('../controllers/adminController');


// Protect every Admin route
router.use(protect, authorize('admin'));

// Dashboard overview
router.get('/overview', getAdminOverview);

// Admin Appointments (Read Only)
router.get('/appointments', getAdminAppointments);
// Admin Analytics & Reports (Read Only)
router.get('/analytics', getAdminAnalytics);
router.get('/activity-logs', getAdminActivityLogs);

// User management
router.get('/users', getAdminUsers);
router.get('/users/:id', getAdminUserDetails);
router.patch('/users/:id/status', updateAdminUserStatus);

// Doctor verification
router.get('/doctors', getAdminDoctors);
router.patch('/doctors/:id/verification', updateDoctorVerification);
// Doctor Directory Management
router.get('/doctor-directory', getAdminDoctorDirectory);
router.post('/doctor-directory', addAdminDoctorDirectory);
router.put('/doctor-directory/:id', updateAdminDoctorDirectory);
router.patch('/doctor-directory/:id/status',updateAdminDoctorDirectoryStatus);
router.delete('/doctor-directory/:id', deleteAdminDoctorDirectory);
// Admin Disease Predictions (Read Only)
router.get('/predictions', getAdminPredictions);

module.exports = router;
