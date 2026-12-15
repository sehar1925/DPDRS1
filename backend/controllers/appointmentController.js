
const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const logActivity = require('../utils/logActivity');

const {
  sendNotification,
} = require('./notificationController');

// All appointment dates and times use Pakistan Standard Time.
const TIME_ZONE = 'Asia/Karachi';

const WEEK_DAYS = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

const ACTIVE_STATUSES = ['pending', 'confirmed'];
const TERMINAL_STATUSES = ['rejected', 'cancelled', 'completed', 'expired'];

// --------------------------------------------------
// TIME HELPERS
// --------------------------------------------------

const getPakistanDateTime = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const values = {};

  parts.forEach((part) => {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  });

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
};

const expirePastAppointments = async () => {
  const { date } = getPakistanDateTime();

  const result = await Appointment.updateMany(
    {
      appointmentDate: { $lt: date },
      status: { $in: ACTIVE_STATUSES },
    },
    {
      $set: { status: 'expired' },
      $unset: { activeSlotKey: 1, activePatientDoctorDateKey: 1 },
    }
  );

  return result.modifiedCount ?? result.nModified ?? 0;
};
const isValidDate = (dateString) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString || '')) {
    return false;
  }

  const [year, month, day] = dateString.split('-').map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const getWeekDay = (dateString) => {
  const [year, month, day] = dateString.split('-').map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  return WEEK_DAYS[date.getUTCDay()];
};

const isValidTime = (time) => {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time || '');
};

const addMinutes = (time, minutes) => {
  const [hours, mins] = time.split(':').map(Number);

  const totalMinutes = hours * 60 + mins + minutes;

  if (totalMinutes > 24 * 60) {
    return null;
  }

  const newHours = Math.floor(totalMinutes / 60);
  const newMinutes = totalMinutes % 60;

  return `${String(newHours).padStart(2, '0')}:${String(
    newMinutes
  ).padStart(2, '0')}`;
};

const isPastAppointment = (date, time) => {
  const now = getPakistanDateTime();

  if (date < now.date) return true;

  if (date === now.date && time <= now.time) {
    return true;
  }

  return false;
};

// --------------------------------------------------
// RESPONSE HELPER
// --------------------------------------------------

const sendError = (res, statusCode, message) => {
  return res.status(statusCode).json({
    success: false,
    message,
  });
};

// --------------------------------------------------
// NOTIFICATION HELPER
// --------------------------------------------------

const notifyUser = async (userId, title, message, type, appointmentId) => {
  try {
    await sendNotification({
      userId,
      title,
      message,
      type,
      relatedAppointment: appointmentId,
    });
  } catch (error) {
    // Notification failure must not undo a successful appointment action.
    console.error('Appointment notification error:', error.message);
  }
};

// --------------------------------------------------
// GET AVAILABLE APPOINTMENT SLOTS


