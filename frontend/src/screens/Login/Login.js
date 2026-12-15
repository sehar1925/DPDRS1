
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerForPushNotifications } from '../../services/notificationService';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { apiRequest } from '../../api/client';

// ---------- Theme Constants ----------

const ERROR_COLOR = colors?.error || '#DC2626';
const ERROR_BG = '#FEF2F2';

const SCREEN_BG = '#EEF4F6';
const FORM_CARD_BG = '#FCFDFE';
const FIELD_BG = '#F4F8FA';

const PRIMARY_ACCENT = colors?.primary || '#0F766E';

// ---------- Login Component ----------

const Login = ({ navigation }) => {

  // ---------- States ----------

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [focusedField, setFocusedField] = useState(null);

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);


  // ---------- Clear Field Errors ----------

  const clearFieldError = (key) => {
    setErrors((previousErrors) => {
      const updatedErrors = { ...previousErrors };
      delete updatedErrors[key];
      return updatedErrors;
    });
  };


  // ---------- Input Validation ----------

  const validate = () => {

    const nextErrors = {};

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      nextErrors.email = 'Email address is required';
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      nextErrors.email = 'Please enter a valid email address';
    }

    if (!password) {
      nextErrors.password = 'Password is required';
    }

    return nextErrors;
  };


  // ---------- Post Login Navigation ----------

  const resolvePostLoginRoute = (data) => {

    const role = data?.user?.role;

    const isComplete =
      data?.isProfileComplete !== undefined
        ? Boolean(data.isProfileComplete)
        : false;

    if (role === 'admin') {
         return 'AdminDashboard';
        }

    if (role === 'patient') {
      return isComplete
        ? 'PatientDashboard'
        : 'PatientOnboarding';
    }

    if (role === 'doctor') {
      return isComplete
        ? 'DoctorDashboard'
        : 'DoctorOnboarding';
    }

    throw new Error('Invalid account role received from server.');
  };


  // ---------- Login Function ----------

  const handleLogin = async () => {

    if (loading) return;

    const validationErrors = validate();

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setLoading(true);

    try {

      // 1. Send Login Request

      const response = await apiRequest(
        '/api/auth/login',
        'POST',
        {
          email: email.trim().toLowerCase(),
          password,
          rememberMe,
        }
      );

      const { ok, status, data } = response || {};
      console.log('LOGIN USER ROLE:', data?.user?.role);
      console.log('LOGIN USER ID:', data?.user?._id);

      // 2. Check Server Response

      if (!ok || !data?.success) {

        if (status === 401) {
          setErrors({
            email: ' ',
            password: data?.message || 'Invalid email or password.',
          });
          return;
        }

        if (status === 403) {
          Alert.alert(
            'Account Restricted',
            data?.message ||
              'Your account is not currently allowed to sign in.'
          );
          return;
        }

        if (status === 400 && data?.errors) {
          setErrors(data.errors);
          return;
        }

        Alert.alert(
          'Login Failed',
          data?.message || 'Unable to sign in. Please try again.'
        );

        return;
      }

      // 3. Validate Login Response

      if (!data.token || !data.user?._id || !data.user?.role) {
        throw new Error(
          'Server response is missing token or user information.'
        );
      }

      // 4. Determine Destination Before Saving Session

      const targetRoute = resolvePostLoginRoute(data);

      // 5. Save Session Data
      await AsyncStorage.removeItem('doctorProfile');
      // Save current session

      await AsyncStorage.multiSet([
        ['token', data.token],
        ['user', JSON.stringify(data.user)],
        ['isProfileComplete', String(Boolean(data.isProfileComplete))],
      ]);
      // Register device for push notifications
      registerForPushNotifications().then((result) => {
  console.log('Push Notification Registration:', result.message);
      });

      // 6. Navigate to Correct Screen

      if (!navigation.getState()?.routeNames?.includes(targetRoute)) {
        throw new Error(
          `Navigation screen "${targetRoute}" is not registered.`
        );
      }

      navigation.reset({
        index: 0,
        routes: [{ name: targetRoute }],
      });

    } catch (error) {

      console.error('Login Error:', error.message);

      Alert.alert(
        'Login Error',
        error.message === 'Network request failed'
          ? 'Unable to connect to the server. Please check your connection.'
          : error.message || 'Something went wrong. Please try again.'
      );

    } finally {

      setLoading(false);

    }
  };


  // ---------- UI Error States ----------

  const emailHasError = Boolean(errors.email);
  const passwordHasError = Boolean(errors.password);

  const emailFocused = focusedField === 'email';
  const passwordFocused = focusedField === 'password';


  // ---------- Screen UI ----------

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

            {navigation.canGoBack() ? (

              <TouchableOpacity
                style={[
                  styles.backButton,
                  Platform.OS === 'web' && styles.webClickable,
                ]}
                onPress={() => navigation.goBack()}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="arrow-back"
                  size={20}
                  color={colors.textPrimary}
                />
              </TouchableOpacity>

            ) : (

              <View style={styles.brandIconBox}>
                <Ionicons
                  name="medkit"
                  size={20}
                  color={colors.textLight}
                />
              </View>

            )}

            <View style={styles.headerTextWrap}>

              <Text style={styles.title}>
                Welcome Back
              </Text>

              <Text style={styles.subtitle}>
                Sign in to access your DPDRS health portal
              </Text>

            </View>

          </View>


          {/* Login Card */}

          <View style={styles.card}>

            {/* Email Field */}

            <View style={styles.fieldGroup}>

              <Text
                style={[
                  styles.label,
                  emailHasError && styles.labelError,
                ]}
              >
                Email Address
              </Text>

              <View
                style={[
                  styles.inputRow,
                  emailFocused && styles.inputRowFocused,
                  emailHasError && styles.inputRowError,
                ]}
              >

                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={
                    emailHasError
                      ? ERROR_COLOR
                      : emailFocused
                        ? PRIMARY_ACCENT
                        : colors.textSecondary
                  }
                />

                <TextInput
                  style={[
                    styles.input,
                    Platform.OS === 'web' && styles.webInputClean,
                  ]}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    clearFieldError('email');
                  }}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  underlineColorAndroid="transparent"
                  selectionColor={PRIMARY_ACCENT}
                  placeholder="Enter your email address"
                  placeholderTextColor={colors.textSecondary}
                  editable={!loading}
                />

              </View>

              {emailHasError && errors.email !== ' ' && (

                <View style={styles.errorRow}>
                  <Ionicons
                    name="alert-circle"
                    size={14}
                    color={ERROR_COLOR}
                  />

                  <Text style={styles.errorText}>
                    {errors.email}
                  </Text>
                </View>

              )}

            </View>


            {/* Password Field */}

            <View style={styles.fieldGroup}>

              <Text
                style={[
                  styles.label,
                  passwordHasError && styles.labelError,
                ]}
              >
                Password
              </Text>

              <View
                style={[
                  styles.inputRow,
                  passwordFocused && styles.inputRowFocused,
                  passwordHasError && styles.inputRowError,
                ]}
              >

                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={
                    passwordHasError
                      ? ERROR_COLOR
                      : passwordFocused
                        ? PRIMARY_ACCENT
                        : colors.textSecondary
                  }
                />

                <TextInput
                  style={[
                    styles.input,
                    Platform.OS === 'web' && styles.webInputClean,
                  ]}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    clearFieldError('password');
                  }}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  underlineColorAndroid="transparent"
                  selectionColor={PRIMARY_ACCENT}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.textSecondary}
                  editable={!loading}
                />

                <TouchableOpacity
                  onPress={() => setShowPassword((previous) => !previous)}
                  disabled={loading}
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
                      showPassword
                        ? 'eye-off-outline'
                        : 'eye-outline'
                    }
                    size={19}
                    color={
                      passwordHasError
                        ? ERROR_COLOR
                        : colors.textSecondary
                    }
                  />

                </TouchableOpacity>

              </View>

              {passwordHasError && (

                <View style={styles.errorRow}>

                  <Ionicons
                    name="alert-circle"
                    size={14}
                    color={ERROR_COLOR}
                  />

                  <Text style={styles.errorText}>
                    {errors.password}
                  </Text>

                </View>

              )}

            </View>


            {/* Remember Me / Forgot Password */}

            <View style={styles.rowBetween}>

              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.checkboxRow,
                  Platform.OS === 'web' && styles.webClickable,
                ]}
                onPress={() => setRememberMe((previous) => !previous)}
                disabled={loading}
              >

                <Ionicons
                  name={
                    rememberMe
                      ? 'checkbox'
                      : 'square-outline'
                  }
                  size={20}
                  color={
                    rememberMe
                      ? PRIMARY_ACCENT
                      : colors.textSecondary
                  }
                />

                <Text style={styles.checkboxLabel}>
                  Remember me
                </Text>

              </TouchableOpacity>


              <TouchableOpacity
                activeOpacity={0.8}
                style={
                  Platform.OS === 'web'
                    ? styles.webClickable
                    : undefined
                }
                onPress={() => navigation.navigate('ForgotPassword')}
                disabled={loading}
              >

                <Text style={styles.forgotLink}>
                  Forgot Password?
                </Text>

              </TouchableOpacity>

            </View>


            {/* Sign In Button */}

            <TouchableOpacity
              activeOpacity={0.88}
              style={[
                styles.primaryButton,
                loading && styles.buttonDisabled,
                Platform.OS === 'web' && styles.webClickable,
              ]}
              onPress={handleLogin}
              disabled={loading}
            >

              {loading ? (

                <ActivityIndicator color={colors.textLight} />

              ) : (

                <Text style={styles.primaryButtonText}>
                  Sign In
                </Text>

              )}

            </TouchableOpacity>

          </View>


          {/* Register Link */}

          <View style={styles.footerRow}>

            <Text style={styles.footerText}>
              Don't have an account?
            </Text>

            <TouchableOpacity
              onPress={() => navigation.navigate('Register')}
              disabled={loading}
              style={
                Platform.OS === 'web'
                  ? styles.webClickable
                  : undefined
              }
            >

              <Text style={styles.footerLink}>
                Create Account
              </Text>

            </TouchableOpacity>

          </View>

        </View>

      </ScrollView>

    </KeyboardAvoidingView>

  );
};


// ---------- Styles ----------

const styles = StyleSheet.create({

  flexOne: {
    flex: 1,
  },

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
    maxWidth: 560,
    alignSelf: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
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

  brandIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: PRIMARY_ACCENT,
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
    marginBottom: 15,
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

  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
  },

  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  checkboxLabel: {
    marginLeft: 7,
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '500',
  },

  forgotLink: {
    color: PRIMARY_ACCENT,
    fontSize: 13,
    fontWeight: '700',
  },

  primaryButton: {
    backgroundColor: PRIMARY_ACCENT,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  primaryButtonText: {
    color: colors.textLight,
    fontSize: 15,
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

export default Login;
