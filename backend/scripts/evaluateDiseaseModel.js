
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

const DATASET_PATH = path.join(
  __dirname,
  '..',
  'datasets',
  'sympscan',
  'Diseases_and_Symptoms_dataset.csv'
);

const ALPHA = 1;
const TEST_RATIO = 0.20;
const RANDOM_SEED = 42;
const SYMPTOM_LIMITS = [1, 3, 5, 10, 20];

const normalizeText = (value) =>
  String(value || '').trim().toLowerCase();

const createRandom = (seed) => {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
};

const random = createRandom(RANDOM_SEED);

const shuffle = (items) => {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
};

const loadDataset = () => {
  if (!fs.existsSync(DATASET_PATH)) {
    throw new Error(`Dataset not found: ${DATASET_PATH}`);
  }

  console.log('Reading dataset...');

  const rows = parse(
    fs.readFileSync(DATASET_PATH, 'utf8'),
    {
      columns: true,
      skip_empty_lines: true,
      bom: true,
      trim: true,
    }
  );

  if (!rows.length) {
    throw new Error('Dataset is empty.');
  }

  const headers = Object.keys(rows[0]);

  if (!headers.includes('diseases')) {
    throw new Error('Disease column not found.');
  }

  const symptoms = headers.filter(
    (header) => header !== 'diseases'
  );

  for (const row of rows) {
    for (const symptom of symptoms) {
      const value = Number(row[symptom]);

      if (value !== 0 && value !== 1) {
        throw new Error(`Invalid binary value in ${symptom}`);
      }
    }
  }

  return { rows, symptoms };
};

const stratifiedSplit = (rows) => {
  const diseaseGroups = new Map();

  for (const row of rows) {
    const disease = normalizeText(row.diseases);

    if (!disease) continue;

    if (!diseaseGroups.has(disease)) {
      diseaseGroups.set(disease, []);
    }

    diseaseGroups.get(disease).push(row);
  }

  const trainingRows = [];
  const testingRows = [];
  const classesWithoutTestRecords = [];

  for (const [disease, diseaseRows] of diseaseGroups) {
    const shuffled = shuffle(diseaseRows);

    const testCount = diseaseRows.length >= 2
      ? Math.max(
          1,
          Math.min(
            diseaseRows.length - 1,
            Math.floor(diseaseRows.length * TEST_RATIO)
          )
        )
      : 0;

    testingRows.push(...shuffled.slice(0, testCount));
    trainingRows.push(...shuffled.slice(testCount));

    if (testCount === 0) {
      classesWithoutTestRecords.push(disease);
    }
  }

  return {
    trainingRows,
    testingRows,
    totalClasses: diseaseGroups.size,
    classesWithoutTestRecords,
  };
};

// Group-based split: identical symptom patterns stay together
const groupBasedSplit = (rows, symptoms) => {
  const patternGroups = new Map();

  for (const row of rows) {
    const disease = normalizeText(row.diseases);

    const pattern = symptoms
      .map((symptom) => Number(row[symptom]))
      .join('');

    if (!patternGroups.has(pattern)) {
      patternGroups.set(pattern, []);
    }

    patternGroups.get(pattern).push({
      ...row,
      diseases: disease,
    });
  }

  const groups = shuffle([...patternGroups.values()]);

  const targetTestRecords = Math.floor(
    rows.length * TEST_RATIO
  );

  const trainingRows = [];
  const testingRows = [];

  for (const group of groups) {
    if (
      testingRows.length < targetTestRecords &&
      trainingRows.length + group.length < rows.length
    ) {
      testingRows.push(...group);
    } else {
      trainingRows.push(...group);
    }
  }

  return {
    trainingRows,
    testingRows,
    totalUniquePatterns: patternGroups.size,
  };
};


// Train Bernoulli Naive Bayes
const trainModel = (trainingRows, symptoms) => {
  const groups = new Map();

  for (const row of trainingRows) {
    const disease = normalizeText(row.diseases);

    if (!groups.has(disease)) {
      groups.set(disease, {
        recordCount: 0,
        symptomCounts: new Float64Array(symptoms.length),
      });
    }

    const group = groups.get(disease);
    group.recordCount++;

    for (let i = 0; i < symptoms.length; i++) {
      if (Number(row[symptoms[i]]) === 1) {
        group.symptomCounts[i]++;
      }
    }
  }

  const trainedClasses = [];

  for (const [disease, group] of groups) {
    const logProbAbsent = new Float64Array(symptoms.length);
    const logPresentAbsentDifference =
      new Float64Array(symptoms.length);

    const prior = group.recordCount / trainingRows.length;

    let baseLogScore = Math.log(prior);

    for (let i = 0; i < symptoms.length; i++) {
      const presentCount = group.symptomCounts[i];

      const probabilityPresent =
        (presentCount + ALPHA) /
        (group.recordCount + 2 * ALPHA);

      const probabilityAbsent =
        (group.recordCount - presentCount + ALPHA) /
        (group.recordCount + 2 * ALPHA);

      logProbAbsent[i] = Math.log(probabilityAbsent);

      logPresentAbsentDifference[i] =
        Math.log(probabilityPresent) -
        Math.log(probabilityAbsent);

      baseLogScore += logProbAbsent[i];
    }

    trainedClasses.push({
      disease,
      baseLogScore,
      logProbAbsent,
      logPresentAbsentDifference,
      priorLogScore: Math.log(prior),
    });
  }

  return trainedClasses;
};

