
const express = require('express');
const router = express.Router();

const { protect, authorize } = require('../middleware/authMiddleware');

const {
  getAvailableSlots,
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  updateAppointmentStatus,
  cancelAppointment,
} = require('../controllers/appointmentController');
// Patient routes
router.get('/:doctorId/slots', protect, authorize('patient'), getAvailableSlots);
router.post('/', protect, authorize('patient'), createAppointment);
router.get('/my', protect, authorize('patient'), getMyAppointments);
router.patch('/:id/cancel', protect, authorize('patient'), cancelAppointment);

// Doctor routes
router.get(
  '/doctor',
  protect,
  authorize('doctor'),
  getDoctorAppointments
);

router.patch(
  '/:id/status',
  protect,
  authorize('doctor'),
  updateAppointmentStatus
);

module.exports = router;
