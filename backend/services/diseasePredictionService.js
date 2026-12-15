
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

const DATASET_DIR = path.join(
  __dirname,
  '..',
  'datasets',
  'sympscan'
);

const DATASET_PATH = path.join(
  DATASET_DIR,
  'Diseases_and_Symptoms_dataset.csv'
);

const ALPHA = 1;

let model = null;
let symptomColumns = [];
let diseaseInformation = new Map();

const normalizeText = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

// Read a CSV file safely
const readCsvFile = (fileName) => {
  const filePath = path.join(DATASET_DIR, fileName);

  if (!fs.existsSync(filePath)) {
    console.warn(`Optional dataset file not found: ${fileName}`);
    return [];
  }

  const content = fs.readFileSync(filePath, 'utf8');

  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  });
};

// Convert dataset list/string fields into readable arrays
const parseListValue = (value) => {
  if (!value || typeof value !== 'string') {
    return [];
  }

  const text = value.trim();

  if (!text || text.toLowerCase() === 'none') {
    return [];
  }

  try {
    // Handle JSON-style lists (workout.csv)
    const parsed = JSON.parse(text);

    if (Array.isArray(parsed)) {
      return parsed
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  } catch (error) {
    // Continue with Python-style list parsing.
  }

  // Handle Python-style lists (diets.csv)
  const matches = text.matchAll(/'((?:\\.|[^'\\])*)'/g);

  return Array.from(matches)
    .map((match) => match[1].trim())
    .filter(Boolean);
};

// Load disease descriptions, precautions, diet and workouts
const loadDiseaseInformation = () => {
  const information = new Map();

  const getDisease = (name) => {
    const key = normalizeText(name);

    if (!key) return null;

    if (!information.has(key)) {
      information.set(key, {
        disease: key,
        description: null,
        precautions: [],
        dietSuggestions: [],
        workoutSuggestions: [],
      });
    }

    return information.get(key);
  };

  // Disease descriptions
  for (const row of readCsvFile('description.csv')) {
    const item = getDisease(row.Disease);

    if (item) {
      item.description = row.Description || null;
    }
  }

  // Precautions
  for (const row of readCsvFile('precautions.csv')) {
    const item = getDisease(row.Disease);

    if (item) {
      item.precautions = [
        row.Precaution_1,
        row.Precaution_2,
        row.Precaution_3,
        row.Precaution_4,
      ].filter(
        (value) =>
          value &&
          value.trim() &&
          value.trim().toLowerCase() !== 'none'
      );
    }
  }

  // Diet suggestions
  for (const row of readCsvFile('diets.csv')) {
    const item = getDisease(row.Disease);

    if (item) {
      item.dietSuggestions = parseListValue(row.Diet);
    }
  }

  // Workout suggestions
  for (const row of readCsvFile('workout.csv')) {
    const item = getDisease(row.Disease);

    if (item) {
      item.workoutSuggestions = parseListValue(row.Workouts);
    }
  }

  diseaseInformation = information;

  console.log('Disease information datasets loaded.');
  console.log('Disease information entries:', information.size);
};

// Train Bernoulli Naive Bayes model
const trainModel = () => {
  if (!fs.existsSync(DATASET_PATH)) {
    throw new Error(`Dataset not found: ${DATASET_PATH}`);
  }

  console.log('Loading disease dataset for ML training...');

  const csvContent = fs.readFileSync(DATASET_PATH, 'utf8');

  const rows = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  });

  if (!rows.length) {
    throw new Error('Disease dataset is empty.');
  }

  const headers = Object.keys(rows[0]);

  if (!headers.includes('diseases')) {
    throw new Error('Dataset does not contain diseases column.');
  }

  symptomColumns = headers.filter(
    (header) => header !== 'diseases'
  );

  const diseaseGroups = new Map();

  for (const row of rows) {
    const disease = normalizeText(row.diseases);

    if (!disease) continue;

    if (!diseaseGroups.has(disease)) {
      diseaseGroups.set(disease, {
        disease,
        recordCount: 0,
        symptomCounts: {},
      });
    }

    const group = diseaseGroups.get(disease);
    group.recordCount++;

    for (const symptom of symptomColumns) {
      const value = Number(row[symptom]);

      if (value !== 0 && value !== 1) {
        throw new Error(
          `Invalid binary value in symptom: ${symptom}`
        );
      }

      if (value === 1) {
        group.symptomCounts[symptom] =
          (group.symptomCounts[symptom] || 0) + 1;
      }
    }
  }

  model = {
    algorithm: 'Bernoulli Naive Bayes',
    trainingRecords: rows.length,
    totalDiseases: diseaseGroups.size,
    totalSymptoms: symptomColumns.length,
    alpha: ALPHA,
    diseaseGroups,
  };

  // Load supporting disease information
  loadDiseaseInformation();

  console.log('Bernoulli Naive Bayes model trained successfully.');
  console.log('Training records:', rows.length);
  console.log('Disease classes:', diseaseGroups.size);
  console.log('Symptom features:', symptomColumns.length);

  return getModelInfo();
};

