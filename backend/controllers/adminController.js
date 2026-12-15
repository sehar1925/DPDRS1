
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const DoctorDirectory = require('../models/DoctorDirectory');
const Appointment = require('../models/Appointment');
const DiseasePrediction = require('../models/DiseasePrediction');
const ActivityLog = require('../models/ActivityLog');
const logActivity = require('../utils/logActivity');

// ==========================================
// ADMIN DASHBOARD OVERVIEW
// ==========================================

const getAdminOverview = async (req, res) => {
  try {
    const [
      totalPatients,
      totalUsersDoctors,
      activeAccounts,
      suspendedAccounts,
      deactivatedAccounts,
      pendingReviewAccounts,
      totalDoctors,
      pendingDoctors,
      verifiedDoctors,
      rejectedDoctors,
      suspendedDoctors,
      totalAppointments,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      cancelledAppointments,
      rejectedAppointments,
      recentActivities,
    ] = await Promise.all([
      User.countDocuments({ role: 'patient' }),
      User.countDocuments({ role: 'doctor' }),
      User.countDocuments({ accountStatus: 'active' }),
      User.countDocuments({ accountStatus: 'suspended' }),
      User.countDocuments({ accountStatus: 'deactivated' }),
      User.countDocuments({ accountStatus: 'pending_review' }),
      Doctor.countDocuments(),
      Doctor.countDocuments({ verificationStatus: 'pending' }),
      Doctor.countDocuments({ verificationStatus: 'verified' }),
      Doctor.countDocuments({ verificationStatus: 'rejected' }),
      Doctor.countDocuments({ verificationStatus: 'suspended' }),
      Appointment.countDocuments(),
      Appointment.countDocuments({ status: 'pending' }),
      Appointment.countDocuments({ status: 'confirmed' }),
      Appointment.countDocuments({ status: 'completed' }),
      Appointment.countDocuments({ status: 'cancelled' }),
      Appointment.countDocuments({ status: 'rejected' }),
      ActivityLog.find()
        .sort({ timestamp: -1 })
        .limit(10)
        .populate('userId', 'fullName email role')
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Admin dashboard overview fetched successfully.',
      statistics: {
        users: {
          totalPatients,
          totalUsersDoctors,
          activeAccounts,
          suspendedAccounts,
          deactivatedAccounts,
          pendingReviewAccounts,
        },
        doctors: {
          total: totalDoctors,
          pending: pendingDoctors,
          verified: verifiedDoctors,
          rejected: rejectedDoctors,
          suspended: suspendedDoctors,
        },
        appointments: {
          total: totalAppointments,
          pending: pendingAppointments,
          confirmed: confirmedAppointments,
          completed: completedAppointments,
          cancelled: cancelledAppointments,
          rejected: rejectedAppointments,
        },
      },
      recentActivities,
    });
  } catch (error) {
    console.error('Admin Overview Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to load Admin Dashboard overview.',
    });
  }
};

// ==========================================
// GET ADMIN APPOINTMENTS
// GET /api/admin/appointments
// ==========================================


const getAdminAppointments = async (req, res) => {
  try {
    const {
      status = 'all',
      search = '',
      page = 1,
      limit = 10,
    } = req.query;

    const allowedStatuses = [
      'pending',
      'confirmed',
      'rejected',
      'cancelled',
      'completed',
    ];

    if (status !== 'all' && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment status filter.',
      });
    }

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values.',
      });
    }

    const filter = {};

    if (status !== 'all') {
      filter.status = status;
    }

    const searchText = String(search).trim();

    if (searchText) {
      const safeSearch = searchText.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );

      const regex = new RegExp(safeSearch, 'i');

      const [patients, doctors] = await Promise.all([
        User.find({
          role: 'patient',
          $or: [
            { fullName: regex },
            { email: regex },
          ],
        }).select('_id').lean(),

        Doctor.find({
          $or: [
            { fullName: regex },
            { email: regex },
            { specialization: regex },
          ],
        }).select('_id').lean(),
      ]);

      filter.$or = [
        {
          patient: {
            $in: patients.map((patient) => patient._id),
          },
        },
        {
          doctor: {
            $in: doctors.map((doctor) => doctor._id),
          },
        },
      ];
    }

    const skip = (currentPage - 1) * pageSize;

    const [appointments, totalAppointments] = await Promise.all([
      Appointment.find(filter)
        .populate({
          path: 'patient',
          select: 'fullName email phone',
        })
        .populate({
          path: 'doctor',
          select: 'fullName email specialization consultationFee clinicCity',
        })
        .sort({ appointmentDate: -1, startTime: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      Appointment.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Admin appointments retrieved successfully.',
      pagination: {
        totalAppointments,
        currentPage,
        totalPages: Math.ceil(totalAppointments / pageSize),
        pageSize,
      },
      appointments,
    });
  } catch (error) {
    console.error('Admin Appointments List Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve appointments.',
    });
  }
};


