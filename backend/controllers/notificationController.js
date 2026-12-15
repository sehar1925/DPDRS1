
const Notification = require('../models/Notification');
const User = require('../models/User');
const logActivity = require('../utils/logActivity');

// ==========================================
// 1. CREATE AND SEND NOTIFICATION
// ==========================================

const sendNotification = async ({
  userId,
  title,
  message,
  type = 'general',
  relatedAppointment = null,
}) => {
  try {
    const notification = await Notification.create({
      user: userId,
      title,
      message,
      type,
      relatedAppointment,
    });

    const user = await User.findById(userId);

    if (
      user &&
      user.notificationPreferences?.push &&
      Array.isArray(user.pushTokens) &&
      user.pushTokens.length > 0
    ) {
      const messaging = require('../config/firebase').messaging;

      if (messaging) {
        const tokens = [...new Set(user.pushTokens)];

        const response = await messaging.sendEachForMulticast({
          tokens,
          notification: {
            title,
            body: message,
          },
          data: {
            notificationId: notification._id.toString(),
            type,
          },
        });

        // Remove invalid or expired tokens
        const invalidTokens = [];

        response.responses.forEach((result, index) => {
          if (
            !result.success &&
            [
              'messaging/invalid-registration-token',
              'messaging/registration-token-not-registered',
            ].includes(result.error?.code)
          ) {
            invalidTokens.push(tokens[index]);
          }
        });

        if (invalidTokens.length > 0) {
          await User.updateOne(
            { _id: userId },
            { $pull: { pushTokens: { $in: invalidTokens } } }
          );
        }
      }
    }

    return notification;
  } catch (error) {
    console.error('Send Notification Error:', error.message);
    throw error;
  }
};

// ==========================================
// 2. GET USER NOTIFICATIONS
// ==========================================

const getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({
      user: req.user._id,
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: notifications.length,
      notifications,
    });
  } catch (error) {
    console.error('Get Notifications Error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch notifications.',
    });
  }
};

// ==========================================
// 3. MARK NOTIFICATION AS READ
// ==========================================

const markNotificationAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
      },
      {
        isRead: true,
      },
      {
        returnDocument: 'after',
        runValidators: true,
      }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found.',
      });
    }
    await logActivity(
  req.user._id,
  `marked_notification_as_read: ${notification._id}`,
  'Notifications'
);

    return res.status(200).json({
      success: true,
      message: 'Notification marked as read.',
      notification,
    });
  } catch (error) {
    console.error('Mark Notification Error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to update notification.',
    });
  }
};

// ==========================================
// 4. DELETE NOTIFICATION
// ==========================================

const deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found.',
      });
    }
    await logActivity(
  req.user._id,
  `deleted_notification: ${notification._id}`,
  'Notifications'
);

    return res.status(200).json({
      success: true,
      message: 'Notification deleted successfully.',
    });
  } catch (error) {
    console.error('Delete Notification Error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to delete notification.',
    });
  }
};
const registerPushToken = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token || typeof token !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'A valid device push token is required.',
      });
    }

    await User.findByIdAndUpdate(
      req.user._id,
      {
        $addToSet: {
          pushTokens: token,
        },
      },
      {
        runValidators: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Push token registered successfully.',
    });
  } catch (error) {
    console.error('Register Push Token Error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to register push token.',
    });
  }
};


// ==========================================
// 5. EXPORT CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
  sendNotification,
  getNotifications,
  markNotificationAsRead,
  deleteNotification,
  registerPushToken,
};

