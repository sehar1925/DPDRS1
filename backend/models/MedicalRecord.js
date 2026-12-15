
const mongoose = require('mongoose');

// ==========================================
// 1. VITALS SUB-SCHEMA
// ==========================================

const vitalsSchema = new mongoose.Schema(
  {
    systolic: {
      type: Number,
      min: 1,
      max: 300,
    },

    diastolic: {
      type: Number,
      min: 1,
      max: 200,
    },

    // Blood Sugar Level
    sugarLevel: {
      type: Number,
    },

    // Body Temperature
    temperature: {
      type: Number,
    },

    temperatureUnit: {
      type: String,
      enum: ['C', 'F'],
      default: 'C',
    },
  },
  { _id: false }
);

// ==========================================
// 2. MEDICATION SUB-SCHEMA
// ==========================================

const medicationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
    },

    dosage: {
      type: String,
      trim: true,
    },

    frequency: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

// ==========================================
// 3. HEALTH PROFILE SUB-SCHEMA
// ==========================================

const healthProfileSchema = new mongoose.Schema(
  {
    existingConditions: {
      type: [String],
      default: [],
    },

    allergies: {
      type: [String],
      default: [],
    },

    currentMedications: {
      type: [String],
      default: [],
    },

    additionalNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
  },
  { _id: false }
);

// ==========================================
// 4. MEDICAL RECORD SCHEMA
// ==========================================

const medicalRecordSchema = new mongoose.Schema(
  {
    // Patient who owns this record
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Type of medical record
    recordType: {
      type: String,
      required: true,
      enum: [
        'health_profile',
        'condition',
        'allergy',
        'medication',
        'diagnosis',
        'vital',
        'report',
        'care_note',
      ],
    },

    // Record title
    title: {
      type: String,
      required: [true, 'Record title is required'],
      trim: true,
      minlength: [2, 'Title must contain at least 2 characters'],
      maxlength: [150, 'Title cannot exceed 150 characters'],
    },

    // Additional information
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      default: '',
    },

    // Patient blood group
    bloodGroup: {
      type: String,
      enum: [
        'A+', 'A-', 'B+', 'B-',
        'AB+', 'AB-', 'O+', 'O-',
      ],
    },

    // Weight in kilograms (no range restriction)
    weightKg: {
      type: Number,
    },

    // Height in centimeters
    heightCm: {
      type: Number,
      min: 20,
      max: 300,
    },

    // Vital measurements
    vitals: {
      type: vitalsSchema,
      default: undefined,
    },

    // Health profile information
    healthProfile: {
      type: healthProfileSchema,
      default: undefined,
    },

    // Medication information
    medication: {
      type: medicationSchema,
      default: undefined,
    },

    // Uploaded report information
  report: {
  fileName: {
    type: String,
    trim: true,
  },
  fileUrl: {
    type: String,
    trim: true,
  },
  fileType: {
    type: String,
    trim: true,
  },
},

    // Date of medical record
    recordDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// 5. EXPORT MODEL
// ==========================================

const MedicalRecord = mongoose.model(
  'MedicalRecord',
  medicalRecordSchema
);

module.exports = MedicalRecord;
