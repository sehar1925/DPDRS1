// =====================================================================
// logoutController.js
// ---------------------------------------------------------------------
// JWT stateless hai — server par token "delete" nahi hota.
// Client (frontend) AsyncStorage se token hata deta hai.
// Ye endpoint bas confirm karta hai ke logout ho gaya, aur activity
// log mein record daal deta hai.
//
// Route: POST /api/auth/logout
// Access: Private (protect middleware ke saath)
// =====================================================================

const logActivity = require('../utils/logActivity');

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
const logoutUser = async (req, res) => {
  try {
    // Activity log — audit trail ke liye
    await logActivity(req.user._id, 'logout', 'User Administration');

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully. Please clear your token on the client.',
    });
  } catch (error) {
    // Logout kabhi fail nahi hona chahiye — gracefully 200 return karo
    return res.status(200).json({
      success: true,
      message: 'Logged out',
    });
  }
};

module.exports = { logoutUser };