// ==========================================
// GET PATIENTS AND REGISTERED DOCTORS
// GET /api/admin/users
// ==========================================

const getAdminUsers = async (req, res) => {
  try {
    const {
      role,
      status,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    const allowedRoles = ['patient', 'doctor'];
    const allowedStatuses = [
      'active',
      'pending_review',
      'suspended',
      'deactivated',
    ];

    if (role && !allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user role filter.',
      });
    }

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid account status filter.',
      });
    }

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values.',
      });
    }

    const filter = {
      role: role || { $in: allowedRoles },
    };

    if (status) {
      filter.accountStatus = status;
    }

    if (search && String(search).trim()) {
      const safeSearch = String(search).trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );

      filter.$or = [
        { fullName: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { phone: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const skip = (currentPage - 1) * pageSize;

    const [users, totalUsers] = await Promise.all([
      User.find(filter)
        .select(
          'fullName email phone city role accountStatus isEmailVerified patientOnboardingCompleted doctorOnboardingCompleted createdAt'
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      User.countDocuments(filter),
    ]);

    const doctorUserIds = users
      .filter((user) => user.role === 'doctor')
      .map((user) => user._id);

    const doctors = doctorUserIds.length
      ? await Doctor.find({
          userId: { $in: doctorUserIds },
        })
          .select(
            'userId specialization verificationStatus consultationFee clinicCity yearsOfExperience isAvailable'
          )
          .lean()
      : [];

    const doctorMap = new Map(
      doctors.map((doctor) => [
        String(doctor.userId),
        doctor,
      ])
    );

    const results = users.map((user) => ({
      ...user,
      doctorProfile:
        user.role === 'doctor'
          ? doctorMap.get(String(user._id)) || null
          : undefined,
    }));

    return res.status(200).json({
      success: true,
      message: 'Admin users retrieved successfully.',
      pagination: {
        totalUsers,
        currentPage,
        totalPages: Math.ceil(totalUsers / pageSize),
        pageSize,
      },
      users: results,
    });
  } catch (error) {
    console.error('Admin Users List Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve users.',
    });
  }
};

// ==========================================
// GET SINGLE USER DETAILS
// ==========================================

const getAdminUserDetails = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select(
        'fullName email phone address city role age dateOfBirth gender accountStatus deactivatedAt isEmailVerified patientOnboardingCompleted doctorOnboardingCompleted createdAt updatedAt'
      )
      .lean();

    if (!user || !['patient', 'doctor'].includes(user.role)) {
      return res.status(404).json({
        success: false,
        message: 'Patient or doctor account not found.',
      });
    }

    let doctorProfile = null;

    if (user.role === 'doctor') {
      doctorProfile = await Doctor.findOne({
        userId: user._id,
      })
        .select('-__v')
        .lean();
    }

    return res.status(200).json({
      success: true,
      message: 'User details retrieved successfully.',
      user: {
        ...user,
        doctorProfile,
      },
    });
  } catch (error) {
    console.error('Admin User Details Error:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve user details.',
    });
  }
};

// ==========================================
// UPDATE USER ACCOUNT STATUS
// ==========================================

