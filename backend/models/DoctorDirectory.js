
const mongoose = require('mongoose');

const doctorDirectorySchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    designation: {
      type: String,
      default: '',
      trim: true,
    },

    specialization: {
      type: String,
      required: true,
      trim: true,
    },

    clinicAddress: {
      type: String,
      default: '',
      trim: true,
    },

    clinicCity: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },

    consultationFee: {
      type: Number,
      default: null,
    },

    source: {
      type: String,
      default: 'Kaggle Doctors in Pakistan',
    },

    verificationStatus: {
      type: String,
      enum: ['unverified', 'verified'],
      default: 'unverified',
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model(
  'DoctorDirectory',
  doctorDirectorySchema
);