const getAvailableSlots = async (req, res) => {
// --------------------------------------------------


  try {
    await expirePastAppointments();
    const { doctorId } = req.params;
    const { date } = req.query;

    // Validate doctor ID
    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      return sendError(res, 400, 'Invalid doctor ID.');
    }

    // Validate appointment date
    if (!isValidDate(date)) {
      return sendError(
        res,
        400,
        'Please provide a valid date in YYYY-MM-DD format.'
      );
    }

    // Find doctor
    const doctor = await Doctor.findById(doctorId);

    if (
      !doctor ||
      doctor.verificationStatus !== 'verified' ||
      !doctor.isAvailable
    ) {
      return sendError(
        res,
        404,
        'Verified and available doctor not found.'
      );
    }

    // Check doctor account
    const doctorUser = await User.findById(doctor.userId)
      .select('accountStatus');
      console.log('[SLOTS DEBUG]', {
  requestedDoctorId: doctorId,
  foundDoctorId: doctor._id.toString(),
  doctorUserId: doctor.userId?.toString(),
  doctorUserFound: Boolean(doctorUser),
  doctorAccountStatus: doctorUser?.accountStatus,
  database: mongoose.connection.name,
});

    if (!doctorUser || doctorUser.accountStatus !== 'active') {
      return sendError(
        res,
        403,
        'Doctor account is unavailable.'
      );
    }

    // Get doctor's working schedule
    const availability = doctor.availability || {};
    const workingDays = availability.workingDays || [];
    const hours = availability.consultationHours || {};

    const openingTime = hours.start || '09:00';
    const closingTime = hours.end || '17:00';
    const slotDuration = Number(
      availability.slotDuration || 30
    );

    // Validate working hours
    if (
      !isValidTime(openingTime) ||
      !isValidTime(closingTime) ||
      openingTime >= closingTime ||
      !Number.isInteger(slotDuration) ||
      slotDuration < 5 ||
      slotDuration > 240
    ) {
      return sendError(
        res,
        500,
        'Doctor working hours are not configured correctly.'
      );
    }

    // Check selected weekday
    const day = getWeekDay(date);

    if (!workingDays.includes(day)) {
      return res.status(200).json({
        success: true,
        date,
        slots: [],
        message: `Doctor is not available on ${day}.`,
      });
    }

    // Find existing active appointments
    const existingAppointments = await Appointment.find({
      doctor: doctor._id,
      appointmentDate: date,
      status: { $in: ACTIVE_STATUSES },
    }).select('startTime endTime');

    const bookedSlots = existingAppointments.map((item) => ({
      startTime: item.startTime,
      endTime: item.endTime,
    }));

    // Generate appointment slots
    const slots = [];
    let currentTime = openingTime;

    while (true) {
      const endTime = addMinutes(
        currentTime,
        slotDuration
      );

      if (!endTime || endTime > closingTime) {
        break;
      }

      const isBooked = bookedSlots.some(
        (booked) =>
          booked.startTime < endTime &&
          booked.endTime > currentTime
      );

      const isPast = isPastAppointment(
        date,
        currentTime
      );

      slots.push({
        startTime: currentTime,
        endTime,
        available: !isBooked && !isPast,
      });

      currentTime = endTime;
    }

    // Send available slots
    return res.status(200).json({
      success: true,
      date,
      doctorId: doctor._id,
      slotDuration,
      slots,
    });

  } catch (error) {
    console.error('Get available slots error:', error);

    return sendError(
      res,
      500,
      'Unable to retrieve available appointment slots.'
    );
  }
};


// --------------------------------------------------
// 1. PATIENT BOOKS APPOINTMENT


