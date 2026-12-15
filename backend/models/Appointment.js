
const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema(
  {
    // Patient account
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Doctor professional profile
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },

    // Appointment date in YYYY-MM-DD format
    appointmentDate: {
      type: String,
      required: true,
      match: [
        /^\d{4}-\d{2}-\d{2}$/,
        'Appointment date must be YYYY-MM-DD',
      ],
    },

    // Appointment start time
    startTime: {
      type: String,
      required: true,
      match: [
        /^([01]\d|2[0-3]):[0-5]\d$/,
        'Invalid appointment start time',
      ],
    },

    // Appointment end time
    endTime: {
      type: String,
      required: true,
      match: [
        /^([01]\d|2[0-3]):[0-5]\d$/,
        'Invalid appointment end time',
      ],
    },

    // Legacy field retained for existing appointment records.
// New appointments do not require a consultation mode.
consultationMode: {
  type: String,
  enum: ['online', 'inPerson'],
  required: false,
},

    // Reason for booking
    reason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },

    // Patient consent for sharing relevant medical records
    patientConsent: {
      type: Boolean,
      default: false,
    },

    // Appointment status
    status: {
      type: String,
      enum: [
        'pending',
        'confirmed',
        'rejected',
        'cancelled',
        'completed',
        'expired',
      ],
      default: 'pending',
      index: true,
    },

    // Optional notes from doctor
    doctorNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },

    // Unique key for active appointment slots.
    // Cleared when an appointment is no longer active.
    activeSlotKey: {
      type: String,
      default: undefined,
    },


    // Unique key for one active appointment per patient,
    // doctor and date. Cleared when appointment becomes terminal.
    activePatientDoctorDateKey: {
      type: String,
      default: undefined,
    },
    // Cancellation details
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Patient appointment history
appointmentSchema.index({
  patient: 1,
  appointmentDate: -1,
});

// Doctor appointment schedule
appointmentSchema.index({
  doctor: 1,
  appointmentDate: 1,
  startTime: 1,
});

// Prevent two active appointments from using the same slot.
// The controller must clear activeSlotKey when an appointment
// is cancelled, rejected or completed.
appointmentSchema.index(
  { activeSlotKey: 1 },
  {
    unique: true,
    sparse: true,
  }
);


// Prevent one patient from having multiple active appointments
// with the same doctor on the same date.
appointmentSchema.index(
  { activePatientDoctorDateKey: 1 },
  {
    unique: true,
    sparse: true,
  }
);
module.exports = mongoose.model(
  'Appointment',
  appointmentSchema
);



