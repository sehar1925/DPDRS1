
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const logActivity = require('../utils/logActivity');

// ==========================================
// 1. GET LOGGED-IN USER PROFILE
// ==========================================

const getMyProfile = async (req, res) => {
  try {
    const userId = req.user._id;

    const user = await User.findById(userId).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User profile not found.',
      });
    }

    let doctorProfile = null;

    if (user.role === 'doctor') {
      doctorProfile = await Doctor.findOne({ userId }).select(
        '-licenseDocument'
      );
    }
      
    return res.status(200).json({
      success: true,
      message: 'Profile fetched successfully.',
      user,
      doctorProfile,
    });
  } catch (error) {
    console.error('Get Profile Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch profile.',
    });
  }
};

// ==========================================
// 2. UPDATE LOGGED-IN USER PROFILE
// ==========================================

const updateMyProfile = async (req, res) => {
  try {
    const userId = req.user._id;

    const {
      fullName,
      phone,
      address,
      city,
      age,
      gender,
      doctorProfile,
    } = req.body;

    const userUpdateData = {};

    if (fullName !== undefined) userUpdateData.fullName = fullName;
    if (phone !== undefined) userUpdateData.phone = phone;
    if (address !== undefined) userUpdateData.address = address;
    if (city !== undefined) userUpdateData.city = city;
    if (age !== undefined) userUpdateData.age = age;
    if (gender !== undefined && gender !== null && gender !== '') {
  const normalizedGender =
    String(gender).trim().toLowerCase();

  const allowedGenders = ['male', 'female', 'other'];

  if (!allowedGenders.includes(normalizedGender)) {
    return res.status(400).json({
      success: false,
      message: 'Please select a valid gender.',
    });
  }

  userUpdateData.gender =
    normalizedGender.charAt(0).toUpperCase() +
    normalizedGender.slice(1);
}

    const user = await User.findById(userId).select('-password');


    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User profile not found.',
      });
    }

    let updatedUser = user;
    let updatedDoctorProfile = null;

    // --------------------------------------
    // Update basic user information
    // --------------------------------------

    if (Object.keys(userUpdateData).length > 0) {
      updatedUser = await User.findByIdAndUpdate(
        userId,
        { $set: userUpdateData },
        {
          returnDocument: 'after',
          runValidators: true,
        }
      ).select('-password');
    }

    // --------------------------------------
    // Update doctor professional information
    // --------------------------------------

    if (user.role === 'doctor' && doctorProfile !== undefined) {
      if (
        !doctorProfile ||
        typeof doctorProfile !== 'object' ||
        Array.isArray(doctorProfile)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid doctor profile data.',
        });
      }

      const doctor = await Doctor.findOne({ userId });

      if (!doctor) {
        return res.status(404).json({
          success: false,
          message: 'Doctor professional profile not found.',
        });
      }

     const allowedFields = [
        'specialization',
        'degrees',
        'licenseNumber',
        'yearsOfExperience',
        'consultationFee',
        'clinicAddress',
        'clinicCity',
        'location',
        'availability',
        'isAvailable',
      ];

      const doctorUpdateData = {};

      allowedFields.forEach((field) => {
        if (doctorProfile[field] !== undefined) {
          doctorUpdateData[field] = doctorProfile[field];
        }
      });

      // Doctor name and gender stay synchronized with User profile
      if (userUpdateData.fullName !== undefined) {
        doctorUpdateData.fullName = userUpdateData.fullName;
      }

      if (userUpdateData.gender !== undefined) {
        doctorUpdateData.gender = userUpdateData.gender.toLowerCase();
      }

      // Email is taken from the registered User account
      doctorUpdateData.email = updatedUser.email;

      if (Object.keys(doctorUpdateData).length > 0) {
        updatedDoctorProfile = await Doctor.findOneAndUpdate(
          { userId },
          { $set: doctorUpdateData },
          {
            returnDocument: 'after',
            runValidators: true,
          }
        ).select('-licenseDocument');
      } else {
        updatedDoctorProfile = doctor;
      }
    } else if (user.role === 'doctor') {
      // Return current doctor profile when only basic details were updated
      updatedDoctorProfile = await Doctor.findOne({ userId }).select(
        '-licenseDocument'
      );

      if (updatedDoctorProfile && userUpdateData.fullName !== undefined) {
        updatedDoctorProfile.fullName = updatedUser.fullName;
      }
    }

    if (
      Object.keys(userUpdateData).length === 0 &&
      doctorProfile === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide at least one field to update.',
      });
    }
        await logActivity(
      req.user._id,
      `updated_${user.role}_profile: ${updatedUser._id}`,
      'Profile Management'
    );

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: updatedUser,
      doctorProfile: updatedDoctorProfile,
    });
  } catch (error) {
    console.error('Update Profile Error:', error);

    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'This license number is already registered.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to update profile.',
    });
  }
};

// ==========================================
// 3. EXPORT CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
  getMyProfile,
  updateMyProfile,
};