const updateAdminUserStatus = async (req, res) => {
  try {
    const { accountStatus } = req.body;

    const allowedStatuses = [
      'active',
      'suspended',
      'deactivated',
    ];

    if (!allowedStatuses.includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid account status.',
      });
    }

    const user = await User.findById(req.params.id);

    if (!user || !['patient', 'doctor'].includes(user.role)) {
      return res.status(404).json({
        success: false,
        message: 'Patient or doctor account not found.',
      });
    }

    if (String(user._id) === String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot change your own Admin account status.',
      });
    }

    const previousStatus = user.accountStatus;

    if (previousStatus === accountStatus) {
      return res.status(400).json({
        success: false,
        message: `Account is already ${accountStatus}.`,
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          accountStatus,
          deactivatedAt:
            accountStatus === 'deactivated'
              ? new Date()
              : null,
        },
      },
      {
        returnDocument: 'after',
        runValidators: false,
      }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    await logActivity(
      req.user._id,
      `admin_${accountStatus}_account: ${updatedUser.fullName} (${updatedUser.email})`,
      'User Administration'
    );

    return res.status(200).json({
      success: true,
      message: `Account status updated to ${accountStatus}.`,
      user: {
        _id: updatedUser._id,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        role: updatedUser.role,
        previousStatus,
        accountStatus: updatedUser.accountStatus,
        deactivatedAt: updatedUser.deactivatedAt,
      },
    });
  } catch (error) {
    console.error('Admin User Status Update Error:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to update account status.',
    });
  }
};

// ==========================================
// GET DOCTORS FOR ADMIN VERIFICATION
// GET /api/admin/doctors
// ==========================================

const getAdminDoctors = async (req, res) => {
  try {
    const {
      verificationStatus = 'pending',
      search = '',
      page = 1,
      limit = 10,
    } = req.query;

    const allowedStatuses = [
      'pending',
      'verified',
      'rejected',
      'suspended',
    ];

    if (!allowedStatuses.includes(verificationStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor verification status.',
      });
    }

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values.',
      });
    }

    const filter = { verificationStatus };

    if (String(search).trim()) {
      const safeSearch = String(search).trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );

      filter.$or = [
        { fullName: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { specialization: { $regex: safeSearch, $options: 'i' } },
        { licenseNumber: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const skip = (currentPage - 1) * pageSize;

    const [doctors, totalDoctors] = await Promise.all([
      Doctor.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      Doctor.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Doctor verification records retrieved successfully.',
      pagination: {
        totalDoctors,
        currentPage,
        totalPages: Math.ceil(totalDoctors / pageSize),
        pageSize,
      },
      doctors,
    });
  } catch (error) {
    console.error('Admin Doctor List Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve doctor verification records.',
    });
  }
};

// ==========================================
// UPDATE DOCTOR VERIFICATION STATUS
// PATCH /api/admin/doctors/:id/verification
// ==========================================

const updateDoctorVerification = async (req, res) => {
  try {
    const { verificationStatus, rejectionReason } = req.body;

    if (!['verified', 'rejected'].includes(verificationStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Verification status must be verified or rejected.',
      });
    }

    if (
      verificationStatus === 'rejected' &&
      (!rejectionReason || !String(rejectionReason).trim())
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a reason for rejecting this doctor.',
      });
    }

    const doctor = await Doctor.findById(req.params.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found.',
      });
    }

    if (doctor.verificationStatus !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `This doctor is already ${doctor.verificationStatus}.`,
      });
    }

    doctor.verificationStatus = verificationStatus;
    await doctor.save();

    await logActivity(
      req.user._id,
      `doctor_${verificationStatus}: ${doctor.fullName} (${doctor.email})`,
      'Doctor Verification'
    );

    return res.status(200).json({
      success: true,
      message: verificationStatus === 'verified'
        ? 'Doctor verified successfully.'
        : 'Doctor rejected successfully.',
      doctor: {
        _id: doctor._id,
        fullName: doctor.fullName,
        email: doctor.email,
        specialization: doctor.specialization,
        verificationStatus: doctor.verificationStatus,
        rejectionReason:
          verificationStatus === 'rejected'
            ? String(rejectionReason).trim()
            : null,
      },
    });
  } catch (error) {
    console.error('Doctor Verification Update Error:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to update doctor verification status.',
    });
  }
};
// ==========================================
// GET ADMIN DOCTOR DIRECTORY
// GET /api/admin/doctor-directory
// ==========================================

