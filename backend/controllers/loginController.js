
const User = require('../models/User');
const Doctor = require('../models/Doctor');

const generateToken = require('../utils/generateToken');
const logActivity = require('../utils/logActivity');

// ==========================================
// 1. EMAIL VALIDATION
// ==========================================

const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return typeof email === 'string' && emailRegex.test(email);
};

// ==========================================
// 2. LOGIN USER
// POST /api/auth/login
// ==========================================

const loginUser = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body || {};

    // Validate required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email and password',
      });
    }

    // Validate email
    const normalizedEmail = email.trim().toLowerCase();

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address',
      });
    }

    // Find user and include password
    const user = await User.findOne({
      email: normalizedEmail,
    }).select('+password');

    // Verify password
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // ==========================================
    // 3. CHECK ACCOUNT STATUS
    // ==========================================

    if (
      user.accountStatus === 'suspended' ||
      user.accountStatus === 'deactivated'
    ) {
      return res.status(403).json({
        success: false,
        accountStatus: user.accountStatus,
        message:
          user.accountStatus === 'deactivated'
            ? 'Your account is temporarily deactivated. Please contact support for reactivation.'
            : 'Your account has been suspended. Please contact Admin.',
      });
    }

    // ==========================================
    // 4. ROLE AND ONBOARDING CHECK
    // ==========================================

    let isProfileComplete = true;
    let redirectTo = 'PatientDashboard';
    let doctorProfile = null;

    // PATIENT
    if (user.role === 'patient') {
      isProfileComplete = Boolean(
        user.patientOnboardingCompleted
      );

      redirectTo = isProfileComplete
        ? 'PatientDashboard'
        : 'PatientOnboarding';
    }

    // DOCTOR
    else if (user.role === 'doctor') {
      doctorProfile = await Doctor.findOne({
        userId: user._id,
      });

      isProfileComplete = Boolean(doctorProfile);

      redirectTo = isProfileComplete
        ? 'DoctorDashboard'
        : 'DoctorOnboarding';
    }

    // ADMIN
    else if (user.role === 'admin') {
      isProfileComplete = true;
      redirectTo = 'AdminDashboard';
    }

    // ==========================================
    // 5. LOG LOGIN ACTIVITY
    // ==========================================

    await logActivity(
      user._id,
      'login',
      'User Administration'
    );

    // ==========================================
    // 6. GENERATE TOKEN
    // ==========================================

    const token = generateToken(
      user._id,
      user.role,
      Boolean(rememberMe)
    );

    // ==========================================
    // 7. LOGIN RESPONSE
    // ==========================================

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      rememberMe: Boolean(rememberMe),
      isProfileComplete,
      redirectTo,

      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        age: user.age,
        gender: user.gender,
        dateOfBirth: user.dateOfBirth,
        phone: user.phone,
        profilePicture: user.profilePicture,
        accountStatus: user.accountStatus,
        patientOnboardingCompleted:
          user.role === 'patient'
            ? Boolean(user.patientOnboardingCompleted)
            : undefined,
      },

      doctorProfile,
    });

  } catch (error) {
    console.error('Login Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to login. Please try again.',
    });
  }
};

// ==========================================
// 8. EXPORT CONTROLLER
// ==========================================

module.exports = {
  loginUser,
};
