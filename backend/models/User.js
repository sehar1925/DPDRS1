
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Email validation
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Phone validation
const PHONE_REGEX = /^\+?[0-9\s()-]{7,20}$/;

// User Schema
const userSchema = new mongoose.Schema(
  {
    // 1. Full Name
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [3, 'Name must be at least 3 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },

    // 2. Email
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Please enter a valid email address'],
    },

    // 3. Phone Number
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      validate: {
        validator: function (value) {
          if (!PHONE_REGEX.test(value)) return false;

          const digits = value.replace(/\D/g, '');
          return digits.length >= 7 && digits.length <= 15;
        },
        message: 'Please enter a valid phone number',
      },
    },

    // 4. Password
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },

    // 5. Address
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },

    // 6. City
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
    },

    // 7. User Role
    role: {
      type: String,
      enum: ['patient', 'doctor', 'admin'],
      required: true,
      default: 'patient',
    },

    // 8. Age
    age: {
      type: Number,
      min: [1, 'Age must be greater than zero'],
      max: [120, 'Please enter a valid age'],
    },

    // 9. Date of Birth
    dateOfBirth: {
      type: Date,
      default: null,
    },

    // 10. Gender
    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other'],
    },

    // 11. Patient Onboarding Completion
    patientOnboardingCompleted: {
      type: Boolean,
      default: false,
    },
          // 12. Doctor Onboarding Completion
      doctorOnboardingCompleted: {
        type: Boolean,
        default: false,
      },

    // 13. Email Verification
    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    // 14. Account Status
    accountStatus: {
      type: String,
      enum: [
        'active',
        'pending_review',
        'suspended',
        'deactivated',
      ],
      default: 'active',
    },

    // 15. Account Deactivation Date
    deactivatedAt: {
      type: Date,
      default: null,
    },

    // 16. Mobile Push Notification Tokens
    pushTokens: {
      type: [String],
      default: [],
    },

    // 17. Notification Preferences
    notificationPreferences: {
      email: {
        type: Boolean,
        default: true,
      },
      sms: {
        type: Boolean,
        default: true,
      },
      push: {
        type: Boolean,
        default: true,
      },
    },
  },
  {
    timestamps: true,
  }
);

// 18. Hash Password Before Saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// 19. Compare Entered Password With Hashed Password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// 20. Export User Model
const User = mongoose.model('User', userSchema);

module.exports = User;