const getAdminDoctorDirectory = async (req, res) => {
  try {
    const {
      search = '',
      status = 'all',
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const filter = {};

    if (status === 'active') {
      filter.isActive = true;
    } else if (status === 'inactive') {
      filter.isActive = false;
    } else if (status !== 'all') {
      return res.status(400).json({
        success: false,
        message: 'Invalid directory status filter.',
      });
    }

    const searchText = String(search).trim();

    if (searchText) {
      const escapedSearch = searchText.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );

      const searchRegex = new RegExp(escapedSearch, 'i');

      filter.$or = [
        { fullName: searchRegex },
        { designation: searchRegex },
        { specialization: searchRegex },
        { clinicCity: searchRegex },
      ];
    }

    const total = await DoctorDirectory.countDocuments(filter);

    const doctors = await DoctorDirectory.find(filter)
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * pageLimit)
      .limit(pageLimit)
      .lean();

    return res.status(200).json({
      success: true,
      total,
      page: currentPage,
      limit: pageLimit,
      totalPages: Math.ceil(total / pageLimit),
      doctors,
    });
  } catch (error) {
    console.error('Admin Doctor Directory Fetch Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch doctor directory.',
    });
  }
};
// ==========================================
// ADD ADMIN DOCTOR DIRECTORY RECORD
// POST /api/admin/doctor-directory
// ==========================================

const addAdminDoctorDirectory = async (req, res) => {
  try {
    const {
      fullName,
      designation,
      specialization,
      clinicAddress,
      clinicCity,
      consultationFee,
    } = req.body;

    if (!fullName || !String(fullName).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Doctor name is required.',
      });
    }

    if (!specialization || !String(specialization).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Specialization is required.',
      });
    }

    let fee = null;

    if (
      consultationFee !== undefined &&
      consultationFee !== null &&
      consultationFee !== ''
    ) {
      fee = Number(consultationFee);

      if (!Number.isFinite(fee) || fee < 0) {
        return res.status(400).json({
          success: false,
          message: 'Consultation fee must be a valid non-negative number.',
        });
      }
    }

    const doctor = await DoctorDirectory.create({
      fullName: String(fullName).trim(),
      designation: String(designation || '').trim(),
      specialization: String(specialization).trim(),
      clinicAddress: String(clinicAddress || '').trim(),
      clinicCity: String(clinicCity || '').trim(),
      consultationFee: fee,
      source: 'Admin Added',
      verificationStatus: 'unverified',
      isActive: true,
    });

    await logActivity(
      req.user._id,
      `directory_doctor_added: ${doctor.fullName}`,
      'Doctor Directory'
    );

    return res.status(201).json({
      success: true,
      message: 'Doctor added to directory successfully.',
      doctor,
    });
  } catch (error) {
    console.error('Admin Add Directory Doctor Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to add doctor to directory.',
    });
  }
};
// ==========================================
// UPDATE ADMIN DOCTOR DIRECTORY RECORD
// PUT /api/admin/doctor-directory/:id
// ==========================================

const updateAdminDoctorDirectory = async (req, res) => {
  try {
    const {
      fullName,
      designation,
      specialization,
      clinicAddress,
      clinicCity,
      consultationFee,
      verificationStatus,
    } = req.body;

    const doctor = await DoctorDirectory.findById(req.params.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Directory doctor not found.',
      });
    }

    if (fullName !== undefined) {
      if (!String(fullName).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Doctor name cannot be empty.',
        });
      }
      doctor.fullName = String(fullName).trim();
    }

    if (specialization !== undefined) {
      if (!String(specialization).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Specialization cannot be empty.',
        });
      }
      doctor.specialization = String(specialization).trim();
    }

    if (designation !== undefined) {
      doctor.designation = String(designation).trim();
    }

    if (clinicAddress !== undefined) {
      doctor.clinicAddress = String(clinicAddress).trim();
    }

    if (clinicCity !== undefined) {
      doctor.clinicCity = String(clinicCity).trim();
    }

    if (consultationFee !== undefined) {
      if (consultationFee === null || consultationFee === '') {
        doctor.consultationFee = null;
      } else {
        const fee = Number(consultationFee);

        if (!Number.isFinite(fee) || fee < 0) {
          return res.status(400).json({
            success: false,
            message: 'Consultation fee must be a valid non-negative number.',
          });
        }

        doctor.consultationFee = fee;
      }
    }

    if (verificationStatus !== undefined) {
      if (!['unverified', 'verified'].includes(verificationStatus)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid verification status.',
        });
      }

      doctor.verificationStatus = verificationStatus;
    }

    await doctor.save();

    await logActivity(
      req.user._id,
      `directory_doctor_updated: ${doctor.fullName}`,
      'Doctor Directory'
    );

    return res.status(200).json({
      success: true,
      message: 'Directory doctor updated successfully.',
      doctor,
    });
  } catch (error) {
    console.error('Admin Update Directory Doctor Error:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid directory doctor ID.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to update directory doctor.',
    });
  }
};
// ==========================================
// UPDATE ADMIN DOCTOR DIRECTORY STATUS
// PATCH /api/admin/doctor-directory/:id/status
// ==========================================

