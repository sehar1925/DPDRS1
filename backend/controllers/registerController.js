
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const MedicalRecord = require('../models/MedicalRecord');

const generateToken = require('../utils/generateToken');
const logActivity = require('../utils/logActivity');

// ==========================================
// PART 1: HELPER FUNCTIONS
// ==========================================

const normalizePhone = (phone) => {
  if (phone === undefined || phone === null) {
    return '';
  }

  return String(phone).trim();
};

const normalizeList = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item).trim())
      .filter((item) => item && item.toLowerCase() !== 'none');
  }

  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  if (value.trim().toLowerCase() === 'none') {
    return [];
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item && item.toLowerCase() !== 'none');
};

const getOptionalNumber = (value) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : NaN;
};

const calculateAge = (dateOfBirth) => {
  const today = new Date();

  let age = today.getFullYear() - dateOfBirth.getFullYear();

  const monthDifference = today.getMonth() - dateOfBirth.getMonth();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 &&
      today.getDate() < dateOfBirth.getDate())
  ) {
    age--;
  }

  return age;
};

// ==========================================
// PART 2: REGISTRATION VALIDATION
// ==========================================

const validateRegistration = ({
  fullName,
  email,
  phone,
  password,
  confirmPassword,
  address,
  city,
  role,
  dateOfBirth,
  gender,
}) => {
  const errors = {};

  // Full Name
  if (typeof fullName !== 'string' || !fullName.trim()) {
    errors.fullName = 'Full name is required';
  } else if (fullName.trim().length < 3) {
    errors.fullName = 'Full name must be at least 3 characters';
  } else if (fullName.trim().length > 100) {
    errors.fullName = 'Full name cannot exceed 100 characters';
  }

  // Email
  if (typeof email !== 'string' || !email.trim()) {
    errors.email = 'Email is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = 'Please enter a valid email address';
  }

  // Phone
  const normalizedPhone = normalizePhone(phone);

  if (!normalizedPhone) {
    errors.phone = 'Phone number is required';
  } else if (!/^\+?[0-9\s()-]{7,20}$/.test(normalizedPhone)) {
    errors.phone = 'Please enter a valid phone number';
  } else {
    const digitCount = normalizedPhone.replace(/\D/g, '').length;

    if (digitCount < 7 || digitCount > 15) {
      errors.phone = 'Phone number must contain 7 to 15 digits';
    }
  }

  // Password
  if (typeof password !== 'string' || !password) {
    errors.password = 'Password is required';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters';
  } else if (password.length > 128) {
    errors.password = 'Password cannot exceed 128 characters';
  }

  // Confirm Password
  if (typeof confirmPassword !== 'string' || !confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  // Address
  if (typeof address !== 'string' || !address.trim()) {
    errors.address = 'Address is required';
  } else if (address.trim().length < 5) {
    errors.address = 'Please enter a complete address';
  }

  // City
  if (typeof city !== 'string' || !city.trim()) {
    errors.city = 'City is required';
  }

  // Role
  if (!['patient', 'doctor'].includes(role)) {
    errors.role = 'Please select Patient or Doctor';
  }

  // Date of Birth (optional)
  if (dateOfBirth) {
    const dob = new Date(dateOfBirth);

    if (Number.isNaN(dob.getTime())) {
      errors.dateOfBirth = 'Please enter a valid date of birth';
    } else if (dob > new Date()) {
      errors.dateOfBirth = 'Date of birth cannot be in the future';
    }
  }

  // Gender (optional)
  if (gender && !['Male', 'Female', 'Other'].includes(gender)) {
    errors.gender = 'Please select a valid gender';
  }

  return errors;
};

// ==========================================
// PART 3: REGISTER USER
// POST /api/auth/register
// ==========================================

const registerUser = async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      confirmPassword,
      address,
      city,
      role,
      dateOfBirth,
      gender,
    } = req.body || {};

    // Support different phone field names
    const phone = normalizePhone(
      req.body?.phone ??
      req.body?.phoneNumber ??
      req.body?.mobileNumber
    );

    // Validate registration
    const errors = validateRegistration({
      fullName,
      email,
      phone,
      password,
      confirmPassword,
      address,
      city,
      role,
      dateOfBirth,
      gender,
    });

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields',
        errors,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check duplicate email
    const userExists = await User.findOne({
      email: normalizedEmail,
    });

    if (userExists) {
      return res.status(409).json({
        success: false,
        message: 'This email is already registered',
        errors: {
          email: 'This email is already registered',
        },
      });
    }

    // Check duplicate phone
    const phoneExists = await User.findOne({
      phone,
    });

    if (phoneExists) {
      return res.status(409).json({
        success: false,
        message: 'This phone number is already registered',
        errors: {
          phone: 'This phone number is already registered',
        },
      });
    }

    // Prepare optional DOB
    const dob = dateOfBirth ? new Date(dateOfBirth) : null;

    const age = dob ? calculateAge(dob) : undefined;

    // Create user
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone,
      password,
      address: address.trim(),
      city: city.trim(),
      role,

      ...(dob ? { dateOfBirth: dob, age } : {}),
      ...(gender ? { gender } : {}),

      patientOnboardingCompleted: false,
      isEmailVerified: false,

      accountStatus:
        role === 'doctor' ? 'pending_review' : 'active',
    });

    // Log activity
    await logActivity(
      user._id,
      'register_account',
      'User Administration'
    );

    // Generate token
    const token = generateToken(user._id, user.role);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully. Please verify your email.',
      token,
      isEmailVerified: user.isEmailVerified,
      isProfileComplete: false,

      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        address: user.address,
        city: user.city,
        age: user.age,
        dateOfBirth: user.dateOfBirth,
        gender: user.gender,
        patientOnboardingCompleted:
          user.patientOnboardingCompleted,
        isEmailVerified: user.isEmailVerified,
        accountStatus: user.accountStatus,
      },
    });

  } catch (error) {
    if (error.code === 11000) {
      const duplicateField = Object.keys(
        error.keyPattern || {}
      )[0];

      const field = duplicateField || 'email';

      return res.status(409).json({
        success: false,
        message: `This ${field} is already registered`,
        errors: {
          [field]: `This ${field} is already registered`,
        },
      });
    }

    console.error('Registration Error:', error);

    if (error.name === 'ValidationError') {
      const errors = {};

      Object.keys(error.errors || {}).forEach((field) => {
        errors[field] = error.errors[field].message;
      });

      return res.status(400).json({
        success: false,
        message: 'Please check your registration information',
        errors,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Something went wrong during registration',
    });
  }
};

