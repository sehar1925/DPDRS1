
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    // User receiving the notification
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Notification title
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    // Notification message
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    // Notification category
    type: {
      type: String,
      enum: [
        'appointment',
        'appointment_reminder',
        'appointment_update',
        'follow_up',
        'prediction',
        'general',
      ],
      default: 'general',
    },

    // Read or unread status
    isRead: {
      type: Boolean,
      default: false,
    },

    // Optional related appointment
    relatedAppointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Faster notification retrieval for each user
notificationSchema.index({ user: 1, createdAt: -1 });

const Notification = mongoose.model(
  'Notification',
  notificationSchema
);

module.exports = Notification;

