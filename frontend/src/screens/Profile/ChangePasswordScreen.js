
import React, { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiRequest } from '../../api/client';

// ==========================================
// COLORS
// ==========================================


const COLORS = {
  primary: '#8B72AD',
  secondary: '#A18ABD',
  background: '#F7F4EE',
  white: '#FFFFFF',
  text: '#59466F',
  muted: '#777080',
  border: '#E8E0ED',
  lightBlue: '#EAE2F3',
  lightTeal: '#F0EAF5',
  lightRed: '#FCE8E8',
  success: '#648B78',
  warning: '#C89555',
  danger: '#C96B70',
};

// ==========================================
// PASSWORD INPUT COMPONENT
// ==========================================

const PasswordInput = ({
  label,
  placeholder,
  value,
  onChangeText,
  visible,
  onToggleVisibility,
  error,
}) => {
  return (
    <View style={styles.inputGroup}>
      <Text style={[
        styles.inputLabel,
        error && styles.errorLabel,
      ]}>
        {label}
      </Text>

      <View
        style={[
          styles.passwordInputContainer,
          error && styles.inputError,
        ]}
      >
        <Ionicons
          name="lock-closed-outline"
          size={19}
          color={error ? COLORS.danger : COLORS.muted}
        />

        <TextInput
          style={[
            styles.passwordInput,
            Platform.OS === 'web' && styles.webInputClean,
          ]}
          placeholder={placeholder}
          placeholderTextColor={COLORS.muted}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          underlineColorAndroid="transparent"
          selectionColor={COLORS.secondary}
        />

        <TouchableOpacity
          onPress={onToggleVisibility}
          style={styles.eyeButton}
          activeOpacity={0.7}
        >
          <Ionicons
            name={visible ? 'eye-off-outline' : 'eye-outline'}
            size={21}
            color={COLORS.muted}
          />
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.errorContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={COLORS.danger}
          />

          <Text style={styles.errorText}>
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

// ==========================================
// MAIN SCREEN
// ==========================================

const ChangePasswordScreen = ({ navigation }) => {

  // ========================================
  // STATES
  // ========================================

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);

  const [errors, setErrors] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // ========================================
  // VALIDATION
  // ========================================

  const validateForm = () => {
    const newErrors = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    };

    if (!currentPassword) {
      newErrors.currentPassword =
        'Please enter your current password.';
    }

    if (!newPassword) {
      newErrors.newPassword =
        'Please enter your new password.';
    } else if (newPassword.length < 8) {
      newErrors.newPassword =
        'Password must contain at least 8 characters.';
    } else if (newPassword === currentPassword) {
      newErrors.newPassword =
        'New password must be different from your current password.';
    }

    if (!confirmPassword) {
      newErrors.confirmPassword =
        'Please confirm your new password.';
    } else if (newPassword !== confirmPassword) {
      newErrors.confirmPassword =
        'New password and confirm password do not match.';
    }

    setErrors(newErrors);

    return !Object.values(newErrors).some(
      error => error !== ''
    );
  };

  // ========================================
  // CURRENT PASSWORD CHANGE
  // ========================================

  const handleCurrentPasswordChange = (value) => {
    setCurrentPassword(value);

    let newPasswordError = '';

    if (newPassword && newPassword.length < 8) {
      newPasswordError =
        'Password must contain at least 8 characters.';
    } else if (newPassword && newPassword === value) {
      newPasswordError =
        'New password must be different from your current password.';
    }

    setErrors(prev => ({
      ...prev,
      currentPassword: '',
      newPassword: newPasswordError,
    }));
  };

  // ========================================
  // NEW PASSWORD CHANGE
  // ========================================

  const handleNewPasswordChange = (value) => {
    setNewPassword(value);

    let newPasswordError = '';

    if (value && value.length < 8) {
      newPasswordError =
        'Password must contain at least 8 characters.';
    } else if (value && value === currentPassword) {
      newPasswordError =
        'New password must be different from your current password.';
    }

    setErrors(prev => ({
      ...prev,
      newPassword: newPasswordError,
      confirmPassword:
        confirmPassword && value !== confirmPassword
          ? 'New password and confirm password do not match.'
          : '',
    }));
  };

  // ========================================
  // CONFIRM PASSWORD CHANGE
  // ========================================

  const handleConfirmPasswordChange = (value) => {
    setConfirmPassword(value);

    setErrors(prev => ({
      ...prev,
      confirmPassword:
        value && value !== newPassword
          ? 'New password and confirm password do not match.'
          : '',
    }));
  };

  // ========================================
  // FORGOT PASSWORD NAVIGATION
  // ========================================

  const handleForgotPassword = () => {
    if (loading) return;

    navigation.navigate('ForgotPassword');
  };

  // ========================================
  // PASSWORD REQUIREMENTS
  // ========================================

  const isMinimumLength = newPassword.length >= 8;

  const isDifferentPassword =
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    currentPassword !== newPassword;

  const isPasswordMatching =
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    newPassword === confirmPassword;

  // ========================================
  // CHANGE PASSWORD API
  // ========================================

  const handleChangePassword = async () => {
    if (loading) return;

    if (!validateForm()) return;

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert(
          'Session Expired',
          'Please login again to change your password.'
        );

        return;
      }

      const response = await apiRequest(
        '/api/auth/change-password',
        'PUT',
        {
          currentPassword,
          newPassword,
          confirmPassword,
        },
        token
      );

      // Incorrect current password: show inline error

      if (response.status === 401) {
        setErrors(prev => ({
          ...prev,
          currentPassword:
            response.data?.message || 'Current password is incorrect.',
        }));

        return;
      }

      if (!response.ok || !response.data?.success) {
        Alert.alert(
          'Unable to Change Password',
          response.data?.message ||
            'Something went wrong. Please try again.'
        );

        return;
      }

      // Clear password fields after success

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);

      setErrors({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });

      Alert.alert(
        'Password Updated',
        'Your password has been changed successfully.',
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );

    } catch (error) {
      console.error('Change Password Error:', error);

      Alert.alert(
        'Connection Error',
        'Unable to connect to the server. Please check your connection and try again.'
      );

    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // UI
  // ========================================

  return (
    <SafeAreaView style={styles.safeArea}>

      <StatusBar
        backgroundColor={COLORS.white}
        barStyle="dark-content"
      />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >

        {/* HEADER */}

        <View style={styles.header}>

          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            disabled={loading}
          >
            <Ionicons
              name="arrow-back"
              size={22}
              color={COLORS.primary}
            />
          </TouchableOpacity>

          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>
              Change Password
            </Text>

            <Text style={styles.headerSubtitle}>
              Update your account password
            </Text>
          </View>

        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* SECURITY SECTION */}

          <View style={styles.securitySection}>

            <View style={styles.securityIcon}>
              <Ionicons
                name="shield-checkmark-outline"
                size={42}
                color={COLORS.secondary}
              />
            </View>

            <Text style={styles.mainTitle}>
              Keep Your Account Secure
            </Text>

            <Text style={styles.mainDescription}>
              Create a strong password to protect your personal
              and medical information.
            </Text>

          </View>

          {/* FORM CARD */}

          <View style={styles.formCard}>

            <Text style={styles.sectionTitle}>
              Update Your Password
            </Text>

            <Text style={styles.sectionDescription}>
              Enter your current password and choose a new one.
            </Text>

            {/* CURRENT PASSWORD */}

            <PasswordInput
              label="Current Password"
              placeholder="Enter current password"
              value={currentPassword}
              onChangeText={handleCurrentPasswordChange}
              visible={showCurrent}
              onToggleVisibility={() =>
                setShowCurrent(prev => !prev)
              }
              error={errors.currentPassword}
            />

            {/* FORGOT PASSWORD LINK */}

            <TouchableOpacity
              style={styles.forgotPasswordButton}
              onPress={handleForgotPassword}
              disabled={loading}
              activeOpacity={0.7}
            >
              <Ionicons
                name="help-circle-outline"
                size={17}
                color={COLORS.secondary}
              />

              <Text style={styles.forgotPasswordText}>
                Forgot your current password?
              </Text>
            </TouchableOpacity>

            {/* NEW PASSWORD */}

            <PasswordInput
              label="New Password"
              placeholder="Enter new password"
              value={newPassword}
              onChangeText={handleNewPasswordChange}
              visible={showNew}
              onToggleVisibility={() =>
                setShowNew(prev => !prev)
              }
              error={errors.newPassword}
            />

            {/* CONFIRM PASSWORD */}

            <PasswordInput
              label="Confirm New Password"
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChangeText={handleConfirmPasswordChange}
              visible={showConfirm}
              onToggleVisibility={() =>
                setShowConfirm(prev => !prev)
              }
              error={errors.confirmPassword}
            />

            {/* PASSWORD REQUIREMENTS */}

            <View style={styles.requirementsCard}>

              <View style={styles.requirementHeading}>
                <Ionicons
                  name="information-circle-outline"
                  size={19}
                  color={COLORS.secondary}
                />

                <Text style={styles.requirementTitle}>
                  Password Requirements
                </Text>
              </View>

              <View style={styles.requirementRow}>
                <Ionicons
                  name={
                    isMinimumLength
                      ? 'checkmark-circle'
                      : 'ellipse-outline'
                  }
                  size={16}
                  color={
                    isMinimumLength
                      ? COLORS.success
                      : COLORS.muted
                  }
                />

                <Text style={styles.requirementText}>
                  At least 8 characters
                </Text>
              </View>

              <View style={styles.requirementRow}>
                <Ionicons
                  name={
                    isDifferentPassword
                      ? 'checkmark-circle'
                      : 'ellipse-outline'
                  }
                  size={16}
                  color={
                    isDifferentPassword
                      ? COLORS.success
                      : COLORS.muted
                  }
                />

                <Text style={styles.requirementText}>
                  New password must be different from current password
                </Text>
              </View>

              <View style={styles.requirementRow}>
                <Ionicons
                  name={
                    isPasswordMatching
                      ? 'checkmark-circle'
                      : 'ellipse-outline'
                  }
                  size={16}
                  color={
                    isPasswordMatching
                      ? COLORS.success
                      : COLORS.muted
                  }
                />

                <Text style={styles.requirementText}>
                  Both new password fields must match
                </Text>
              </View>

            </View>

            {/* UPDATE PASSWORD BUTTON */}

            <TouchableOpacity
              style={[
                styles.submitButton,
                loading && styles.disabledButton,
              ]}
              onPress={handleChangePassword}
              disabled={loading}
              activeOpacity={0.8}
            >

              {loading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons
                    name="lock-closed-outline"
                    size={19}
                    color={COLORS.white}
                  />

                  <Text style={styles.submitButtonText}>
                    Update Password
                  </Text>
                </>
              )}

            </TouchableOpacity>

            {/* CANCEL BUTTON */}

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => navigation.goBack()}
              disabled={loading}
            >
              <Text style={styles.cancelButtonText}>
                Cancel
              </Text>
            </TouchableOpacity>

          </View>

          {/* SECURITY NOTE */}

          <View style={styles.securityNote}>

            <Ionicons
              name="shield-checkmark-outline"
              size={21}
              color={COLORS.success}
            />

            <Text style={styles.securityNoteText}>
              Your password is securely stored using password
              hashing. Never share your password with anyone.
            </Text>

          </View>

          {/* FOOTER */}

          <Text style={styles.footerText}>
            DPDRS • Your Health Companion
          </Text>

        </ScrollView>

      </KeyboardAvoidingView>

    </SafeAreaView>
  );
};

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({

  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  keyboardContainer: {
    flex: 1,
  },

  // HEADER

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerText: {
    marginLeft: 13,
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
  },

  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },

  // SCROLL

  scrollContent: {
    padding: 18,
    paddingBottom: 35,
  },

  // SECURITY SECTION

  securitySection: {
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 23,
  },

  securityIcon: {
    width: 85,
    height: 85,
    borderRadius: 25,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },

  mainTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primary,
    textAlign: 'center',
  },

  mainDescription: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 8,
    paddingHorizontal: 12,
  },

  // FORM CARD

  formCard: {
    backgroundColor: COLORS.white,
    borderRadius: 17,
    padding: 19,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.primary,
  },

  sectionDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 6,
    marginBottom: 8,
  },

  // INPUTS

  inputGroup: {
    marginTop: 17,
  },

  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 8,
  },

  errorLabel: {
    color: COLORS.danger,
  },

  passwordInputContainer: {
    height: 51,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },

  passwordInput: {
    flex: 1,
    height: 48,
    paddingHorizontal: 10,
    paddingVertical: 0,
    color: COLORS.text,
    fontSize: 13,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },

  webInputClean: {
    outlineStyle: 'none',
    outlineWidth: 0,
    boxShadow: 'none',
  },

  inputError: {
    borderColor: COLORS.danger,
    borderWidth: 1.5,
    backgroundColor: COLORS.lightRed,
  },

  errorContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 2,
    gap: 5,
  },

  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 11,
    lineHeight: 16,
  },

  eyeButton: {
    padding: 5,
  },

  // FORGOT PASSWORD

  forgotPasswordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 10,
    marginBottom: 2,
    gap: 5,
    paddingVertical: 4,
  },

  forgotPasswordText: {
    color: COLORS.secondary,
    fontSize: 11,
    fontWeight: '700',
  },

  // REQUIREMENTS

  requirementsCard: {
    backgroundColor: COLORS.lightBlue,
    padding: 13,
    borderRadius: 11,
    marginTop: 20,
  },

  requirementHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },

  requirementTitle: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },

  requirementRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 8,
  },

  requirementText: {
    flex: 1,
    fontSize: 11,
    color: COLORS.text,
    lineHeight: 16,
  },

  // BUTTONS

  submitButton: {
    height: 51,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    marginTop: 23,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },

  disabledButton: {
    opacity: 0.65,
  },

  submitButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },

  cancelButton: {
    alignItems: 'center',
    padding: 14,
    marginTop: 3,
  },

  cancelButtonText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },

  // SECURITY NOTE

  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E8F7F1',
    padding: 14,
    borderRadius: 12,
    marginTop: 20,
  },

  securityNoteText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 10,
    lineHeight: 16,
  },

  // FOOTER

  footerText: {
    color: COLORS.muted,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 25,
  },

});

export default ChangePasswordScreen;
