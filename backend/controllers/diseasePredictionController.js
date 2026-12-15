const {
  loadDiseaseDataset,
  getAvailableSymptoms,
  predictDiseases,
} = require('../services/diseasePredictionService');

const {
  generateDiseaseExplanation,
} = require('../services/aiService');

const DiseasePrediction = require('../models/DiseasePrediction');
const logActivity = require('../utils/logActivity');

const EMERGENCY_WARNING_SIGNS = [
  'Severe difficulty breathing',
  'Chest pain or pressure',
  'Unconsciousness or not responding',
  'Sudden face drooping, one-sided weakness, or speech difficulty',
  'Severe or uncontrolled bleeding',
  'Severe allergic reaction with tongue/throat swelling or breathing difficulty',
  'Seizure that does not stop or normal waking does not happen',
];
// ==========================================
// GET AVAILABLE SYMPTOMS
// ==========================================

const getSymptoms = (req, res) => {
  try {
    loadDiseaseDataset();

    const symptoms = getAvailableSymptoms();

    return res.status(200).json({
      success: true,
      totalSymptoms: symptoms.length,
      symptoms,
    });
  } catch (error) {
    console.error('Get Symptoms Error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to load symptoms.',
    });
  }
};

// ==========================================
// DISEASE PREDICTION + HISTORY SAVE
// ==========================================

const predictDisease = async (req, res) => {
  try {
    loadDiseaseDataset();

    const {
      symptoms,
      absentSymptoms = [],
      severityDetails = {},
      disclaimerAccepted,
    } = req.body;

    // Validate severity details
    if (
      !severityDetails ||
      typeof severityDetails !== 'object' ||
      Array.isArray(severityDetails)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid symptom severity details.',
      });
    }

    // Validate symptom severity
    if (
      severityDetails.symptomSeverity !== null &&
      severityDetails.symptomSeverity !== undefined &&
      (
        !Number.isInteger(severityDetails.symptomSeverity) ||
        severityDetails.symptomSeverity < 1 ||
        severityDetails.symptomSeverity > 10
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Symptom severity must be a number between 1 and 10.',
      });
    }

    // Validate symptom duration
    if (
      severityDetails.symptomDuration !== undefined &&
      (
        typeof severityDetails.symptomDuration !== 'string' ||
        severityDetails.symptomDuration.length > 100
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Symptom duration must be valid text of up to 100 characters.',
      });
    }

    // Validate symptom worsening status
    if (
      severityDetails.symptomWorsening !== undefined &&
      !['Yes', 'No', 'Not Sure'].includes(
        severityDetails.symptomWorsening
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid symptom worsening status.',
      });
    }
    // Validate emergency warning status
if (
  severityDetails.emergencyWarningStatus !== undefined &&
  !['Yes', 'No', 'Not Sure'].includes(
    severityDetails.emergencyWarningStatus
  )
) {
  return res.status(400).json({
    success: false,
    message: 'Invalid emergency warning status.',
  });
}

// Validate emergency warning signs
if (
  severityDetails.emergencyWarningSigns !== undefined
) {
  if (
    !Array.isArray(severityDetails.emergencyWarningSigns) ||
    severityDetails.emergencyWarningSigns.length > 7
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid emergency warning signs.',
    });
  }

  const invalidSigns = severityDetails.emergencyWarningSigns.some(
    (sign) => !EMERGENCY_WARNING_SIGNS.includes(sign)
  );

  if (invalidSigns) {
    return res.status(400).json({
      success: false,
      message: 'One or more emergency warning signs are invalid.',
    });
  }
}

// Require at least one sign when user reports Yes
if (
  severityDetails.emergencyWarningStatus === 'Yes' &&
  (
    !Array.isArray(severityDetails.emergencyWarningSigns) ||
    severityDetails.emergencyWarningSigns.length === 0
  )
) {
  return res.status(400).json({
    success: false,
    message: 'Please select the emergency warning sign you are experiencing.',
  });
}