const createAppointment = async (req, res) => {
// --------------------------------------------------


  try {
    await expirePastAppointments();
    const patientId = req.user._id;

    const {
      doctorId,
      appointmentDate,
      startTime,
      reason,
      patientConsent,
    } = req.body;

    if (!doctorId || !appointmentDate || !startTime ) {
      return sendError(
        res,
        400,
        'Doctor, appointment date, start time are required.'
      );
    }

    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      return sendError(res, 400, 'Invalid doctor ID.');
    }

    if (!isValidDate(appointmentDate)) {
      return sendError(
        res,
        400,
        'Invalid appointment date. Use YYYY-MM-DD format.'
      );
    }

    if (!isValidTime(startTime)) {
      return sendError(res, 400, 'Invalid appointment start time.');
    }


    if (typeof patientConsent !== 'boolean') {
      return sendError(
        res,
        400,
        'Please provide your medical information consent preference.'
      );
    }

    // Check patient account.
    const patient = await User.findById(patientId).select(
      'fullName role accountStatus'
    );

    if (!patient || patient.role !== 'patient') {
      return sendError(res, 403, 'Only patients can book appointments.');
    }

    if (patient.accountStatus !== 'active') {
      return sendError(res, 403, 'Your account is not active.');
    }

    // Find doctor.
    const doctor = await Doctor.findById(doctorId);

    if (!doctor) {
      return sendError(res, 404, 'Doctor not found.');
    }

    if (String(doctor.userId) === String(patientId)) {
      return sendError(
        res,
        400,
        'You cannot book an appointment with your own doctor account.'
      );
    }

    // Only verified doctors can receive bookings.
    if (doctor.verificationStatus !== 'verified') {
      return sendError(
        res,
        403,
        'This doctor is not verified and cannot receive appointments.'
      );
    }

    if (!doctor.isAvailable) {
      return sendError(
        res,
        409,
        'This doctor is currently unavailable for new appointments.'
      );
    }

    const doctorUser = await User.findById(doctor.userId).select(
      'accountStatus'
    );

    if (!doctorUser || doctorUser.accountStatus !== 'active') {
      return sendError(
        res,
        403,
        'This doctor account is currently unavailable.'
      );
    }

    // Validate doctor's working schedule.
    const availability = doctor.availability || {};

    const workingDays = availability.workingDays || [];

    const workingHours = availability.consultationHours || {};

    const openingTime = workingHours.start || '09:00';
    const closingTime = workingHours.end || '17:00';

    const slotDuration = Number(availability.slotDuration || 30);

    if (
      !isValidTime(openingTime) ||
      !isValidTime(closingTime) ||
      openingTime >= closingTime ||
      !Number.isInteger(slotDuration) ||
      slotDuration < 5 ||
      slotDuration > 240
    ) {
      return sendError(
        res,
        500,
        'Doctor working hours are not configured correctly.'
      );
    }

    const appointmentDay = getWeekDay(appointmentDate);

    if (!workingDays.includes(appointmentDay)) {
      return sendError(
        res,
        400,
        `Doctor is not available on ${appointmentDay}.`
      );
    }

    // Appointment must be in the future according to Pakistan time.
    if (isPastAppointment(appointmentDate, startTime)) {
      return sendError(
        res,
        400,
        'You cannot book an appointment for a past date or time.'
      );
    }

    // Calculate end time on the server. Do not trust client endTime.
    const endTime = addMinutes(startTime, slotDuration);

    if (!endTime || startTime < openingTime || endTime > closingTime) {
      return sendError(
        res,
        400,
        `Choose a slot between ${openingTime} and ${closingTime}.`
      );
    }

    // Enforce fixed slot alignment from the doctor's opening time.
    const [openHour, openMinute] = openingTime.split(':').map(Number);
    const [startHour, startMinute] = startTime.split(':').map(Number);

    const openingMinutes = openHour * 60 + openMinute;
    const requestedMinutes = startHour * 60 + startMinute;

    if (
      (requestedMinutes - openingMinutes) % slotDuration !== 0
    ) {
      return sendError(
        res,
        400,
        'Please select one of the available appointment slots.'
      );
    }

    // One active appointment per patient, doctor and date.
    const existingPatientDoctorDate = await Appointment.findOne({
      patient: patientId,
      doctor: doctor._id,
      appointmentDate,
      status: { $in: ACTIVE_STATUSES },
    });

    if (existingPatientDoctorDate) {
      return sendError(
        res,
        409,
        'You already have an active appointment with this doctor on this date. Please choose another date.'
      );
    }
    // Check for existing overlapping active appointments.
    const conflictingAppointment = await Appointment.findOne({
      doctor: doctor._id,
      appointmentDate,
      status: { $in: ACTIVE_STATUSES },
      startTime: { $lt: endTime },
      endTime: { $gt: startTime },
    });

    if (conflictingAppointment) {
      return sendError(
        res,
        409,
        'This appointment slot has already been booked. Please choose another slot.'
      );
    }

    const activeSlotKey = `${doctor._id}:${appointmentDate}:${startTime}`;
    const activePatientDoctorDateKey = `${patientId}:${doctor._id}:${appointmentDate}`;

    const appointment = await Appointment.create({
      patient: patientId,
      doctor: doctor._id,
      appointmentDate,
      startTime,
      endTime,
      reason: String(reason || '').trim(),
      patientConsent,
      status: 'pending',
      activeSlotKey,
      activePatientDoctorDateKey,
    });
    await logActivity(
    req.user._id,
   `booked_appointment: ${appointment._id}`,
   'Appointments'
    );

    // Notify doctor.
    await notifyUser(
      doctor.userId,
      'New Appointment Request',
      `${patient.fullName} has requested an appointment on ${appointmentDate} at ${startTime} (PKT).`,
      'appointment',
      appointment._id
    );

    // Notify patient.
    await notifyUser(
      patientId,
      'Appointment Request Sent',
      `Your appointment request has been sent for ${appointmentDate} at ${startTime} (PKT). Waiting for doctor approval.`,
      'appointment',
      appointment._id
    );

    return res.status(201).json({
      success: true,
      message: 'Appointment request submitted successfully.',
      appointment,
    });
 
  } catch (error) {
    console.error('CREATE APPOINTMENT ERROR:', {
      message: error.message,
      code: error.code,
      keyPattern: error.keyPattern,
      keyValue: error.keyValue,
      index: error.message?.match(/index:\s+([^\s]+)/)?.[1],
    });

    if (error.code === 11000) {
      return sendError(
        res,
        409,
        'This appointment conflicts with an existing active booking. Please choose another date or time slot.'
      );
    }

    console.error('Create appointment full error:', error);

    return sendError(res, 500, 'Unable to create appointment.');
  }

  };