// Full-feature prediction: 1 = present, 0 = absent
const predictFullFeatures = (row, symptoms, trainedClasses) => {
  const presentIndexes = [];

  for (let i = 0; i < symptoms.length; i++) {
    if (Number(row[symptoms[i]]) === 1) {
      presentIndexes.push(i);
    }
  }

  const scores = trainedClasses.map((group) => {
    let score = group.baseLogScore;

    for (const index of presentIndexes) {
      score += group.logPresentAbsentDifference[index];
    }

    return {
      disease: group.disease,
      logScore: score,
    };
  });

  scores.sort(
    (a, b) =>
      b.logScore - a.logScore ||
      a.disease.localeCompare(b.disease)
  );

  return scores.slice(0, 3).map((item) => item.disease);
};

// Patient-input prediction: only selected positive symptoms are known.
// All unselected/zero symptoms remain UNKNOWN, not absent.
const predictPatientInput = (row, symptoms, trainedClasses) => {
  const presentIndexes = [];

  for (let i = 0; i < symptoms.length; i++) {
    if (Number(row[symptoms[i]]) === 1) {
      presentIndexes.push(i);
    }
  }

  if (presentIndexes.length === 0) {
    return [];
  }

  const scores = trainedClasses.map((group) => {
    let score = group.priorLogScore;

    for (const index of presentIndexes) {
      score +=
        group.logProbAbsent[index] +
        group.logPresentAbsentDifference[index];
    }

    return {
      disease: group.disease,
      logScore: score,
    };
  });

  scores.sort(
    (a, b) =>
      b.logScore - a.logScore ||
      a.disease.localeCompare(b.disease)
  );

  return scores.slice(0, 3).map((item) => item.disease);
};

// Select a limited number of positive symptoms for simulation
const selectLimitedSymptoms = (row, symptoms, limit, seed) => {
  const presentSymptoms = symptoms.filter(
    (symptom) => Number(row[symptom]) === 1
  );

  const random = createRandom(seed);

  for (let i = presentSymptoms.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));

    [presentSymptoms[i], presentSymptoms[j]] =
      [presentSymptoms[j], presentSymptoms[i]];
  }

  return presentSymptoms.slice(
    0,
    Math.min(limit, presentSymptoms.length)
  );
};

// Predict using only selected symptoms
const predictLimitedPatientInput = (
  row,
  symptoms,
  trainedClasses,
  limit,
  seed
) => {
  const selectedSymptoms = new Set(
    selectLimitedSymptoms(row, symptoms, limit, seed)
  );

  if (selectedSymptoms.size === 0) return [];

  const scores = trainedClasses.map((group) => {
    let score = group.priorLogScore;

    for (let i = 0; i < symptoms.length; i++) {
      if (selectedSymptoms.has(symptoms[i])) {
        score +=
          group.logProbAbsent[i] +
          group.logPresentAbsentDifference[i];
      }
    }

    return {
      disease: group.disease,
      logScore: score,
    };
  });

  scores.sort(
    (a, b) =>
      b.logScore - a.logScore ||
      a.disease.localeCompare(b.disease)
  );

  return scores.slice(0, 3).map((item) => item.disease);
};