// Do not accept selected signs when user reports No
if (
  severityDetails.emergencyWarningStatus === 'No' &&
  Array.isArray(severityDetails.emergencyWarningSigns) &&
  severityDetails.emergencyWarningSigns.length > 0
) {
  return res.status(400).json({
    success: false,
    message: 'Emergency warning signs must be empty when status is No.',
  });
}

    // Validate present symptoms
    if (!Array.isArray(symptoms) || symptoms.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one symptom.',
      });
    }

    // Validate absent symptoms
    if (!Array.isArray(absentSymptoms)) {
      return res.status(400).json({
        success: false,
        message: 'Absent symptoms must be provided as an array.',
      });
    }

    // Limit symptom input
    if (symptoms.length > 20 || absentSymptoms.length > 20) {
      return res.status(400).json({
        success: false,
        message: 'You can provide up to 20 present and 20 absent symptoms.',
      });
    }

    // Require disclaimer acceptance
    if (disclaimerAccepted !== true) {
      return res.status(400).json({
        success: false,
        message: 'Please acknowledge the medical disclaimer before continuing.',
        requiresDisclaimerAcceptance: true,
      });
    }

    // ======================================
    // STEP 1: RUN ML PREDICTION
    // ======================================

    const result = predictDiseases(
      symptoms,
      absentSymptoms,
      severityDetails
    );

    // ======================================
    // STEP 2: GENERATE AI EXPLANATION
    // ======================================

    let aiExplanation = {
      available: false,
      provider: null,
      model: null,
      text: null,
      message:
        'AI explanation is currently unavailable. ML prediction results are still available.',
    };

    try {
      const explanation = await generateDiseaseExplanation(result);

      aiExplanation = {
        available: true,
        provider: explanation.provider,
        model: explanation.model,
        text: explanation.text,
        message: 'AI explanation generated successfully.',
      };
    } catch (aiError) {
      // AI failure must not stop ML prediction.
      console.error(
        'AI Explanation Error:',
        aiError.message
      );
    }

    // ======================================
    // STEP 3: PREPARE RESPONSE
    // ======================================

    const disclaimer =
      'This is an experimental ML model estimate, not a medical diagnosis or clinically validated probability. Results may be incorrect. Consult a qualified doctor and undergo a physical medical examination for confirmation. Do not start, stop, or change medication based on this result.';

    const predictionResponse = {
      ...result,

      aiExplanation,

      scoreType: 'experimental_relative_model_score',
      scoreLabel: 'Relative ML Model Score (%)',

      clinicallyValidated: false,
      requiresDoctorConfirmation: true,

      doctorConfirmationMessage:
        'A qualified doctor must assess the patient physically to confirm the possible condition.',

      disclaimer,
    };

    // ======================================
    // STEP 4: SAVE PATIENT PREDICTION HISTORY
    // ======================================

    const savedPrediction = await DiseasePrediction.create({
      patient: req.user._id,

      symptoms,
      absentSymptoms,
      severityDetails,

      results: Array.isArray(result.results)
        ? result.results
        : [],

      predictionData: predictionResponse,

      urgencyAssessment:
        result.urgencyAssessment ||
        result.urgency ||
        {},

      aiExplanation,

      scoreType: 'experimental_relative_model_score',

      clinicallyValidated: false,
      requiresDoctorConfirmation: true,

      disclaimer,
    });
    await logActivity(
      req.user._id,
      `created_disease_prediction: ${savedPrediction._id}`,
      'Disease Predictions'
    );

    console.log(
      'Disease Prediction History Saved:',
      savedPrediction._id.toString()
    );

    // ======================================
    // STEP 5: RETURN RESPONSE
    // ======================================

    return res.status(200).json({
      ...predictionResponse,

      predictionId: savedPrediction._id,
      historySaved: true,
    });

  } catch (error) {
    console.error(
      'Disease Prediction Error:',
      error.message
    );

    return res.status(500).json({
      success: false,
      message: error.message || 'Disease prediction failed.',
    });
  }
};
// ==========================================
// GET LOGGED-IN PATIENT PREDICTION HISTORY
// ==========================================

const getMyPredictionHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(req.query.limit) || 10)
    );

    const skip = (page - 1) * limit;

    const [predictions, total] = await Promise.all([
      DiseasePrediction.find({
        patient: req.user._id,
      })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      DiseasePrediction.countDocuments({
        patient: req.user._id,
      }),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      predictions,
    });
  } catch (error) {
    console.error('Prediction History Error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to load prediction history.',
    });
  }
};

module.exports = {
  getSymptoms,
  predictDisease,
  getMyPredictionHistory,
};
