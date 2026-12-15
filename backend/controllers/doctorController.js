
const Doctor = require('../models/Doctor');
const DoctorDirectory = require('../models/DoctorDirectory');

// ==========================================
// DISEASE TO SPECIALIZATION MAPPING
// ==========================================

const diseaseSpecializations = {
  cardiologist: [
    'angina',
    'heart attack',
    'heart failure',
    'hypertensive heart disease',
    'sinus bradycardia',
  ],

  dermatologist: [
    'actinic keratosis',
    'contact dermatitis',
    'eczema',
    'fungal infection of the hair',
    'psoriasis',
    'pyogenic skin infection',
    'sebaceous cyst',
    'skin pigmentation disorder',
    'skin polyp',
    'diaper rash',
  ],

  neurologist: [
    'brachial neuritis',
    'carpal tunnel syndrome',
    'complex regional pain syndrome',
    'concussion',
    'multiple sclerosis',
    'peripheral nerve disorder',
  ],

  pediatrician: [
    'acute bronchiolitis',
    'croup',
    'diaper rash',
    'developmental disability',
  ],

  orthopedic: [
    'arthritis of the hip',
    'bursitis',
    'chronic back pain',
    'degenerative disc disease',
    'herniated disk',
    'injury to the arm',
    'injury to the leg',
    'injury to the trunk',
    'spinal stenosis',
    'spondylosis',
    'sprain or strain',
  ],

  gynecologist: [
    'hyperemesis gravidarum',
    'idiopathic excessive menstruation',
    'idiopathic irregular menstrual cycle',
    'idiopathic painful menstruation',
    'pelvic inflammatory disease',
    'problem during pregnancy',
    'spontaneous abortion',
    'threatened pregnancy',
    'vaginal cyst',
    'vaginitis',
    'vulvodynia',
  ],

  psychiatrist: [
    'anxiety',
    'depression',
    'marijuana abuse',
    'panic disorder',
    'personality disorder',
    'schizophrenia',
  ],

  'ent specialist': [
    'acute sinusitis',
    'eustachian tube dysfunction (ear disorder)',
    'ear drum damage',
    'nose disorder',
    "otitis externa (swimmer's ear)",
    'otitis media',
    'strep throat',
  ],

  pulmonologist: [
    'acute bronchitis',
    'acute bronchiolitis',
    'acute bronchospasm',
    'asthma',
    'chronic obstructive pulmonary disease (copd)',
    'pneumonia',
    'obstructive sleep apnea (osa)',
  ],

  gastroenterologist: [
    'acute pancreatitis',
    'cholecystitis',
    'chronic constipation',
    'diverticulitis',
    'esophagitis',
    'gallstone',
    'gastrointestinal hemorrhage',
    'hemorrhoids',
    'hiatal hernia',
    'infectious gastroenteritis',
    'liver disease',
    'noninfectious gastroenteritis',
    'rectal disorder',
  ],

  urologist: [
    'benign prostatic hyperplasia (bph)',
    'cystitis',
    'temporary or benign blood in urine',
    'urinary tract infection',
  ],

  ophthalmologist: [
    'conjunctivitis',
    'conjunctivitis due to allergy',
    'cornea infection',
    'macular degeneration',
    'stye',
  ],

  'general physician': [
    'common cold',
    'drug reaction',
  ],
};

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const normalizeText = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const escapeRegex = (value) =>
  String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getRelevantSpecializations = (diseases) => {
  const matched = new Set();

  for (const disease of diseases) {
    const normalizedDisease = normalizeText(disease);

    for (const [specialization, diseaseList] of
      Object.entries(diseaseSpecializations)) {
      if (diseaseList.includes(normalizedDisease)) {
        matched.add(specialization);
      }
    }
  }

  return [...matched];
};

// Only active doctor accounts are eligible for patient-facing results.

const hasAllowedAccount = (doctor) => {
  const accountStatus = normalizeText(
    doctor?.userId?.accountStatus
  );

  return (
    Boolean(doctor?.userId) &&
    accountStatus === 'active'
  );
};

// Calculate distance between two GPS coordinates in kilometers.

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const earthRadiusKm = 6371;

  const toRadians = (degrees) => degrees * Math.PI / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusKm * c;
};

// Validate a non-negative numeric query parameter.

const parseNonNegativeNumber = (value) => {
  if (value === undefined || value === '') {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return null;
  }

  return number;
};

// ==========================================
// GET DOCTOR RECOMMENDATIONS
// GET /api/doctors/recommendations
// ==========================================

