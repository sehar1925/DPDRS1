
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const User = require('../models/User');
const OTP = require('../models/OTP');
const logActivity = require('../utils/logActivity');

const MAX_OTP_ATTEMPTS = 5;
const OTP_EXPIRY_MS = 10 * 60 * 1000;

// =====================================================
// 1. EMAIL VALIDATION
// =====================================================

const normalizeEmail = (email) => {
  return typeof email === 'string'
    ? email.trim().toLowerCase()
    : '';
};

const isValidEmail = (email) => {
  return (
    typeof email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
};

const resolveEmailTarget = (requestBody = {}) => {
  if (requestBody.channel === 'phone') {
    return {
      error: 'Phone-based OTP is no longer supported. Please use your registered email address.',
    };
  }

  const email = normalizeEmail(requestBody.email);

  if (!email || !isValidEmail(email)) {
    return {
      error: 'Please enter a valid registered email address.',
    };
  }

  return { email };
};

// =====================================================
// 2. FIND USER BY EMAIL
// =====================================================

const findUserByEmail = (email, selectPassword = false) => {
  let query = User.findOne({ email });

  if (selectPassword) {
    query = query.select('+password');
  }

  return query;
};

// =====================================================
// 3. OTP FILTER HELPERS
// =====================================================

const buildOtpFilter = (email, extra = {}) => {
  return {
    channel: 'email',
    purpose: 'reset_password',
    email,
    ...extra,
  };
};

const findLatestActiveOtp = async (email, extra = {}) => {
  return OTP.findOne(
    buildOtpFilter(email, {
      isUsed: false,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: MAX_OTP_ATTEMPTS },
      ...extra,
    })
  ).sort({ createdAt: -1 });
};

// Record failed OTP attempt
const recordFailedOtpAttempt = async (email) => {
  const activeOtp = await findLatestActiveOtp(email);

  if (!activeOtp) {
    return {
      locked: false,
      attemptsLeft: null,
    };
  }

  activeOtp.attempts += 1;

  if (activeOtp.attempts >= MAX_OTP_ATTEMPTS) {
    activeOtp.isUsed = true;
    await activeOtp.save();

    return {
      locked: true,
      attemptsLeft: 0,
    };
  }

  await activeOtp.save();

  return {
    locked: false,
    attemptsLeft: MAX_OTP_ATTEMPTS - activeOtp.attempts,
  };
};

// Generate secure 6-digit OTP
const generateOtp = () => {
  return crypto.randomInt(10000000, 100000000).toString();
};

// =====================================================
// 4. EMAIL OTP DELIVERY - GMAIL SMTP
// =====================================================

