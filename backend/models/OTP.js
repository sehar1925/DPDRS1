
const mongoose = require('mongoose');
const crypto = require('crypto');

const otpSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Password recovery OTP is email-only.
    channel: {
      type: String,
      enum: ['email'],
      required: true,
    },

    purpose: {
      type: String,
      enum: ['reset_password', 'verify_account', 'login_2fa'],
      default: 'reset_password',
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },

    // OTP plain text mein nahi, hash form mein save hoga.
    otpCode: {
      type: String,
      required: true,
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    isUsed: {
      type: Boolean,
      default: false,
    },

    attempts: {
      type: Number,
      default: 0,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: {
        expires: 0,
      },
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// OTP HASH GENERATION
// ==========================================

otpSchema.methods.setOtpCode = function (plainOtp) {
  this.otpCode = crypto
    .createHash('sha256')
    .update(String(plainOtp))
    .digest('hex');
};

// ==========================================
// OTP HASH VERIFICATION
// ==========================================

otpSchema.methods.verifyOtpCode = function (enteredOtp) {
  const enteredHash = crypto
    .createHash('sha256')
    .update(String(enteredOtp))
    .digest('hex');

  const storedHash = this.otpCode;

  if (!storedHash || storedHash.length !== enteredHash.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(storedHash, 'hex'),
    Buffer.from(enteredHash, 'hex')
  );
};

// ==========================================
// OTP VALIDITY CHECK
// ==========================================

otpSchema.methods.isValid = function () {
  return (
    !this.isUsed &&
    this.attempts < 5 &&
    this.expiresAt > new Date()
  );
};

// ==========================================
// DATABASE INDEXES
// ==========================================

otpSchema.index({
  email: 1,
  isUsed: 1,
  expiresAt: 1,
});

module.exports = mongoose.model('OTP', otpSchema);