// Calculate evaluation metrics
const evaluate = (
  testingRows,
  symptoms,
  trainedClasses,
  predictionFunction
) => {
  const labels = trainedClasses.map((item) => item.disease);

  const stats = new Map(
    labels.map((label) => [
      label,
      { tp: 0, fp: 0, fn: 0, support: 0 },
    ])
  );

  let correctTop1 = 0;
  let correctTop3 = 0;
  let total = 0;
  let skipped = 0;

  for (const row of testingRows) {
    const actual = normalizeText(row.diseases);

    if (!stats.has(actual)) continue;

    const predictions = predictionFunction(
      row,
      symptoms,
      trainedClasses
    );

    if (!predictions.length) {
      skipped++;
      continue;
    }

    total++;

    const predictedTop1 = predictions[0];
    const actualStats = stats.get(actual);

    actualStats.support++;

    if (predictedTop1 === actual) {
      correctTop1++;
      actualStats.tp++;
    } else {
      actualStats.fn++;

      if (stats.has(predictedTop1)) {
        stats.get(predictedTop1).fp++;
      }
    }

    if (predictions.includes(actual)) {
      correctTop3++;
    }
  }

  let precisionSum = 0;
  let recallSum = 0;
  let f1Sum = 0;
  let evaluatedClasses = 0;

  for (const item of stats.values()) {
    if (item.support === 0) continue;

    const precision =
      item.tp + item.fp === 0
        ? 0
        : item.tp / (item.tp + item.fp);

    const recall = item.tp / (item.tp + item.fn);

    const f1 =
      precision + recall === 0
        ? 0
        : (2 * precision * recall) /
          (precision + recall);

    precisionSum += precision;
    recallSum += recall;
    f1Sum += f1;
    evaluatedClasses++;
  }

  const percentage = (value) =>
    total > 0
      ? Number(((value / total) * 100).toFixed(2))
      : 0;

  return {
    testingRecords: total,
    skippedRecords: skipped,
    evaluatedClasses,

    accuracy: percentage(correctTop1),

    macroPrecision: evaluatedClasses
      ? Number((precisionSum / evaluatedClasses * 100).toFixed(2))
      : 0,

    macroRecall: evaluatedClasses
      ? Number((recallSum / evaluatedClasses * 100).toFixed(2))
      : 0,

    macroF1: evaluatedClasses
      ? Number((f1Sum / evaluatedClasses * 100).toFixed(2))
      : 0,

    top3Accuracy: percentage(correctTop3),
  };
};

