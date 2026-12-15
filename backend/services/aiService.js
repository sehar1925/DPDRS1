
const { GoogleGenAI } = require('@google/genai');

// Gemini client
const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    })
  : null;

// AI configuration
const GEMINI_MODEL =
  process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const GROQ_MODEL =
  process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

const GROQ_FALLBACK_MODEL =
  process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-20b';

// ==========================================
// GEMINI AI REQUEST
// ==========================================

const callGemini = async (prompt) => {
  if (!gemini) {
    throw new Error('Gemini API key is not configured.');
  }

  const response = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
  });

  if (!response.text) {
    throw new Error('Gemini returned an empty response.');
  }

  return {
    provider: 'Gemini',
    model: GEMINI_MODEL,
    text: response.text,
  };
};

// ==========================================
// GROQ AI REQUEST
// ==========================================

const callGroq = async (prompt, model) => {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('Groq API key is not configured.');
  }

  const response = await fetch(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_completion_tokens: 2048,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Groq error ${response.status}: ${
        data.error?.message || 'Request failed'
      }`
    );
  }

  const text = data.choices?.[0]?.message?.content;

  if (!text) {
    throw new Error('Groq returned an empty response.');
  }

  return {
    provider: 'Groq',
    model,
    text,
  };
};

// ==========================================
// AUTOMATIC AI FALLBACK
// ==========================================

const generateAIResponse = async (prompt) => {
  const errors = [];

  // 1. Try Gemini
  try {
    console.log('Trying primary AI: Gemini');

    const result = await callGemini(prompt);

    console.log('AI response received from Gemini');

    return {
      success: true,
      ...result,
    };
  } catch (error) {
    console.error('Gemini failed:', error.message);
    errors.push(`Gemini: ${error.message}`);
  }

  // 2. Try Groq primary backup
  try {
    console.log('Trying backup AI: Groq 120B');

    const result = await callGroq(prompt, GROQ_MODEL);

    console.log('AI response received from Groq 120B');

    return {
      success: true,
      ...result,
    };
  } catch (error) {
    console.error('Groq 120B failed:', error.message);
    errors.push(`Groq 120B: ${error.message}`);
  }

  // 3. Try Groq secondary backup
  try {
    console.log('Trying secondary backup: Groq 20B');

    const result = await callGroq(
      prompt,
      GROQ_FALLBACK_MODEL
    );

    console.log('AI response received from Groq 20B');

    return {
      success: true,
      ...result,
    };
  } catch (error) {
    console.error('Groq 20B failed:', error.message);
    errors.push(`Groq 20B: ${error.message}`);
  }

  // 4. All providers failed
  const finalError = new Error(
    'All AI providers are currently unavailable. Please try again later.'
  );

  finalError.details = errors;

  throw finalError;
};


// ==========================================
// DPDRS DISEASE PREDICTION EXPLANATION
// ==========================================

const generateDiseaseExplanation = async (predictionResult) => {
  if (
    !predictionResult ||
    !Array.isArray(predictionResult.results) ||
    predictionResult.results.length === 0
  ) {
    throw new Error('Valid ML prediction results are required.');
  }

  // Send only the information needed for explanation.
  const safeResults = predictionResult.results.slice(0, 3).map((item) => ({
    disease: item.disease,
    modelScore: item.modelScore,
    description: item.description,
    symptomEvidence: item.symptomEvidence,
    matchedSymptoms: item.matchedSymptoms,
    absentSymptomsConsidered: item.absentSymptomsConsidered,
    precautions: item.precautions,
    dietSuggestions: item.dietSuggestions,
    workoutSuggestions: item.workoutSuggestions,
    dataAvailability: item.dataAvailability,
  }));

  const context = {
    selectedSymptoms: predictionResult.selectedSymptoms,
    absentSymptoms: predictionResult.absentSymptoms,
    scoreLabel: predictionResult.scoreLabel,
    scoreType: predictionResult.scoreType,
    clinicallyValidated: false,
    results: safeResults,
  };

  
  
const prompt = `
You are DPDRS, a patient-friendly AI explanation assistant.

Explain the experimental ML prediction results in very simple,
easy-to-understand English.

STRICT RULES:
1. Use simple everyday English and short sentences.
2. Keep the complete explanation around 80-100 words.
3. Show only the top 3 conditions provided in the input.
4. Keep disease names, their order, and model scores exactly unchanged.
5. Call scores "Relative ML Scores", never probabilities.
6. Explain that scores show how closely symptoms match the model's data.
7. Do not diagnose or confirm any disease.
8. Use only information supplied in the input.
9. Do not invent missing causes, risk factors, precautions,
   diet suggestions, or workout suggestions.
10. If information is unavailable, simply say "Not available in the dataset."
11. Keep dataset statistics and symptom percentages short.
12. Explain that symptom percentages describe the dataset,
    NOT the patient's chance of having a disease.
13. Give only 1-2 short diet suggestions and 1-2 workout suggestions
    for each condition, if available.
14. Give only the most important precautions, if available.
15. Do not recommend starting, stopping, or changing medicines.
16. Always advise consulting a qualified doctor.

Use these headings:

### 1. Your Results
Briefly explain the results and list the top 3 conditions
with their exact relative ML scores.

### 2. What Your Symptoms Mean
Briefly mention the supplied matching symptoms and their
dataset percentages, if available.

### 3. Helpful Information
For each condition, briefly mention:
- Description
- Causes or risk factors (if available)
- Precautions
- Diet suggestions
- Workout suggestions

Keep each point to one short sentence.

### 4. Important Note
Explain that this is an ai prediction.
Scores are not disease probabilities or a diagnosis.
Ask the patient to consult a qualified doctor.

Avoid long paragraphs, technical terms, repetition,
and unnecessary details.

ML PREDICTION DATA:
${JSON.stringify(context, null, 2)}
`;



  return generateAIResponse(prompt);
};

module.exports = {
  generateAIResponse,
  generateDiseaseExplanation,
};
