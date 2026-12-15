const express = require('express');
const router = express.Router();
const {
  registerUser,
  completePatientOnboarding,
  completeDoctorOnboarding,
} = require('../controllers/registerController');
const { loginUser } = require('../controllers/loginController');
const {
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
} = require('../controllers/passwordController');
const { logoutUser } = require('../controllers/logoutController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Auth Routes
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/logout', protect, logoutUser);

// Password Recovery & Change Routes
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOtp);
router.post('/reset-password', resetPassword);
router.put('/change-password', protect, changePassword);

// Role-specific Onboarding Forms
router.post('/onboarding/patient', protect, authorize('patient'), completePatientOnboarding);
router.post('/onboarding/doctor', protect, authorize('doctor'), completeDoctorOnboarding);

module.exports = router;