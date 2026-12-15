
const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/authMiddleware');

const {
  getNotifications,
  markNotificationAsRead,
  deleteNotification,
  registerPushToken,
} = require('../controllers/notificationController');

// Register mobile device push token
router.post('/register-token', protect, registerPushToken);

// Get logged-in user's notifications
router.get('/', protect, getNotifications);

// Mark notification as read
router.patch('/:id/read', protect, markNotificationAsRead);

// Delete notification
router.delete('/:id', protect, deleteNotification);

module.exports = router;
