
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ==========================================
// 1. PROTECT MIDDLEWARE
// ==========================================

// Check JWT token and verify user account

const protect = async (req, res, next) => {
  try {

    let token;

    // Step 1: Check Authorization Header

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer ')
    ) {

      token = req.headers.authorization.split(' ')[1];

      // Step 2: Verify JWT Token

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      // Step 3: Find User in MongoDB

      req.user = await User.findById(decoded.id).select('-password');

      // Step 4: Check if User Exists

      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'User not found. Please login again.',
        });
      }

      // ==========================================
      // STEP 5: CHECK ACCOUNT STATUS
      // ==========================================

      // Block suspended accounts

      if (req.user.accountStatus === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Your account has been suspended. Please contact Admin.',
        });
      }

      // Block temporarily deactivated accounts

      if (req.user.accountStatus === 'deactivated') {
        return res.status(403).json({
          success: false,
          message: 'Your account is temporarily deactivated. Please reactivate your account to continue.',
        });
      }

      // Step 6: Allow Request

      next();

    } else {

      return res.status(401).json({
        success: false,
        message: 'Authentication token is missing. Please login.',
      });

    }

  } catch (error) {

    console.error('Authentication Error:', error);

    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token. Please login again.',
    });

  }
};


// ==========================================
// 2. AUTHORIZE MIDDLEWARE
// ==========================================

// Check whether user has permission for a route

const authorize = (...roles) => {

  return (req, res, next) => {

    if (!req.user || !roles.includes(req.user.role)) {

      return res.status(403).json({
        success: false,
        message: 'You are not authorized to access this resource.',
      });

    }

    next();

  };

};


// ==========================================
// 3. EXPORT MIDDLEWARE
// ==========================================

module.exports = {
  protect,
  authorize,
};