const getDoctorRecommendations = async (req, res) => {
  try {
    const {
      diseases,
      latitude,
      longitude,
      specialization,
      maxFee,
      maxDistanceKm,
    } = req.query;

    // STEP 1: READ PATIENT INPUT

    const diseaseList = String(diseases || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 3);

    if (!diseaseList.length) {
      return res.status(400).json({
        success: false,
        message: 'Please provide at least one predicted disease.',
      });
    }


    // STEP 3: VALIDATE GPS COORDINATES

    const hasLatitude =
      latitude !== undefined && latitude !== '';

    const hasLongitude =
      longitude !== undefined && longitude !== '';

    let patientLocation = null;

    if (hasLatitude && hasLongitude) {
      const lat = Number(latitude);
      const lng = Number(longitude);

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid patient GPS coordinates.',
        });
      }

      patientLocation = {
        latitude: lat,
        longitude: lng,
      };
    } else if (hasLatitude || hasLongitude) {
      return res.status(400).json({
        success: false,
        message: 'Both latitude and longitude are required.',
      });
    }

    // A distance filter requires GPS coordinates.

    if (
      maxDistanceKm !== undefined &&
      maxDistanceKm !== '' &&
      !patientLocation
    ) {
      return res.status(400).json({
        success: false,
        message: 'GPS coordinates are required for distance filtering.',
      });
    }

    // STEP 4: GET PATIENT CITY

    const patientCity = normalizeText(req.user?.city);

    if (!patientLocation && !patientCity) {
      return res.status(400).json({
        success: false,
        message: 'Location unavailable. Please provide your city in your profile.',
      });
    }

    // STEP 5: MATCH DISEASES WITH SPECIALIZATIONS

    const relevantSpecializations =
      getRelevantSpecializations(diseaseList);

    if (!relevantSpecializations.length) {
      return res.status(200).json({
        success: true,
        totalDoctors: 0,
        patientCity: req.user?.city || '',
        locationBasedSearch: Boolean(patientLocation),
        predictedDiseases: diseaseList,
        relevantSpecializations: [],
        recommendations: [],
        message: 'No matching specialization was found for the supplied diseases.',
      });
    }

    // STEP 6: BUILD DATABASE QUERY

    const query = {
      verificationStatus: 'verified',
      isAvailable: true,
    };

    if (specialization) {
      query.specialization = {
        $regex: `^${escapeRegex(normalizeText(specialization))}$`,
        $options: 'i',
      };
    }

    const fee = parseNonNegativeNumber(maxFee);

    if (maxFee !== undefined && maxFee !== '' && fee === null) {
      return res.status(400).json({
        success: false,
        message: 'Invalid maximum consultation fee.',
      });
    }

    if (fee !== null) {
      query.consultationFee = {
        $lte: fee,
      };
    }

    // STEP 7: FETCH VERIFIED DOCTORS

    const doctors = await Doctor.find(query)
      .populate('userId', 'accountStatus')
      .select(
    'fullName email specialization degrees verificationStatus yearsOfExperience consultationFee rating totalReviews clinicAddress clinicCity location availability isAvailable userId'      )
      .lean();

    // Filter accounts and relevant specializations.

    let activeDoctors = doctors.filter((doctor) => {
      const doctorSpecialization = normalizeText(
        doctor.specialization
      );

      return (
        hasAllowedAccount(doctor) &&
        relevantSpecializations.includes(doctorSpecialization)
      );
    });


    // STEP 8: CALCULATE DISTANCE AND RANKING DATA

    const rankedDoctors = activeDoctors.map((doctor) => {
      const doctorSpecialization = normalizeText(
        doctor.specialization
      );

      const specializationMatch =
        relevantSpecializations.includes(doctorSpecialization);

      let distanceKm = null;

      if (
        patientLocation &&
        doctor.location?.coordinates?.length === 2
      ) {
        // GeoJSON order is [longitude, latitude].

        const [doctorLongitude, doctorLatitude] =
          doctor.location.coordinates;

        if (
          Number.isFinite(doctorLatitude) &&
          Number.isFinite(doctorLongitude)
        ) {
          distanceKm = calculateDistance(
            patientLocation.latitude,
            patientLocation.longitude,
            doctorLatitude,
            doctorLongitude
          );
        }
      }

      const cityMatch =
        patientCity &&
        normalizeText(doctor.clinicCity) === patientCity;

      return {
        ...doctor,



        distanceKm:
          distanceKm === null
            ? null
            : Number(distanceKm.toFixed(2)),

        specializationMatch,
        cityMatch: Boolean(cityMatch),
      };
    });

    // STEP 9: APPLY DISTANCE FILTER

    let filteredDoctors = rankedDoctors;

    const maxDistance = parseNonNegativeNumber(maxDistanceKm);

    if (
      maxDistanceKm !== undefined &&
      maxDistanceKm !== '' &&
      maxDistance === null
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid maximum distance.',
      });
    }

    if (maxDistance !== null) {
      filteredDoctors = filteredDoctors.filter(
        (doctor) =>
          doctor.distanceKm !== null &&
          doctor.distanceKm <= maxDistance
      );
    }

    // STEP 10: SORT RECOMMENDATIONS

    filteredDoctors.sort((a, b) => {
      // First: specialization match.

      if (a.specializationMatch !== b.specializationMatch) {
        return Number(b.specializationMatch) -
          Number(a.specializationMatch);
      }

      // Second: same city.

      if (a.cityMatch !== b.cityMatch) {
        return Number(b.cityMatch) - Number(a.cityMatch);
      }

      // Third: nearest distance.

      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }

      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;

      // Finally: rating.

      return (b.rating || 0) - (a.rating || 0);
    });

    // STEP 11: RETURN PUBLIC INFORMATION ONLY

    const recommendations = filteredDoctors.map((doctor) => ({
      _id: doctor._id,
      fullName: doctor.fullName,
      specialization: doctor.specialization,
      degrees: doctor.degrees,
      verificationStatus: doctor.verificationStatus,
      yearsOfExperience: doctor.yearsOfExperience,
      consultationFee: doctor.consultationFee,
      rating: doctor.rating,
      totalReviews: doctor.totalReviews,
      clinicAddress: doctor.clinicAddress,
      clinicCity: doctor.clinicCity,
      location: doctor.location,
      distanceKm: doctor.distanceKm,
      availability: doctor.availability,
      isAvailable: doctor.isAvailable,
      specializationMatch: doctor.specializationMatch,
      cityMatch: doctor.cityMatch,
    }));

    return res.status(200).json({
      success: true,
      totalDoctors: recommendations.length,
      patientCity: req.user?.city || '',
      locationBasedSearch: Boolean(patientLocation),
      predictedDiseases: diseaseList,
      relevantSpecializations,
      recommendations,
      message: recommendations.length
        ? 'Doctor recommendations retrieved successfully.'
        : 'No matching verified and available doctors were found.',
    });
  } catch (error) {
    console.error('Doctor Recommendation Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve doctor recommendations.',
    });
  }
};