// ==========================================
// PART 4: PATIENT ONBOARDING
// POST /api/auth/onboarding/patient
// ==========================================

const completePatientOnboarding = async (req, res) => {
  try {
    // Ensure patient account
    if (!req.user || req.user.role !== 'patient') {
      return res.status(403).json({
        success: false,
        message: 'Only patients can complete patient onboarding',
      });
    }

    const {
      bloodGroup,
      weightKg,
      heightCm,
      existingConditions,
      allergies,
      currentMedications,
      notes,
      additionalNotes,
      vitals: submittedVitals,
    } = req.body || {};

    // Normalize health information
    const conditions = normalizeList(existingConditions);
    const normalizedAllergies = normalizeList(allergies);
    const medications = normalizeList(currentMedications);

    // Support vitals from nested object or top-level fields
    const inputVitals = submittedVitals || {};

    const systolic = getOptionalNumber(
      inputVitals.systolic ?? req.body.systolic
    );

    const diastolic = getOptionalNumber(
      inputVitals.diastolic ?? req.body.diastolic
    );

    const temperature = getOptionalNumber(
      inputVitals.temperature ??
      req.body.temperature ??
      req.body.bodyTemperature
    );

    const weight = getOptionalNumber(weightKg);
    const height = getOptionalNumber(heightCm);

    // Validate numeric fields
    const numericErrors = {};

    if (Number.isNaN(weight) || (weight !== undefined && (weight < 0.5 || weight > 500))) {
      numericErrors.weightKg = 'Weight must be between 0.5 and 500 kg';
    }

    if (Number.isNaN(height) || (height !== undefined && (height < 20 || height > 300))) {
      numericErrors.heightCm = 'Height must be between 20 and 300 cm';
    }

    if (Number.isNaN(systolic) || (systolic !== undefined && (systolic < 40 || systolic > 300))) {
      numericErrors.systolic = 'Please enter a valid systolic blood pressure';
    }

    if (Number.isNaN(diastolic) || (diastolic !== undefined && (diastolic < 20 || diastolic > 200))) {
      numericErrors.diastolic = 'Please enter a valid diastolic blood pressure';
    }

    if (Number.isNaN(temperature) || (temperature !== undefined && (temperature < 25 || temperature > 45))) {
      numericErrors.temperature = 'Please enter a valid body temperature in Celsius';
    }

    if (Object.keys(numericErrors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please check your health information',
        errors: numericErrors,
      });
    }

    // Build vitals object
    const vitals = {};

    if (systolic !== undefined) vitals.systolic = systolic;
    if (diastolic !== undefined) vitals.diastolic = diastolic;
    if (temperature !== undefined) {
      vitals.temperature = temperature;
      vitals.temperatureUnit =
        inputVitals.temperatureUnit || req.body.temperatureUnit || 'C';
    }

    // Build health profile
    const healthProfile = {
      existingConditions: conditions,
      allergies: normalizedAllergies,
      currentMedications: medications,
      additionalNotes: String(
        additionalNotes ?? notes ?? ''
      ).trim(),
    };

    // Prepare medical record fields
    const recordFields = {
      patient: req.user._id,
      recordType: 'health_profile',
      title: 'Initial Health Profile',
      description: 'Patient health information provided during onboarding.',
      healthProfile,
      recordDate: new Date(),
    };

    if (bloodGroup) recordFields.bloodGroup = bloodGroup;
    if (weight !== undefined) recordFields.weightKg = weight;
    if (height !== undefined) recordFields.heightCm = height;

    if (Object.keys(vitals).length > 0) {
      recordFields.vitals = vitals;
    }

    // Create or update one initial health profile.
// This prevents duplicate onboarding records on repeated submissions.
const record = await MedicalRecord.findOneAndUpdate(
  {
    patient: req.user._id,
    recordType: 'health_profile',
  },
  {
    $set: recordFields,
  },
  {
    returnDocument: 'after',
    upsert: true,
    runValidators: true,
    setDefaultsOnInsert: true,
  }
);

    // Mark patient onboarding as completed
    const updatedUser = await User.findByIdAndUpdate(
  req.user._id,
  {
    $set: {
      patientOnboardingCompleted: true,
    },
  },
  {
    returnDocument: 'after',
    runValidators: true,
  }
);

if (!updatedUser) {
  return res.status(404).json({
    success: false,
    message: 'Patient account not found',
  });
}

    // Log activity
    await logActivity(
      req.user._id,
      'complete_patient_medical_history',
      'Profile Management'
    );

    return res.status(200).json({
      success: true,
      message: 'Your health profile has been saved successfully',
      isProfileComplete: true,
      patientOnboardingCompleted: true,
      medicalRecord: record,
    });

  } catch (error) {
    console.error('Patient Onboarding Error:', error);

    if (error.name === 'ValidationError') {
      const errors = {};

      Object.keys(error.errors || {}).forEach((field) => {
        errors[field] = error.errors[field].message;
      });

      return res.status(400).json({
        success: false,
        message: 'Please check your health information',
        errors,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Failed to save patient health profile',
    });
  }
};

