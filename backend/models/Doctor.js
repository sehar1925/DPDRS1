const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    fullName: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
    },
    specialization: {
      type: String,
      default: 'General Physician',
    },
    degrees: {
      type: [String],
      default: [],
    },
    licenseNumber: {
      type: String,
      unique: true,
      sparse: true,
    },
    licenseDocument: {
      type: String,
      default: '',
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected', 'suspended'],
      default: 'pending',
    },
    yearsOfExperience: {
      type: Number,
      default: 0,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other'],
    },
    consultationFee: {
      type: Number,
      default: 0,
    },
    rating: {
      type: Number,
      default: 0,
    },
    totalReviews: {
      type: Number,
      default: 0,
    },
   
    clinicAddress: {
  type: String,
  default: '',
},
    clinicCity: {
  type: String,
  trim: true,
  default: '',
  index: true,
},
    location: {
        type: new mongoose.Schema(
          {
            type: {
              type: String,
              enum: ['Point'],
              required: true,
            },
            coordinates: {
              type: [Number], // [longitude, latitude]
              required: true,
            },
          },
          { _id: false }
        ),
        default: undefined,
      },
    availability: {
      workingDays: {
        type: [String],
        default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      },
      consultationHours: {
        start: { type: String, default: '09:00' },
        end: { type: String, default: '17:00' },
      },
      slotDuration: {
        type: Number,
        default: 30,
      },
    },
    consultationMode: {
      online: { type: Boolean, default: true },
      inPerson: { type: Boolean, default: true },
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

doctorSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('Doctor', doctorSchema);