// Load model once
const loadDiseaseDataset = () => {
  if (!model) {
    return trainModel();
  }

  return getModelInfo();
};

// Model information
const getModelInfo = () => ({
  algorithm: model.algorithm,
  trainingRecords: model.trainingRecords,
  totalDiseases: model.totalDiseases,
  totalSymptoms: model.totalSymptoms,
  smoothing: model.alpha,
  clinicallyValidated: false,
});

// Available symptoms
const getAvailableSymptoms = () => {
  loadDiseaseDataset();
  return symptomColumns;
};

// Convert log scores into relative model percentages
const normalizeLogScores = (scores) => {
  const maxScore = Math.max(
    ...scores.map((item) => item.logScore)
  );

  const probabilities = scores.map((item) => ({
    disease: item.disease,
    rawScore: Math.exp(item.logScore - maxScore),
  }));

  const total = probabilities.reduce(
    (sum, item) => sum + item.rawScore,
    0
  );

  return probabilities.map((item) => ({
    disease: item.disease,
    modelScore: Number(
      ((item.rawScore / total) * 100).toFixed(2)
    ),
  }));
};

// Get supporting information for a predicted disease
const getDiseaseDetails = (disease) => {
  const item = diseaseInformation.get(
    normalizeText(disease)
  );

  if (!item) {
    return {
      description: null,
      causes: [],
      riskFactors: [],
      precautions: [],
      dietSuggestions: [],
      workoutSuggestions: [],
      dataAvailability: {
        description: false,
        causes: false,
        riskFactors: false,
        precautions: false,
        diet: false,
        workouts: false,
      },
    };
  }

  return {
    description: item.description,

    // These fields are not available in the supplied
    // supporting datasets. Do not invent their values.
    causes: [],
    riskFactors: [],

    precautions: item.precautions,
    dietSuggestions: item.dietSuggestions,
    workoutSuggestions: item.workoutSuggestions,

    dataAvailability: {
      description: Boolean(item.description),
      causes: false,
      riskFactors: false,
      precautions: item.precautions.length > 0,
      diet: item.dietSuggestions.length > 0,
      workouts: item.workoutSuggestions.length > 0,
    },
  };
};
// Assess urgency separately from disease prediction

const assessUrgency = (selectedSymptoms, severityDetails = {}) => {
  const {
    symptomSeverity,
    symptomDuration,
    symptomWorsening,
    emergencyWarningStatus,
    emergencyWarningSigns = [],
  } = severityDetails;

  // Emergency warning signs take priority over all other details.
  if (
    emergencyWarningStatus === 'Yes' &&
    Array.isArray(emergencyWarningSigns) &&
    emergencyWarningSigns.length > 0
  ) {
    return {
      status: 'emergency',
      level: 'Emergency Help Needed',
      message:
        'You reported an emergency warning sign. Seek emergency medical help immediately. Contact your local emergency service or go to the nearest emergency department.',
      warningSigns: emergencyWarningSigns,
    };
  }

  // Uncertain emergency warning status
  if (emergencyWarningStatus === 'Not Sure') {
    return {
      status: 'not_assessed',
      level: 'Not Assessed',
      message:
        'You are unsure about emergency warning signs. If you may be experiencing a serious warning sign, seek immediate medical help.',
    };
  }

  // Missing or incomplete information
  if (
    emergencyWarningStatus !== 'No' ||
    !Number.isInteger(symptomSeverity) ||
    symptomSeverity < 1 ||
    symptomSeverity > 10 ||
    typeof symptomDuration !== 'string' ||
    symptomDuration.trim() === '' ||
    !['Yes', 'No', 'Not Sure'].includes(symptomWorsening)
  ) {
    return {
      status: 'not_assessed',
      level: 'Not Assessed',
      message:
        'There is not enough information to provide urgency guidance. Please provide your symptom details and consult a qualified doctor.',
    };
  }

  // Uncertain worsening status
  if (symptomWorsening === 'Not Sure') {
    return {
      status: 'not_assessed',
      level: 'Not Assessed',
      message:
        'Symptom progression is unclear. Consult a qualified doctor for an appropriate assessment.',
    };
  }

  // Symptoms are severe or worsening
  if (symptomSeverity >= 7 || symptomWorsening === 'Yes') {
    return {
      status: 'prompt_review',
      level: 'Prompt Medical Review',
      message:
        'Your reported symptoms may need prompt medical attention. Contact a qualified doctor as soon as possible. If symptoms become severe or an emergency warning sign develops, seek emergency help.',
    };
  }

  // Moderate severity
  if (symptomSeverity >= 4) {
    return {
      status: 'prompt_review',
      level: 'Medical Review Recommended',
      message:
        'Arrange a medical consultation to discuss your symptoms. This guidance does not rule out a serious condition.',
    };
  }

  // Lower reported severity does not mean there is no medical risk.
  return {
    status: 'routine_review',
    level: 'Routine Doctor Consultation',
    message:
      'No emergency warning signs were reported. This does not mean that your symptoms are harmless. Arrange a routine consultation with a qualified doctor, and seek help sooner if symptoms worsen.',
  };
};

