
const User = require('../models/User');
const logActivity = require('../utils/logActivity');

// ==========================================
// TEMPORARY ACCOUNT DEACTIVATION
// ==========================================

const deactivateAccount = async (req, res) => {
  try {

    // Step 1: Get current password from frontend

    const { password } = req.body;

    if (typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your current password.',
      });
    }

    // Step 2: Find logged-in user and retrieve password

    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    // Step 3: Check account status

    if (user.accountStatus === 'deactivated') {
      return res.status(400).json({
        success: false,
        message: 'Your account is already deactivated.',
      });
    }

    if (user.accountStatus === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your account is suspended. Please contact Admin.',
      });
    }

    // Step 4: Verify current password

    const isPasswordCorrect = await user.comparePassword(password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect current password.',
      });
    }

    // Step 5: Temporarily deactivate account

    user.accountStatus = 'deactivated';
    user.deactivatedAt = new Date();

    await user.save();

    // Step 6: Record account activity

    try {
      await logActivity(
        user._id,
        'deactivate_account',
        'User Administration'
      );
    } catch (logError) {
      console.error('Activity Log Error:', logError.message);
    }

    // Step 7: Send success response

    return res.status(200).json({
      success: true,
      message: 'Your account has been temporarily deactivated. Your data has been preserved and has not been deleted.',
      accountStatus: user.accountStatus,
      deactivatedAt: user.deactivatedAt,
    });

  } catch (error) {

    console.error('Deactivate Account Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Something went wrong while deactivating your account.',
    });

  }
};


// ==========================================
// EXPORT CONTROLLER
// ==========================================

module.exports = {
  deactivateAccount,
};
