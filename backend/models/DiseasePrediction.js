const mongoose = require('mongoose');

const diseasePredictionSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    symptoms: {
      type: [String],
      required: true,
      default: [],
    },

    absentSymptoms: {
      type: [String],
      default: [],
    },

    severityDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    results: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    predictionData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    urgencyAssessment: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    aiExplanation: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    scoreType: {
      type: String,
      default: 'experimental_relative_model_score',
    },

    clinicallyValidated: {
      type: Boolean,
      default: false,
    },

    requiresDoctorConfirmation: {
      type: Boolean,
      default: true,
    },

    disclaimer: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

diseasePredictionSchema.index({ patient: 1, createdAt: -1 });

module.exports = mongoose.model(
  'DiseasePrediction',
  diseasePredictionSchema
);