const sendEmailOtp = async (toEmail, otpCode) => {
  try {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      console.error('EMAIL ERROR: Gmail credentials are missing.');
      return false;
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER.trim(),
        pass: process.env.EMAIL_PASS.trim().replace(/\s/g, ''),
      },
    });

    await transporter.verify();

    console.log('Gmail SMTP connection successful.');

    const mailOptions = {
      from: `"DPDRS Healthcare" <${process.env.EMAIL_USER.trim()}>`,
      to: toEmail,
      subject: 'Your DPDRS Password Reset OTP',

      text: `
Your DPDRS OTP is: ${otpCode}

This OTP is valid for 10 minutes.

Do not share this code with anyone.

Regards,
DPDRS Healthcare Team
      `,

      html: `
        <div style="
          font-family: Arial, sans-serif;
          max-width: 500px;
          margin: auto;
          padding: 25px;
          background-color: #f4f8fb;
          border-radius: 12px;
        ">
          <div style="
            background-color: #0b3d5e;
            color: white;
            padding: 20px;
            text-align: center;
            border-radius: 8px;
          ">
            <h2>DPDRS Healthcare</h2>
            <p>Password Reset Verification</p>
          </div>

          <div style="padding: 20px; text-align: center;">
            <h3>Your One-Time Password</h3>

            <h1 style="
              color: #0d9aad;
              letter-spacing: 8px;
              font-size: 32px;
            ">
              ${otpCode}
            </h1>

            <p>This OTP is valid for <strong>10 minutes</strong>.</p>

            <p style="color: #777;">
              Please do not share this code with anyone.
            </p>
          </div>

          <div style="text-align: center; color: #777;">
            <p>Regards,</p>
            <strong>DPDRS Healthcare Team</strong>
          </div>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);

    console.log('OTP email accepted by SMTP.');
    console.log('Message ID:', info.messageId);

    return true;
  } catch (error) {
    console.error('GMAIL DELIVERY ERROR:', error.message);
    return false;
  }
};

// =====================================================
// 5. FORGOT PASSWORD
// POST /api/auth/forgot-password
// =====================================================

const forgotPassword = async (req, res) => {
  let otpRecord = null;

  try {
    const requestBody = req.body || {};
    const target = resolveEmailTarget(requestBody);

    if (target.error) {
      return res.status(400).json({
        success: false,
        message: target.error,
      });
    }

    const user = await findUserByEmail(target.email);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email address.',
      });
    }

    // Invalidate previous unused email OTPs
    await OTP.updateMany(
      buildOtpFilter(target.email, { isUsed: false }),
      { isUsed: true }
    );

    const otpCode = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    // Create email-only OTP record
    otpRecord = new OTP({
      userId: user._id,
      channel: 'email',
      purpose: 'reset_password',
      email: target.email,
      isVerified: false,
      isUsed: false,
      attempts: 0,
      expiresAt,
    });

    // Hash OTP before saving
    otpRecord.setOtpCode(otpCode);

    await otpRecord.save();

    // Send OTP only through email
    const delivered = await sendEmailOtp(target.email, otpCode);

    if (!delivered) {
      if (
        process.env.NODE_ENV === 'development' &&
        !process.env.FORCE_OTP_DELIVERY
      ) {
        return res.status(200).json({
          success: true,
          channel: 'email',
          message:
            'OTP generated for local testing. Email delivery failed. Check backend terminal for the delivery error. OTP is valid for 10 minutes.',
          devOtp: otpCode,
        });
      }

      otpRecord.isUsed = true;
      await otpRecord.save();

      return res.status(503).json({
        success: false,
        message: 'Unable to send OTP through email. Please try again later.',
      });
    }

    return res.status(200).json({
      success: true,
      channel: 'email',
      message: 'OTP sent to your registered email. It is valid for 10 minutes.',
      ...(process.env.NODE_ENV === 'development' && {
        devOtp: otpCode,
      }),
    });
  } catch (error) {
    if (otpRecord && otpRecord._id) {
      try {
        otpRecord.isUsed = true;
        await otpRecord.save();
      } catch (saveError) {
        console.error('OTP invalidation error:', saveError.message);
      }
    }

    console.error('Forgot password error:', error);

    return res.status(500).json({
      success: false,
      message: 'Something went wrong while requesting OTP.',
    });
  }
};

// =====================================================
// 6. VERIFY OTP
// POST /api/auth/verify-otp
// =====================================================

const verifyOtp = async (req, res) => {
  try {
    const requestBody = req.body || {};
    const { otpCode } = requestBody;

    const target = resolveEmailTarget(requestBody);

    if (target.error) {
      return res.status(400).json({
        success: false,
        message: target.error,
      });
    }

    if (
      typeof otpCode !== 'string' ||
      !/^\d{8}$/.test(otpCode.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid 6-digit OTP code.',
      });
    }

    const otpRecord = await findLatestActiveOtp(target.email);

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired OTP code. Please request a new OTP.',
      });
    }

    const isOtpCorrect = otpRecord.verifyOtpCode(otpCode.trim());

    if (!isOtpCorrect) {
      const attemptInfo = await recordFailedOtpAttempt(target.email);

      const message = attemptInfo.locked
        ? 'Too many invalid attempts. This OTP has been locked; please request a new one.'
        : attemptInfo.attemptsLeft !== null
          ? `Invalid OTP code (${attemptInfo.attemptsLeft} attempt(s) remaining)`
          : 'Invalid or expired OTP code';

      return res.status(400).json({
        success: false,
        message,
      });
    }

    otpRecord.isVerified = true;
    await otpRecord.save();

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully. You can now set a new password.',
    });
  } catch (error) {
    console.error('Verify OTP error:', error);

    return res.status(500).json({
      success: false,
      message: 'Something went wrong while verifying OTP.',
    });
  }
};

// =====================================================
// 7. RESET PASSWORD
// POST /api/auth/reset-password
// =====================================================

const resetPassword = async (req, res) => {
  try {
    const requestBody = req.body || {};

    const {
      otpCode,
      newPassword,
      confirmPassword,
    } = requestBody;

    const target = resolveEmailTarget(requestBody);

    if (target.error) {
      return res.status(400).json({
        success: false,
        message: target.error,
      });
    }

    if (
      typeof otpCode !== 'string' ||
      !/^\d{8}$/.test(otpCode.trim()) ||
      typeof newPassword !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid OTP code and new password are required.',
      });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'New password must contain 8 to 128 characters.',
      });
    }

    if (
      confirmPassword !== undefined &&
      newPassword !== confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: 'New password and confirm password do not match.',
      });
    }

    const otpRecord = await findLatestActiveOtp(target.email, {
      isVerified: true,
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'Please verify your OTP before resetting your password.',
      });
    }

    const isOtpCorrect = otpRecord.verifyOtpCode(otpCode.trim());

    if (!isOtpCorrect) {
      const attemptInfo = await recordFailedOtpAttempt(target.email);

      const message = attemptInfo.locked
        ? 'Too many invalid attempts. This OTP has been locked; please request a new one.'
        : 'Invalid OTP code';

      return res.status(400).json({
        success: false,
        message,
      });
    }

    const user = await findUserByEmail(target.email, true);

if (!user) {
  return res.status(404).json({
    success: false,
    message: 'User account not found.',
  });
}

// Prevent reusing the current password.
const isSamePassword = await user.comparePassword(newPassword);

if (isSamePassword) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a new password. You cannot reuse your current password.',
  });
}

user.password = newPassword;
    await user.save();

    // Consume OTP after successful password update
    otpRecord.isUsed = true;
    await otpRecord.save();

    await logActivity(
      user._id,
      'reset_password',
      'User Administration'
    );

    return res.status(200).json({
      success: true,
      message:
        'Password reset successful! You can now log in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error);

    return res.status(500).json({
      success: false,
      message: 'Something went wrong while resetting your password.',
    });
  }
};

// =====================================================
// 8. CHANGE PASSWORD
// PUT /api/auth/change-password
// =====================================================

const changePassword = async (req, res) => {
  try {
    const {
      currentPassword,
      newPassword,
      confirmPassword,
    } = req.body || {};

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message:
          'Current password, new password, and confirm password are all required.',
      });
    }

    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: 'New password must contain 8 to 128 characters.',
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password and confirm password do not match.',
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from current password.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    const isPasswordCorrect = await user.comparePassword(currentPassword);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    user.password = newPassword;
    await user.save();

    await logActivity(
      user._id,
      'change_password',
      'User Administration'
    );

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully.',
    });
  } catch (error) {
    console.error('Change password error:', error);

    return res.status(500).json({
      success: false,
      message: 'Something went wrong while changing your password.',
    });
  }
};

// =====================================================
// 9. EXPORT CONTROLLERS
// =====================================================

module.exports = {
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
};