const updateAdminDoctorDirectoryStatus = async (req, res) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'isActive must be true or false.',
      });
    }

    const doctor = await DoctorDirectory.findById(req.params.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Directory doctor not found.',
      });
    }

    doctor.isActive = isActive;
    await doctor.save();

    await logActivity(
      req.user._id,
      `directory_doctor_${isActive ? 'activated' : 'deactivated'}: ${doctor.fullName}`,
      'Doctor Directory'
    );

    return res.status(200).json({
      success: true,
      message: `Directory doctor ${isActive ? 'activated' : 'deactivated'} successfully.`,
      doctor,
    });
  } catch (error) {
    console.error('Admin Directory Status Error:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid directory doctor ID.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to update directory doctor status.',
    });
  }
};
// ==========================================
// DELETE ADMIN DOCTOR DIRECTORY RECORD
// DELETE /api/admin/doctor-directory/:id
// ==========================================

const deleteAdminDoctorDirectory = async (req, res) => {
  try {
    const doctor = await DoctorDirectory.findById(req.params.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Directory doctor not found.',
      });
    }

    await DoctorDirectory.findByIdAndDelete(req.params.id);

    await logActivity(
      req.user._id,
      `directory_doctor_deleted: ${doctor.fullName}`,
      'Doctor Directory'
    );

    return res.status(200).json({
      success: true,
      message: 'Directory doctor deleted successfully.',
    });
  } catch (error) {
    console.error('Admin Delete Directory Doctor Error:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid directory doctor ID.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to delete directory doctor.',
    });
  }
};


// ==========================================
// GET ADMIN DISEASE PREDICTIONS
// GET /api/admin/predictions
// ==========================================

const getAdminPredictions = async (req, res) => {
  try {
    const {
      search = '',
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values.',
      });
    }

    const filter = {};

    const searchText = String(search).trim();

    if (searchText) {
      const safeSearch = searchText.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );

      const regex = new RegExp(safeSearch, 'i');

      const matchingPatients = await User.find({
        role: 'patient',
        $or: [
          { fullName: regex },
          { email: regex },
        ],
      })
        .select('_id')
        .lean();

      filter.patient = {
        $in: matchingPatients.map((patient) => patient._id),
      };
    }

    const skip = (currentPage - 1) * pageSize;

    const [predictions, total] = await Promise.all([
      DiseasePrediction.find(filter)
        .populate('patient', 'fullName email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      DiseasePrediction.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Disease predictions fetched successfully.',
      statistics: {
        totalPredictions: total,
      },
      pagination: {
        page: currentPage,
        limit: pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      predictions,
    });
  } catch (error) {
    console.error('Admin Predictions Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to load disease predictions.',
    });
  }
};


// ==========================================
// ADMIN ANALYTICS & REPORTS
// GET /api/admin/analytics
// ==========================================