const main = () => {
  console.log('\n===== DPDRS ML MODEL EVALUATION =====');

  const { rows, symptoms } = loadDataset();

  console.log('Total dataset records:', rows.length);
  console.log('Total symptom features:', symptoms.length);

  const split = stratifiedSplit(rows);

  console.log('\nSplitting completed.');
  console.log('Training records:', split.trainingRows.length);
  console.log('Testing records:', split.testingRows.length);
  console.log('Disease classes:', split.totalClasses);

  if (split.classesWithoutTestRecords.length) {
    console.warn(
      'Classes without test records:',
      split.classesWithoutTestRecords
    );
  }

  console.log('\nTraining Bernoulli Naive Bayes...');

  const trainedClasses = trainModel(
    split.trainingRows,
    symptoms
  );

  console.log('Training completed.');
  console.log('Trained disease classes:', trainedClasses.length);

  console.log('\nEvaluating both input scenarios...');

  const fullMetrics = evaluate(
    split.testingRows,
    symptoms,
    trainedClasses,
    predictFullFeatures
  );

  const patientMetrics = evaluate(
    split.testingRows,
    symptoms,
    trainedClasses,
    predictPatientInput
  );

  console.log('\n===== FULL-FEATURE EVALUATION =====');
  console.table([
    { Metric: 'Accuracy', Percentage: fullMetrics.accuracy + '%' },
    { Metric: 'Macro Precision', Percentage: fullMetrics.macroPrecision + '%' },
    { Metric: 'Macro Recall', Percentage: fullMetrics.macroRecall + '%' },
    { Metric: 'Macro F1 Score', Percentage: fullMetrics.macroF1 + '%' },
    { Metric: 'Top-3 Accuracy', Percentage: fullMetrics.top3Accuracy + '%' },
  ]);

  console.log('\n===== PATIENT-INPUT EVALUATION =====');
  console.table([
    { Metric: 'Accuracy', Percentage: patientMetrics.accuracy + '%' },
    { Metric: 'Macro Precision', Percentage: patientMetrics.macroPrecision + '%' },
    { Metric: 'Macro Recall', Percentage: patientMetrics.macroRecall + '%' },
    { Metric: 'Macro F1 Score', Percentage: patientMetrics.macroF1 + '%' },
    { Metric: 'Top-3 Accuracy', Percentage: patientMetrics.top3Accuracy + '%' },
  ]);

  console.log('\n===== LIMITED SYMPTOM EVALUATION =====');

  const limitedResults = [];

  for (const limit of SYMPTOM_LIMITS) {
    const metrics = evaluate(
      split.testingRows,
      symptoms,
      trainedClasses,
      (row, availableSymptoms, classes) =>
        predictLimitedPatientInput(
          row,
          availableSymptoms,
          classes,
          limit,
          RANDOM_SEED + 1000 + limit
        )
    );

    limitedResults.push({
      'Selected Symptoms': limit,
      'Accuracy': metrics.accuracy + '%',
      'Macro Precision': metrics.macroPrecision + '%',
      'Macro Recall': metrics.macroRecall + '%',
      'Macro F1': metrics.macroF1 + '%',
      'Top-3 Accuracy': metrics.top3Accuracy + '%',
      'Test Records': metrics.testingRecords,
      'Skipped': metrics.skippedRecords,
    });
  }

  console.table(limitedResults);

  // Group-based evaluation
  console.log('\n===== GROUP-BASED EVALUATION =====');

  const groupSplit = groupBasedSplit(rows, symptoms);

  console.log('Unique symptom patterns:', groupSplit.totalUniquePatterns);
  console.log('Group-based training records:', groupSplit.trainingRows.length);
  console.log('Group-based testing records:', groupSplit.testingRows.length);

  const groupTrainedClasses = trainModel(
    groupSplit.trainingRows,
    symptoms
  );

  console.log(
    'Disease classes in training:',
    groupTrainedClasses.length
  );

  const trainingPatterns = new Set(
    groupSplit.trainingRows.map((row) =>
      symptoms.map((symptom) => Number(row[symptom])).join('')
    )
  );

  const overlappingPatterns = groupSplit.testingRows.filter((row) =>
    trainingPatterns.has(
      symptoms.map((symptom) => Number(row[symptom])).join('')
    )
  ).length;

  const trainedDiseaseNames = new Set(
    groupTrainedClasses.map((item) => item.disease)
  );

  const unrepresentedTestRecords = groupSplit.testingRows.filter(
    (row) => !trainedDiseaseNames.has(normalizeText(row.diseases))
  ).length;

  const groupMetrics = evaluate(
    groupSplit.testingRows,
    symptoms,
    groupTrainedClasses,
    predictPatientInput
  );

  console.log('\n===== GROUP-BASED PATIENT-INPUT RESULTS =====');

  console.table([
    { Metric: 'Accuracy', Percentage: groupMetrics.accuracy + '%' },
    { Metric: 'Macro Precision', Percentage: groupMetrics.macroPrecision + '%' },
    { Metric: 'Macro Recall', Percentage: groupMetrics.macroRecall + '%' },
    { Metric: 'Macro F1 Score', Percentage: groupMetrics.macroF1 + '%' },
    { Metric: 'Top-3 Accuracy', Percentage: groupMetrics.top3Accuracy + '%' },
  ]);

  console.log('\n===== GROUP SPLIT DETAILS =====');
  console.log('Training records:', groupSplit.trainingRows.length);
  console.log('Testing records:', groupSplit.testingRows.length);
  console.log('Evaluated test records:', groupMetrics.testingRecords);
  console.log('Test records with disease absent from training:', unrepresentedTestRecords);
  console.log('Skipped records with no symptoms:', groupMetrics.skippedRecords);
  console.log('Overlapping symptom patterns:', overlappingPatterns);
  console.log('Evaluated disease classes:', groupMetrics.evaluatedClasses);
    console.log('\n===== GROUP-BASED LIMITED SYMPTOM EVALUATION =====');

  const groupLimitedResults = [];

  for (const limit of SYMPTOM_LIMITS) {
    const metrics = evaluate(
      groupSplit.testingRows,
      symptoms,
      groupTrainedClasses,
      (row, availableSymptoms, classes) =>
        predictLimitedPatientInput(
          row,
          availableSymptoms,
          classes,
          limit,
          RANDOM_SEED + 1000 + limit
        )
    );

    groupLimitedResults.push({
      'Selected Symptoms': limit,
      'Accuracy': metrics.accuracy + '%',
      'Macro Precision': metrics.macroPrecision + '%',
      'Macro Recall': metrics.macroRecall + '%',
      'Macro F1': metrics.macroF1 + '%',
      'Top-3 Accuracy': metrics.top3Accuracy + '%',
      'Test Records': metrics.testingRecords,
      'Skipped': metrics.skippedRecords,
    });
  }

  console.table(groupLimitedResults);



  console.log('\n===== DATASET DETAILS =====');
  console.log('Training records:', split.trainingRows.length);
  console.log('Testing records:', split.testingRows.length);
  console.log('Full-feature evaluated records:', fullMetrics.testingRecords);
  console.log('Patient-input evaluated records:', patientMetrics.testingRecords);
  console.log('Patient-input skipped records:', patientMetrics.skippedRecords);
  console.log('Evaluated disease classes:', patientMetrics.evaluatedClasses);
  console.log('Algorithm: Bernoulli Naive Bayes');
  console.log('Smoothing Alpha:', ALPHA);
  console.log('Random seed:', RANDOM_SEED);

  console.log(
    '\nIMPORTANT: Dataset-based results only. These are not clinical validation results.'
  );

  console.log(
    'Patient-input test uses every positive symptom in each held-out row. It does not simulate a patient selecting only a small subset of their symptoms.'
  );
};

try {
  main();
} catch (error) {
  console.error('\nEvaluation failed:', error.message);
  process.exitCode = 1;
}