// ==========================================
// PART 5: DOCTOR ONBOARDING
// POST /api/auth/onboarding/doctor
// ==========================================

const completeDoctorOnboarding = async (req, res) => {
  try {
    const {
  specialization,
  degrees,
  licenseNumber,
  yearsOfExperience,
  consultationFee,
  clinicAddress,
  clinicCity,
  latitude,
  longitude,
  workingDays,
  consultationStart,
  consultationEnd,
} = req.body;
    // Validate required fields
    const errors = {};

    if (
      typeof specialization !== 'string' ||
      !specialization.trim()
    ) {
      errors.specialization = 'Specialization is required';
    }

    if (
      typeof licenseNumber !== 'string' ||
      !licenseNumber.trim()
    ) {
      errors.licenseNumber = 'Medical license number is required';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please complete the required fields',
        errors,
      });
    }

    // Ensure doctor role
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: 'Only doctor accounts can complete doctor onboarding',
      });
    }

    // Check existing doctor profile
    const existingDoctor = await Doctor.findOne({
      userId: req.user._id,
    });

    if (existingDoctor) {
      return res.status(409).json({
        success: false,
        message: 'Doctor profile already exists',
      });
    }

    // Create doctor profile
    const doctorProfile = await Doctor.create({
      userId: req.user._id,
      fullName: req.user.fullName,
      email: req.user.email,
      gender: req.user.gender,
      specialization: specialization.trim(),

      degrees: Array.isArray(degrees)
        ? degrees
        : degrees
          ? degrees.split(',').map((d) => d.trim()).filter(Boolean)
          : [],

      licenseNumber: licenseNumber.trim(),

      yearsOfExperience: yearsOfExperience
        ? Number(yearsOfExperience)
        : 0,

      consultationFee: consultationFee
        ? Number(consultationFee)
        : 0,

      clinicAddress: clinicAddress || '',
      clinicCity: clinicCity
        ? String(clinicCity).trim()
        : req.user.city || '',

      location:
        Number.isFinite(Number(latitude)) &&
        Number.isFinite(Number(longitude)) &&
        latitude !== undefined &&
        longitude !== undefined &&
        latitude !== null &&
        longitude !== null &&
        Number(latitude) >= -90 &&
        Number(latitude) <= 90 &&
        Number(longitude) >= -180 &&
        Number(longitude) <= 180
          ? {
              type: 'Point',
              coordinates: [
                Number(longitude),
                Number(latitude),
              ],
            }
          : undefined,

      availability: {
        workingDays: workingDays || [
          'Mon',
          'Tue',
          'Wed',
          'Thu',
          'Fri',
        ],

        consultationHours: {
          start: consultationStart || '09:00',
          end: consultationEnd || '17:00',
        },

        slotDuration: 30,
      },

    });
     // Mark doctor onboarding as completed
    await User.findByIdAndUpdate(
      req.user._id,
      {
        doctorOnboardingCompleted: true,
      },
      {
        new: true,
      }
    );

    // Log activity
    await logActivity(
      req.user._id,
      'complete_doctor_profile',
      'Profile Management'
    );

    return res.status(201).json({
      success: true,
      message: 'Doctor profile completed successfully',
      isProfileComplete: true,
      doctorProfile,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'This medical license number is already registered',
        errors: {
          licenseNumber: 'This medical license number is already registered',
        },
      });
    }

    console.error('Doctor Onboarding Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to complete doctor profile',
    });
  }
};

// ==========================================
// PART 6: EXPORT CONTROLLERS
// ==========================================

module.exports = {
  registerUser,
  completePatientOnboarding,
  completeDoctorOnboarding,
};
