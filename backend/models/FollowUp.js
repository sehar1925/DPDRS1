const mongoose = require('mongoose');

const followUpSchema = new mongoose.Schema(
  {
    // Original completed appointment
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      index: true,
    },

    // Patient receiving the follow-up
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Doctor who schedules the follow-up
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },

    // Follow-up date in YYYY-MM-DD format
    scheduledDate: {
      type: String,
      required: true,
      match: [
        /^\d{4}-\d{2}-\d{2}$/,
        'Follow-up date must be YYYY-MM-DD',
      ],
    },

    // Follow-up time in 24-hour format
    scheduledTime: {
      type: String,
      required: true,
      match: [
        /^([01]\d|2[0-3]):[0-5]\d$/,
        'Invalid follow-up time',
      ],
    },

    // Reason for the follow-up
    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 500,
    },

    // Additional instructions or notes from doctor
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },

    // Follow-up status
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },

    // User who created the follow-up
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // Completion and cancellation timestamps
    completedAt: {
      type: Date,
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Patient follow-up history
followUpSchema.index({
  patient: 1,
  scheduledDate: 1,
  scheduledTime: 1,
});

// Doctor follow-up schedule
followUpSchema.index({
  doctor: 1,
  scheduledDate: 1,
  scheduledTime: 1,
});

// Follow-ups linked to an original appointment
followUpSchema.index({
  appointment: 1,
  createdAt: -1,
});

module.exports = mongoose.model('FollowUp', followUpSchema);