// ==========================================
// GET DOCTOR DIRECTORY
// GET /api/doctors/directory
// ==========================================

const getDoctorDirectory = async (req, res) => {
  try {
    const {
      specialization,
      city,
      maxFee,
      search,
    } = req.query;

    // STEP 2: BUILD COMMON FILTERS

    const commonFilter = {};

    if (specialization) {
      commonFilter.specialization = {
        $regex: escapeRegex(specialization),
        $options: 'i',
      };
    }

    if (city) {
      commonFilter.clinicCity = {
        $regex: escapeRegex(city),
        $options: 'i',
      };
    }

    const fee = parseNonNegativeNumber(maxFee);

    if (maxFee !== undefined && maxFee !== '' && fee === null) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid maximum fee.',
      });
    }

    if (fee !== null) {
      commonFilter.consultationFee = {
        $lte: fee,
      };
    }

    if (search) {
      const safeSearch = escapeRegex(search);

      commonFilter.$or = [
        {
          fullName: {
            $regex: safeSearch,
            $options: 'i',
          },
        },
        {
          specialization: {
            $regex: safeSearch,
            $options: 'i',
          },
        },
      ];
    }

    // STEP 3: GET REGISTERED DPDRS DOCTORS

    let registeredDoctors = await Doctor.find({
      ...commonFilter,
      verificationStatus: 'verified',
    })
      .populate({
        path: 'userId',
        select: 'accountStatus',
          match: {
          accountStatus: 'active',
        },
              })
      .sort({
        rating: -1,
        yearsOfExperience: -1,
      })
      .lean();

    // Remove doctors without an allowed account.

    registeredDoctors = registeredDoctors.filter(
      (doctor) => hasAllowedAccount(doctor)
    );

    // Normalize current and legacy consultation modes.

    registeredDoctors = registeredDoctors.map((doctor) => ({
      ...doctor,



      recordType: 'registered',
      source: 'DPDRS Registered Doctor',

      // A verified doctor may still be unavailable for booking.

      isBookable: Boolean(doctor.isAvailable),
    }));

    // STEP 4: GET IMPORTED DIRECTORY DOCTORS

    let directoryDoctors = [];

    // Imported doctors are shown only when no specific mode
    // is selected or when "both" is selected.
    // They are never available for direct booking.

    directoryDoctors = await DoctorDirectory.find({
  ...commonFilter,

  verificationStatus: 'unverified',
  isActive: true,
})
  .sort({
    fullName: 1,
  })
  .lean();

    // STEP 5: RETURN SAFE PUBLIC INFORMATION

    directoryDoctors = directoryDoctors.map((doctor) => ({
      _id: doctor._id,
      fullName: doctor.fullName,
      specialization: doctor.specialization,

      degrees: [],
      yearsOfExperience: null,

      consultationFee: doctor.consultationFee,
      rating: null,
      totalReviews: 0,

      clinicAddress: doctor.clinicAddress,
      clinicCity: doctor.clinicCity,
      city: doctor.clinicCity,

      location: null,
      availability: null,

    

      isAvailable: false,
      verificationStatus: 'unverified',

      recordType: 'directory',
      source: doctor.source,

      isBookable: false,
    }));

    // STEP 6: COMBINE BOTH TYPES

    const doctors = [
      ...registeredDoctors,
      ...directoryDoctors,
    ];

    return res.status(200).json({
      success: true,
      totalDoctors: doctors.length,
      doctors,
      message: doctors.length
        ? 'Doctor directory retrieved successfully.'
        : 'No doctors found.',
    });
  } catch (error) {
    console.error('Doctor Directory Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve the doctor directory.',
    });
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================

module.exports = {
  getDoctorRecommendations,
  getDoctorDirectory,
};