// Prediction using observed present and absent symptoms
const predictDiseases = (
  selectedSymptoms,
  absentSymptoms = [],
  severityDetails = {}
) => { 
  loadDiseaseDataset();

  if (!Array.isArray(selectedSymptoms)) {
    throw new Error('Symptoms must be provided as an array.');
  }

  if (!Array.isArray(absentSymptoms)) {
    throw new Error('Absent symptoms must be an array.');
  }

  const present = [
    ...new Set(
      selectedSymptoms.map(normalizeText).filter(Boolean)
    ),
  ];

  const absent = [
    ...new Set(
      absentSymptoms.map(normalizeText).filter(Boolean)
    ),
  ];

  if (!present.length && !absent.length) {
    throw new Error('Please provide symptom information.');
  }

  const available = new Set(
    symptomColumns.map(normalizeText)
  );

  const invalidSymptoms = [
    ...present,
    ...absent,
  ].filter((symptom) => !available.has(symptom));

  if (invalidSymptoms.length) {
    throw new Error(
      `Unknown symptoms: ${invalidSymptoms.join(', ')}`
    );
  }

  const overlap = present.filter(
    (symptom) => absent.includes(symptom)
  );

  if (overlap.length) {
    throw new Error(
      `Symptoms cannot be both present and absent: ${overlap.join(', ')}`
    );
  }

  const logScores = [];

  for (const group of model.diseaseGroups.values()) {
    const prior =
      group.recordCount / model.trainingRecords;

    let logScore = Math.log(prior);

    const symptomEvidence = [];

    // Present symptom evidence
    for (const symptom of present) {
      const presentCount =
        group.symptomCounts[symptom] || 0;

      const probability =
        (presentCount + ALPHA) /
        (group.recordCount + 2 * ALPHA);

      logScore += Math.log(probability);

      symptomEvidence.push({
        symptom,
        patientStatus: 'present',
        datasetSupportPercent: Number(
          ((presentCount / group.recordCount) * 100).toFixed(1)
        ),
      });
    }

    // Absent symptom evidence
    for (const symptom of absent) {
      const presentCount =
        group.symptomCounts[symptom] || 0;

      const probabilityAbsent =
        (group.recordCount - presentCount + ALPHA) /
        (group.recordCount + 2 * ALPHA);

      logScore += Math.log(probabilityAbsent);

      symptomEvidence.push({
        symptom,
        patientStatus: 'absent',
        datasetSupportPercent: Number(
          (((group.recordCount - presentCount) /
            group.recordCount) * 100).toFixed(1)
        ),
      });
    }

    logScores.push({
      disease: group.disease,
      logScore,
      symptomEvidence,
    });
  }

  const normalized = normalizeLogScores(logScores);

  const scoreMap = new Map(
    normalized.map((item) => [
      item.disease,
      item.modelScore,
    ])
  );

  const results = logScores
    .map((item) => {
      const details = getDiseaseDetails(item.disease);

      return {
        disease: item.disease,

        // Relative score among the model's disease classes.
        // Not a clinically validated disease probability.
        modelScore: scoreMap.get(item.disease),

        matchedSymptoms: present.length,
        absentSymptomsConsidered: absent.length,

        symptomEvidence: item.symptomEvidence,

        ...details,
      };
    })
    .sort(
      (a, b) =>
        b.modelScore - a.modelScore ||
        a.disease.localeCompare(b.disease)
    )
    .slice(0, 3);

  return {
    success: true,

    selectedSymptoms: present,
    absentSymptoms: absent,

    totalSelectedSymptoms: present.length,
    totalAbsentSymptoms: absent.length,

    algorithm: model.algorithm,

    results,

    scoreType: 'experimental_relative_model_score',
    scoreLabel: 'Relative ML Model Score (%)',

    clinicallyValidated: false,
    requiresDoctorConfirmation: true,


// Urgency guidance is calculated separately from ML scores.
   
    urgencyAssessment: assessUrgency(present, severityDetails),

    aiExplanationContext: {
      purpose:
        'Explain the ML prediction using only the supplied disease information and symptom evidence.',
      doNotClaimDiagnosis: true,
      doNotTreatModelScoreAsClinicalProbability: true,
      doNotInventMissingMedicalInformation: true,
    },

    disclaimer:
      'These are experimental relative ML model scores based on dataset patterns. They are not clinically validated probabilities or a medical diagnosis. Results may be incorrect or incomplete. Consult a qualified doctor and undergo a physical medical examination for confirmation. Do not start, stop, or change medication based on these results.',
  };
};

module.exports = {
  loadDiseaseDataset,
  getAvailableSymptoms,
  predictDiseases,
  getModelInfo,
};
