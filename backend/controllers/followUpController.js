const mongoose = require('mongoose');

const FollowUp = require('../models/FollowUp');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const { sendNotification } = require('./notificationController');
const logActivity = require('../utils/logActivity');


const TIME_ZONE = 'Asia/Karachi';

const getTodayPKT = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = {};

  parts.forEach((part) => {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  });

  return `${values.year}-${values.month}-${values.day}`;
};

const isValidDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const isValidTime = (value) => {
  return (
    typeof value === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  );
};

const validStatuses = ['scheduled', 'completed', 'cancelled'];

// ==========================================
// 1. CREATE FOLLOW-UP (DOCTOR)
// ==========================================

const createFollowUp = async (req, res) => {
  try {
    const {
      appointmentId,
      scheduledDate,
      scheduledTime,
      reason,
      notes = '',
    } = req.body;

    if (
      !appointmentId ||
      !mongoose.Types.ObjectId.isValid(appointmentId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid completed appointment ID is required.',
      });
    }

    if (
      !scheduledDate ||
      !isValidDate(scheduledDate) ||
      scheduledDate < getTodayPKT()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Follow-up date must be today or a valid future date.',
      });
    }

    if (!isValidTime(scheduledTime)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid follow-up time in HH:mm format.',
      });
    }

    if (
      typeof reason !== 'string' ||
      reason.trim().length < 3 ||
      reason.trim().length > 500
    ) {
      return res.status(400).json({
        success: false,
        message: 'Reason must contain between 3 and 500 characters.',
      });
    }

    if (
      typeof notes !== 'string' ||
      notes.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: 'Doctor notes cannot exceed 2000 characters.',
      });
    }

    // Find authenticated doctor's professional profile
    const doctor = await Doctor.findOne({
      userId: req.user._id,
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found.',
      });
    }

    // Verify appointment belongs to this doctor
    const appointment = await Appointment.findOne({
      _id: appointmentId,
      doctor: doctor._id,
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found for this doctor.',
      });
    }

    // Only completed appointments can have follow-ups
    if (appointment.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Follow-ups can only be created for completed appointments.',
      });
    }

    // Create follow-up
    const followUp = await FollowUp.create({
      appointment: appointment._id,
      patient: appointment.patient,
      doctor: doctor._id,
      scheduledDate,
      scheduledTime,
      reason: reason.trim(),
      notes: notes.trim(),
      createdBy: req.user._id,
    });
    await logActivity(
  req.user._id,
  `created_follow_up: ${followUp._id}`,
  'Follow-Ups'
);

    // Notify patient. A notification error must not undo creation.
    let notificationSent = false;

    try {
      await sendNotification({
        userId: appointment.patient,
        title: 'New Follow-up Scheduled',
        message: `Dr. ${doctor.fullName} scheduled a follow-up for ${scheduledDate} at ${scheduledTime}. Reason: ${reason.trim()}`,
        type: 'follow_up',
        relatedAppointment: appointment._id,
      });

      notificationSent = true;
    } catch (notificationError) {
      console.error(
        'Follow-up Notification Error:',
        notificationError.message
      );
    }

    const populatedFollowUp = await FollowUp.findById(followUp._id)
      .populate('patient', 'fullName email')
      .populate('doctor', 'fullName specialization')
      .populate('appointment', 'appointmentDate startTime endTime status');

    return res.status(201).json({
      success: true,
      message: 'Follow-up scheduled successfully.',
      notificationSent,
      followUp: populatedFollowUp,
    });
  } catch (error) {
    console.error('Create Follow-up Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to schedule follow-up.',
    });
  }
};

// ==========================================
// 2. GET DOCTOR FOLLOW-UPS
// ==========================================

const getDoctorFollowUps = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({
      userId: req.user._id,
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found.',
      });
    }

    const { status } = req.query;

    if (status && status !== 'all' && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid follow-up status filter.',
      });
    }

    const query = {
      doctor: doctor._id,
    };

    if (status && status !== 'all') {
      query.status = status;
    }

    const followUps = await FollowUp.find(query)
      .populate('patient', 'fullName email')
      .populate('appointment', 'appointmentDate startTime endTime status')
      .sort({ scheduledDate: 1, scheduledTime: 1 });

    return res.status(200).json({
      success: true,
      count: followUps.length,
      followUps,
    });
  } catch (error) {
    console.error('Get Doctor Follow-ups Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch doctor follow-ups.',
    });
  }
};

// ==========================================
// 3. GET PATIENT FOLLOW-UPS
// ==========================================

const getPatientFollowUps = async (req, res) => {
  try {
    const { status } = req.query;

    if (status && status !== 'all' && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid follow-up status filter.',
      });
    }

    const query = {
      patient: req.user._id,
    };

    if (status && status !== 'all') {
      query.status = status;
    }

    const followUps = await FollowUp.find(query)
      .populate('doctor', 'fullName specialization clinicCity')
      .populate('appointment', 'appointmentDate startTime endTime status')
      .sort({ scheduledDate: 1, scheduledTime: 1 });

    return res.status(200).json({
      success: true,
      count: followUps.length,
      followUps,
    });
  } catch (error) {
    console.error('Get Patient Follow-ups Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch patient follow-ups.',
    });
  }
};

// ==========================================
// 4. UPDATE FOLLOW-UP STATUS (DOCTOR)
// ==========================================

const updateFollowUpStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['completed', 'cancelled'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be completed or cancelled.',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid follow-up ID.',
      });
    }

    const doctor = await Doctor.findOne({
      userId: req.user._id,
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found.',
      });
    }

    const followUp = await FollowUp.findOne({
      _id: req.params.id,
      doctor: doctor._id,
    });

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: 'Follow-up not found for this doctor.',
      });
    }

    if (followUp.status !== 'scheduled') {
      return res.status(400).json({
        success: false,
        message: 'Only scheduled follow-ups can be updated.',
      });
    }

    followUp.status = status;

    if (status === 'completed') {
      followUp.completedAt = new Date();
    }

    if (status === 'cancelled') {
      followUp.cancelledAt = new Date();
    }

    await followUp.save();
        await logActivity(
      req.user._id,
      `follow_up_${status}: ${followUp._id}`,
      'Follow-Ups'
    );

    const populatedFollowUp = await FollowUp.findById(followUp._id)
      .populate('patient', 'fullName email')
      .populate('doctor', 'fullName specialization')
      .populate('appointment', 'appointmentDate startTime endTime status');

    return res.status(200).json({
      success: true,
      message: `Follow-up marked as ${status}.`,
      followUp: populatedFollowUp,
    });
  } catch (error) {
    console.error('Update Follow-up Status Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to update follow-up status.',
    });
  }
};

module.exports = {
  createFollowUp,
  getDoctorFollowUps,
  getPatientFollowUps,
  updateFollowUpStatus,
};