// --------------------------------------------------
// 2. PATIENT VIEW: MY APPOINTMENTS


const getMyAppointments = async (req, res) => {
// --------------------------------------------------


  try {
    await expirePastAppointments();
    const appointments = await Appointment.find({
      patient: req.user._id,
    })
      .populate({
        path: 'doctor',
        select:
        'fullName specialization degrees yearsOfExperience consultationFee clinicAddress location verificationStatus',
      })
      .sort({ appointmentDate: -1, startTime: -1 });

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    console.error('Get patient appointments error:', error);

    return sendError(res, 500, 'Unable to load your appointments.');
  }
};

// --------------------------------------------------
// 3. DOCTOR VIEW: APPOINTMENT REQUESTS


const getDoctorAppointments = async (req, res) => {
// --------------------------------------------------



  try {
    await expirePastAppointments();
    const doctor = await Doctor.findOne({
      userId: req.user._id,
    });

    if (!doctor) {
      return sendError(res, 404, 'Doctor profile not found.');
    }

    const appointments = await Appointment.find({
      doctor: doctor._id,
    })
      .populate({
        path: 'patient',
        select: 'fullName email age gender',
      })
      .sort({ appointmentDate: 1, startTime: 1 });

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    console.error('Get doctor appointments error:', error);

    return sendError(res, 500, 'Unable to load doctor appointments.');
  }
};


// --------------------------------------------------
// 4. DOCTOR ACCEPTS OR REJECTS REQUEST
// PATCH /api/appointments/:id/status
// --------------------------------------------------

const updateAppointmentStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['confirmed', 'rejected', 'completed'].includes(status)) {
      return sendError(
        res,
        400,
        'Status must be confirmed, rejected or completed.'
      );
    }

    const doctor = await Doctor.findOne({
      userId: req.user._id,
    });

    if (!doctor) {
      return sendError(res, 404, 'Doctor profile not found.');
    }

    const requiredCurrentStatus =
      status === 'completed' ? 'confirmed' : 'pending';

    const appointment = await Appointment.findOne({
      _id: req.params.id,
      doctor: doctor._id,
      status: requiredCurrentStatus,
    });

    if (!appointment) {
      return sendError(
        res,
        404,
        status === 'completed'
          ? 'Confirmed appointment not found.'
          : 'Pending appointment request not found.'
      );
    }

    if (status === 'confirmed') {
      if (
        doctor.verificationStatus !== 'verified' ||
        !doctor.isAvailable
      ) {
        return sendError(
          res,
          403,
          'Your doctor profile must be verified and available to confirm appointments.'
        );
      }

      const doctorUser = await User.findById(doctor.userId).select(
        'accountStatus'
      );

      if (!doctorUser || doctorUser.accountStatus !== 'active') {
        return sendError(
          res,
          403,
          'Your doctor account is not active.'
        );
      }

      const now = getPakistanDateTime();

      if (
        appointment.appointmentDate < now.date ||
        (
          appointment.appointmentDate === now.date &&
          appointment.startTime <= now.time
        )
      ) {
        return sendError(
          res,
          400,
          'This appointment time has already passed.'
        );
      }
    }

    if (status === 'completed') {
      const now = getPakistanDateTime();

      const endTimeNotReached =
        appointment.appointmentDate > now.date ||
        (
          appointment.appointmentDate === now.date &&
          appointment.endTime > now.time
        );

      if (endTimeNotReached) {
        return sendError(
          res,
          400,
          `You can mark this appointment completed only at or after its scheduled end time (${appointment.endTime} PKT).`
        );
      }
    }

    const updateOperation =
      status === 'rejected' || status === 'completed'
        ? {
            $set: { status },
            $unset: {
              activeSlotKey: 1,
              activePatientDoctorDateKey: 1,
            },
          }
        : {
            $set: { status: 'confirmed' },
          };

    const updatedAppointment = await Appointment.findOneAndUpdate(
      {
        _id: appointment._id,
        doctor: doctor._id,
        status: requiredCurrentStatus,
      },
      updateOperation,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedAppointment) {
      return sendError(
        res,
        409,
        'This appointment has already been updated.'
      );
    }
    await logActivity(
      req.user._id,
      `appointment_${status}: ${updatedAppointment._id}`,
      'Appointments'
    );

    const notificationTitle =
      status === 'confirmed'
        ? 'Appointment Confirmed'
        : status === 'rejected'
          ? 'Appointment Rejected'
          : 'Appointment Completed';

    const notificationMessage =
      status === 'confirmed'
        ? `Your appointment on ${appointment.appointmentDate} at ${appointment.startTime} (PKT) has been confirmed.`
        : status === 'rejected'
          ? `Your appointment request for ${appointment.appointmentDate} at ${appointment.startTime} (PKT) was rejected. You can select another slot.`
          : `Your appointment on ${appointment.appointmentDate} at ${appointment.startTime} (PKT) has been marked as completed.`;

    await notifyUser(
      appointment.patient,
      notificationTitle,
      notificationMessage,
      'appointment_update',
      appointment._id
    );

    return res.status(200).json({
      success: true,
      message:
        status === 'confirmed'
          ? 'Appointment confirmed successfully.'
          : status === 'rejected'
            ? 'Appointment rejected successfully.'
            : 'Appointment marked as completed successfully.',
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error('Update appointment status error:', error);

    return sendError(res, 500, 'Unable to update appointment status.');
  }
};
// --------------------------------------------------
// 5. PATIENT CANCELS APPOINTMENT
// PATCH /api/appointments/:id/cancel
// --------------------------------------------------