const getAdminAnalytics = async (req, res) => {
  try {
    const now = new Date();

    // Current month + previous 5 months
    const startDate = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - 5,
        1
      )
    );

    const [
      totalPatients,
      totalDoctors,
      totalAppointments,
      totalPredictions,

      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      cancelledAppointments,
      rejectedAppointments,

      pendingDoctors,
      verifiedDoctors,
      rejectedDoctors,
      suspendedDoctors,


      patientMonthlyData,
      appointmentMonthlyData,
      predictionMonthlyData,
    ] = await Promise.all([
      User.countDocuments({ role: 'patient' }),
      Doctor.countDocuments(),
      Appointment.countDocuments(),
      DiseasePrediction.countDocuments(),

      Appointment.countDocuments({ status: 'pending' }),
      Appointment.countDocuments({ status: 'confirmed' }),
      Appointment.countDocuments({ status: 'completed' }),
      Appointment.countDocuments({ status: 'cancelled' }),
      Appointment.countDocuments({ status: 'rejected' }),

      Doctor.countDocuments({ verificationStatus: 'pending' }),
      Doctor.countDocuments({ verificationStatus: 'verified' }),
      Doctor.countDocuments({ verificationStatus: 'rejected' }),
      Doctor.countDocuments({ verificationStatus: 'suspended' }),



      User.aggregate([
        {
          $match: {
            role: 'patient',
            createdAt: { $gte: startDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
      ]),

      Appointment.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
      ]),

      DiseasePrediction.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    // Prepare six months with zero values where no records exist
    const monthlyTrends = [];

    for (let i = 0; i < 6; i++) {
      const monthDate = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth() - 5 + i,
          1
        )
      );

      const year = monthDate.getUTCFullYear();
      const month = monthDate.getUTCMonth() + 1;

      const getCount = (records) => {
        const record = records.find(
          (item) =>
            item._id.year === year &&
            item._id.month === month
        );

        return record ? record.count : 0;
      };

      monthlyTrends.push({
        month: monthDate.toLocaleString('en-US', {
          month: 'short',
          timeZone: 'UTC',
        }),
        year,
        patients: getCount(patientMonthlyData),
        appointments: getCount(appointmentMonthlyData),
        predictions: getCount(predictionMonthlyData),
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Admin analytics fetched successfully.',

      overview: {
        totalPatients,
        totalDoctors,
        totalAppointments,
        totalPredictions,
      },

      appointments: {
        pending: pendingAppointments,
        confirmed: confirmedAppointments,
        completed: completedAppointments,
        cancelled: cancelledAppointments,
        rejected: rejectedAppointments,
      },

      doctors: {
        pending: pendingDoctors,
        verified: verifiedDoctors,
        rejected: rejectedDoctors,
        suspended: suspendedDoctors,
      },

  

      monthlyTrends,
    });
  } catch (error) {
    console.error('Admin Analytics Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to load Admin Analytics.',
    });
  }
};



// ==========================================
// ADMIN ACTIVITY LOGS
// GET /api/admin/activity-logs
// ==========================================

const getAdminActivityLogs = async (req, res) => {
  try {
    const {
      search = '',
      module = 'all',
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values.',
      });
    }

    const filter = {};

    if (module && module !== 'all') {
      filter.module = module;
    }

    const searchText = String(search).trim();

    if (searchText) {
      const regex = new RegExp(
        searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );

      const matchingUsers = await User.find({
        $or: [
          { fullName: regex },
          { email: regex },
        ],
      })
        .select('_id')
        .lean();

      filter.$or = [
        { action: regex },
        { module: regex },
        {
          userId: {
            $in: matchingUsers.map((user) => user._id),
          },
        },
      ];
    }

    const skip = (currentPage - 1) * pageSize;

    const [activityLogs, total, modules] = await Promise.all([
      ActivityLog.find(filter)
        .populate('userId', 'fullName email role')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      ActivityLog.countDocuments(filter),

      ActivityLog.distinct('module'),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Admin activity logs fetched successfully.',
      statistics: {
        totalActivities: total,
      },
      pagination: {
        page: currentPage,
        limit: pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      modules: modules.sort(),
      activityLogs,
    });
  } catch (error) {
    console.error('Admin Activity Logs Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to load Admin Activity Logs.',
    });
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================


module.exports = {
  getAdminOverview,
  getAdminAppointments,
  getAdminUsers,
  getAdminUserDetails,
  updateAdminUserStatus,
  getAdminDoctors,
  updateDoctorVerification,
  getAdminDoctorDirectory,
  addAdminDoctorDirectory,
  updateAdminDoctorDirectory,
  updateAdminDoctorDirectoryStatus,
  deleteAdminDoctorDirectory,
  getAdminPredictions,
  getAdminAnalytics,
  getAdminActivityLogs,
};

