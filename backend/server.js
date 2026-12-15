
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const path = require('path');

const connectDB = require('./config/db');

dotenv.config();

// Firebase Admin
const { messaging } = require('./config/firebase');
const diseasePredictionRoutes = require('./routes/diseasePredictionRoutes');

const app = express();


// Make Firebase Messaging accessible to API routes
app.locals.firebaseMessaging = messaging;

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(cors());

app.use(express.json());

app.use(express.urlencoded({ extended: true }));

// ==========================================
// MEDICAL REPORT FILE STORAGE
// ==========================================

app.use(
  '/uploads',
  express.static(
    path.join(__dirname, 'uploads')
  )
);

// ==========================================
// API ROUTES
// ==========================================

// Authentication Routes
app.use('/api/auth', require('./routes/authRoutes'));
// Admin Routes
app.use('/api/admin', require('./routes/adminRoutes'));

// Profile Management Routes
app.use('/api/profile', require('./routes/profileRoutes'));

// Account Management Routes
app.use('/api/account', require('./routes/accountRoutes'));

// Medical Records Routes
app.use('/api/medical-records', require('./routes/medicalRecordRoutes'));
// Appointment Routes
app.use('/api/appointments', require('./routes/appointmentRoutes'));
app.use('/api/follow-ups', require('./routes/followUpRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
// Doctor Recommendation Routes
app.use('/api/doctors', require('./routes/doctorRoutes'));

// Disease Prediction Route
app.use('/api/disease-prediction', diseasePredictionRoutes);


// ==========================================
// HOME ROUTE
// ==========================================

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'DPDRS Backend API is running on Localhost!',
  });
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'DPDRS API is healthy',
  });
});

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log('================================');
      console.log('DPDRS Backend Started');
      console.log(`Server running on port ${PORT}`);
      console.log(`API: http://localhost:${PORT}`);
      console.log(`Uploads: http://localhost:${PORT}/uploads`);
      console.log('MongoDB connection ready');

      if (messaging) {
        console.log('Firebase Messaging ready');
      }

      console.log('================================');
    });

  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
};

startServer();