const cancelAppointment = async (req, res) => {
  try {
    const { cancellationReason } = req.body;

    const appointment = await Appointment.findOne({
      _id: req.params.id,
      patient: req.user._id,
      status: { $in: ACTIVE_STATUSES },
    });

    if (!appointment) {
      return sendError(
        res,
        404,
        'Active appointment not found.'
      );
    }

    if (
      isPastAppointment(
        appointment.appointmentDate,
        appointment.startTime
      )
    ) {
      return sendError(
        res,
        400,
        'An appointment that has already started cannot be cancelled.'
      );
    }

    const updatedAppointment = await Appointment.findOneAndUpdate(
      {
        _id: appointment._id,
        patient: req.user._id,
        status: { $in: ACTIVE_STATUSES },
      },
      {
        $set: {
          status: 'cancelled',
          cancelledBy: req.user._id,
          cancellationReason: String(
            cancellationReason || ''
          ).trim(),
        },
        $unset: {
          activeSlotKey: 1,
          activePatientDoctorDateKey: 1,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedAppointment) {
      return sendError(
        res,
        409,
        'Appointment status changed. Please refresh and try again.'
      );
    }
    await logActivity(
      req.user._id,
      `cancelled_appointment: ${updatedAppointment._id}`,
      'Appointments'
    );

    const doctor = await Doctor.findById(appointment.doctor).select(
      'userId'
    );

    if (doctor) {
      await notifyUser(
        doctor.userId,
        'Appointment Cancelled',
        `A patient cancelled the appointment scheduled for ${appointment.appointmentDate} at ${appointment.startTime} (PKT).`,
        'appointment_update',
        appointment._id
      );
    }

    await notifyUser(
      req.user._id,
      'Appointment Cancelled',
      `Your appointment scheduled for ${appointment.appointmentDate} at ${appointment.startTime} (PKT) has been cancelled.`,
      'appointment_update',
      appointment._id
    );

    return res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully.',
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error('Cancel appointment error:', error);

    return sendError(res, 500, 'Unable to cancel appointment.');
  }
};

// --------------------------------------------------
// EXPORT CONTROLLERS
// --------------------------------------------------

module.exports = {
  getAvailableSlots,
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  updateAppointmentStatus,
  cancelAppointment,
};




