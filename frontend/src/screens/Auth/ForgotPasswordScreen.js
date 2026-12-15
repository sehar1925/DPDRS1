
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { apiRequest } from '../../api/client';
import DPDRSMessage from '../../components/DPDRSMessage';

const ERROR_COLOR = colors?.error || '#DC2626';
const ERROR_BG = '#FEF2F2';
const SCREEN_BG = '#EEF4F6';
const FORM_CARD_BG = '#FCFDFE';
const FIELD_BG = '#F4F8FA';
const PRIMARY_ACCENT = colors?.primary || '#0F766E';

const ForgotPasswordScreen = ({ navigation }) => {
  const [step, setStep] = useState(1);

  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [infoBanner, setInfoBanner] = useState('');
  const [messageModal, setMessageModal] = useState({
  visible: false,
  type: 'info',
  title: '',
  message: '',
  confirmText: 'OK',
  onConfirm: null,
});

  const clearFieldError = (key) => {
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  // Email-only recovery payload
  const getTargetPayload = () => ({
    email: email.trim().toLowerCase(),
  });

  // ==========================================
  // STEP 1: EMAIL VALIDATION
  // ==========================================

  const validateStep1 = () => {
    const e = {};
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      e.email = 'Email address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      e.email = 'Please enter a valid email address';
    }

    return e;
  };

  // ==========================================
  // STEP 2: OTP VALIDATION
  // ==========================================

  const validateStep2 = () => {
    const e = {};

    if (!otpCode.trim()) {
      e.otpCode = 'OTP code is required';
    } else if (!/^\d{8}$/.test(otpCode.trim())) {
  e.otpCode = 'OTP must contain exactly 8 digits';
}

    return e;
  };

  // ==========================================
  // STEP 3: PASSWORD VALIDATION
  // ==========================================

  const validateStep3 = () => {
    const e = {};

    if (!newPassword) {
      e.newPassword = 'New password is required';
    } else if (newPassword.length < 8) {
      e.newPassword = 'Password must be at least 8 characters';
    } else if (newPassword.length > 128) {
      e.newPassword = 'Password cannot exceed 128 characters';
    }

    if (!confirmPassword) {
      e.confirmPassword = 'Please confirm your new password';
    } else if (newPassword !== confirmPassword) {
      e.confirmPassword = 'Passwords do not match';
    }

    return e;
  };

  // ==========================================
  // SEND EMAIL OTP
  // ==========================================

  const handleSendOtp = async () => {
    const e = validateStep1();

    if (Object.keys(e).length > 0) {
      setErrors(e);
      return;
    }

    setLoading(true);
    setInfoBanner('');
    setErrors({});

    try {
      const { ok, data } = await apiRequest(
        '/api/auth/forgot-password',
        'POST',
        getTargetPayload()
      );

      if (ok && data?.success) {
        const devHint = data?.devOtp
          ? ` (Test OTP: ${data.devOtp})`
          : '';

        setInfoBanner(
          (data?.message || 'OTP sent successfully.') + devHint
        );

        setOtpCode('');
        setStep(2);
        return;
      }

      setErrors({
        email: data?.message || 'Could not send OTP',
      });
    } catch (err) {
      Alert.alert(
        'Connection Error',
        'Could not reach server. Please check your network and backend URL.'
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // VERIFY EMAIL OTP
  // ==========================================

  const handleVerifyOtp = async () => {
    const e = validateStep2();

    if (Object.keys(e).length > 0) {
      setErrors(e);
      return;
    }

    setLoading(true);
    setErrors({});

    try {
      const { ok, data } = await apiRequest(
        '/api/auth/verify-otp',
        'POST',
        {
          ...getTargetPayload(),
          otpCode: otpCode.trim(),
        }
      );

      if (ok && data?.success) {
        setInfoBanner(
          data?.message || 'OTP verified. Set your new password.'
        );

        setStep(3);
        return;
      }

      setErrors({
        otpCode: data?.message || 'Invalid or expired OTP',
      });
    } catch (err) {
      Alert.alert(
        'Connection Error',
        'Could not verify OTP right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

      // ==========================================
  // RESET PASSWORD
  // ==========================================

  const handleResetPassword = async () => {
    const e = validateStep3();

    if (Object.keys(e).length > 0) {
      setErrors(e);
      return;
    }

    setLoading(true);
    setErrors({});

    try {
      const { ok, data } = await apiRequest(
        '/api/auth/reset-password',
        'POST',
        {
          ...getTargetPayload(),
          otpCode: otpCode.trim(),
          newPassword,
          confirmPassword,
        }
      );

      if (ok && data?.success) {
        setMessageModal({
          visible: true,
          type: 'success',
          title: 'Password Reset Successful',
          message:
            data?.message ||
            'Your password has been reset successfully. Please log in with your new password.',
          confirmText: 'Go to Login',
          onConfirm: () => {
            setMessageModal((prev) => ({
              ...prev,
              visible: false,
            }));

            navigation.replace('Login');
          },
        });

        return;
      }

      setMessageModal({
        visible: true,
        type: 'error',
        title: 'Password Reset Failed',
        message: data?.message || 'Unable to reset password.',
        confirmText: 'OK',
        onConfirm: () => {
          setMessageModal((prev) => ({
            ...prev,
            visible: false,
          }));
        },
      });
    } catch (err) {
      setMessageModal({
        visible: true,
        type: 'error',
        title: 'Connection Error',
        message:
          'Could not reset your password. Please check your connection and try again.',
        confirmText: 'OK',
        onConfirm: () => {
          setMessageModal((prev) => ({
            ...prev,
            visible: false,
          }));
        },
      });
    } finally {
      setLoading(false);
    }
  };
 
  // ==========================================
  // REUSABLE INPUT COMPONENT
  // ==========================================

  const renderInputBox = ({
    fieldKey,
    label,
    value,
    onChangeText,
    icon,
    keyboardType = 'default',
    secure = false,
    showToggle = false,
    showValue = false,
    onToggle,
    placeholder,
    autoCapitalize = 'none',
    maxLength,
  }) => {
    const hasError = Boolean(errors[fieldKey]);
    const isFocused = focusedField === fieldKey;

    const iconColor = hasError
      ? ERROR_COLOR
      : isFocused
        ? PRIMARY_ACCENT
        : colors.textSecondary;

    return (
      <View style={styles.fieldGroup}>
        <Text style={[styles.label, hasError && styles.labelError]}>
          {label}
        </Text>

        <View
          style={[
            styles.inputRow,
            isFocused && styles.inputRowFocused,
            hasError && styles.inputRowError,
          ]}
        >
          <Ionicons name={icon} size={18} color={iconColor} />

          <TextInput
            style={[
              styles.input,
              Platform.OS === 'web' && styles.webInputClean,
            ]}
            value={value}
            onChangeText={(text) => {
              onChangeText(text);
              clearFieldError(fieldKey);
            }}
            onFocus={() => setFocusedField(fieldKey)}
            onBlur={() =>
              setFocusedField((prev) =>
                prev === fieldKey ? null : prev
              )
            }
            keyboardType={keyboardType}
            secureTextEntry={secure && !showValue}
            autoCapitalize={autoCapitalize}
            underlineColorAndroid="transparent"
            selectionColor={PRIMARY_ACCENT}
            placeholder={placeholder}
            placeholderTextColor={colors.textSecondary}
            maxLength={maxLength}
          />

          {showToggle && (
            <TouchableOpacity
              onPress={onToggle}
              hitSlop={{
                top: 8,
                bottom: 8,
                left: 8,
                right: 8,
              }}
              style={
                Platform.OS === 'web'
                  ? styles.webClickable
                  : undefined
              }
            >
              <Ionicons
                name={
                  showValue
                    ? 'eye-off-outline'
                    : 'eye-outline'
                }
                size={19}
                color={
                  hasError
                    ? ERROR_COLOR
                    : colors.textSecondary
                }
              />
            </TouchableOpacity>
          )}
        </View>

        {hasError && (
          <View style={styles.errorRow}>
            <Ionicons
              name="alert-circle"
              size={14}
              color={ERROR_COLOR}
            />
            <Text style={styles.errorText}>
              {errors[fieldKey]}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // ==========================================
  // SCREEN UI
  // ==========================================

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerWrapper}>
          {/* Header */}

          <View style={styles.header}>
            <TouchableOpacity
              style={[
                styles.backButton,
                Platform.OS === 'web' && styles.webClickable,
              ]}
              onPress={() =>
                step > 1
                  ? setStep((s) => s - 1)
                  : navigation.goBack()
              }
            >
              <Ionicons
                name="arrow-back"
                size={20}
                color={colors.textPrimary}
              />
            </TouchableOpacity>

            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>
                Forgot Password
              </Text>

              <Text style={styles.subtitle}>
                Step {step} of 3 — Recover via Email OTP
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            {/* STEP 1: EMAIL INPUT */}

            {step === 1 && (
              <>
                <Text style={styles.label}>
                  Enter Your Registered Email
                </Text>

                {renderInputBox({
                  fieldKey: 'email',
                  label: 'Email Address',
                  value: email,
                  onChangeText: setEmail,
                  icon: 'mail-outline',
                  keyboardType: 'email-address',
                  placeholder: 'name@example.com',
                  autoCapitalize: 'none',
                })}

                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[
                    styles.primaryButton,
                    loading && styles.buttonDisabled,
                    Platform.OS === 'web' && styles.webClickable,
                  ]}
                  onPress={handleSendOtp}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.textLight} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      Send OTP
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {/* STEP 2: OTP VERIFICATION */}

            {step === 2 && (
              <>
                {infoBanner ? (
                  <View style={styles.infoBox}>
                    <Ionicons
                      name="information-circle-outline"
                      size={18}
                      color={PRIMARY_ACCENT}
                    />

                    <Text style={styles.infoText}>
                      {infoBanner}
                    </Text>
                  </View>
                ) : null}

                {renderInputBox({
                  fieldKey: 'otpCode',
                  label: 'Enter 8-Digit OTP',
                  value: otpCode,
                  onChangeText: (value) =>
                    setOtpCode(
                     value.replace(/\D/g, '').slice(0, 8)
                    ),
                  icon: 'keypad-outline',
                  keyboardType: 'number-pad',
                  placeholder: 'Enter 8-digit OTP',
                  maxLength: 8,
                })}

                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[
                    styles.primaryButton,
                    loading && styles.buttonDisabled,
                    Platform.OS === 'web' && styles.webClickable,
                  ]}
                  onPress={handleVerifyOtp}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.textLight} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      Verify OTP
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.linkCenterBtn,
                    Platform.OS === 'web' && styles.webClickable,
                  ]}
                  onPress={handleSendOtp}
                  disabled={loading}
                >
                  <Text style={styles.linkBold}>
                    Resend OTP
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* STEP 3: SET NEW PASSWORD */}

            {step === 3 && (
              <>
                {renderInputBox({
                  fieldKey: 'newPassword',
                  label: 'New Password',
                  value: newPassword,
                  onChangeText: setNewPassword,
                  icon: 'lock-closed-outline',
                  secure: true,
                  showToggle: true,
                  showValue: showNewPassword,
                  onToggle: () =>
                    setShowNewPassword((v) => !v),
                  placeholder: 'At least 8 characters',
                  maxLength: 128,
                })}

                {renderInputBox({
                  fieldKey: 'confirmPassword',
                  label: 'Confirm New Password',
                  value: confirmPassword,
                  onChangeText: setConfirmPassword,
                  icon: 'shield-checkmark-outline',
                  secure: true,
                  showToggle: true,
                  showValue: showConfirmPassword,
                  onToggle: () =>
                    setShowConfirmPassword((v) => !v),
                  placeholder: 'Re-enter new password',
                  maxLength: 128,
                })}

                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[
                    styles.primaryButton,
                    loading && styles.buttonDisabled,
                    Platform.OS === 'web' && styles.webClickable,
                  ]}
                  onPress={handleResetPassword}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.textLight} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      Reset Password
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* FOOTER */}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>
              Remembered your password?
            </Text>

            <TouchableOpacity
              onPress={() => navigation.navigate('Login')}
              style={
                Platform.OS === 'web'
                  ? styles.webClickable
                  : undefined
              }
            >
              <Text style={styles.footerLink}>
                Back to Login
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      <DPDRSMessage
        visible={messageModal.visible}
        type={messageModal.type}
        title={messageModal.title}
        message={messageModal.message}
        confirmText={messageModal.confirmText}
        onConfirm={messageModal.onConfirm}
      />
    </KeyboardAvoidingView>
  );
};

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  flexOne: { flex: 1 },

  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 32,
    paddingBottom: 36,
  },

  innerWrapper: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: FORM_CARD_BG,
    borderWidth: 1,
    borderColor: '#D6E2E8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerTextWrap: {
    marginLeft: 12,
    flex: 1,
  },

  title: {
    ...typography?.heading,
    fontSize: typography?.fontSize?.xxl || 24,
    fontWeight: typography?.fontWeight?.bold || '700',
    color: colors.textPrimary,
  },

  subtitle: {
    ...typography?.body,
    fontSize: typography?.fontSize?.sm || 13,
    color: colors.textSecondary,
    marginTop: 2,
  },

  card: {
    backgroundColor: FORM_CARD_BG,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: '#DCE6EC',
    shadowColor: PRIMARY_ACCENT,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },

  fieldGroup: {
    marginBottom: 14,
  },

  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 6,
  },

  labelError: {
    color: ERROR_COLOR,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FIELD_BG,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#DCE6EC',
    paddingHorizontal: 12,
    minHeight: 48,
  },

  inputRowFocused: {
    borderColor: PRIMARY_ACCENT,
    backgroundColor: '#FFFFFF',
  },

  inputRowError: {
    borderColor: ERROR_COLOR,
    borderWidth: 1.5,
    backgroundColor: ERROR_BG,
  },

  input: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    color: colors.textPrimary,
    fontSize: 14,
  },

  webInputClean: {
    outlineStyle: 'none',
    outlineWidth: 0,
    boxShadow: 'none',
  },

  webClickable: {
    cursor: 'pointer',
  },

  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    paddingHorizontal: 2,
  },

  errorText: {
    color: ERROR_COLOR,
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 5,
    flex: 1,
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FIELD_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6EC',
    padding: 12,
    marginBottom: 14,
    gap: 8,
  },

  infoText: {
    flex: 1,
    fontSize: 12,
    color: colors.textPrimary,
  },

  primaryButton: {
    backgroundColor: PRIMARY_ACCENT,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  primaryButtonText: {
    color: colors.textLight,
    fontSize: 15,
    fontWeight: '700',
  },

  linkCenterBtn: {
    alignItems: 'center',
    marginTop: 14,
  },

  linkBold: {
    color: PRIMARY_ACCENT,
    fontSize: 13,
    fontWeight: '700',
  },

  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },

  footerText: {
    color: colors.textSecondary,
    fontSize: 13,
  },

  footerLink: {
    color: PRIMARY_ACCENT,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 5,
  },
});

export default ForgotPasswordScreen;
