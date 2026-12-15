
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

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { apiRequest } from '../../api/client';

// -----------------------------------------
// CITY OPTIONS
// -----------------------------------------

const CITY_OPTIONS = [
  'Islamabad',
  'Rawalpindi',
  'Lahore',
  'Karachi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
  'Sialkot',
  'Gujranwala',
  'Other',
];

// -----------------------------------------
// INITIAL FORM
// -----------------------------------------

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  address: '',
  city: '',
  customCity: '',
  role: 'patient',
};

// -----------------------------------------
// COLORS
// -----------------------------------------

const ERROR_COLOR = colors?.error || '#DC2626';
const ERROR_BG = '#FEF2F2';
const SCREEN_BG = '#EEF4F6';
const FORM_CARD_BG = '#FCFDFE';
const FIELD_BG = '#F4F8FA';
const PRIMARY_ACCENT = colors?.primary || '#0F766E';

// -----------------------------------------
// REGISTER SCREEN
// -----------------------------------------

const RegisterScreen = ({ navigation }) => {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [focusedField, setFocusedField] = useState(null);

  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // ---------------------------------------
  // UPDATE FORM FIELD
  // ---------------------------------------

  const updateField = (key, value) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setErrors((previous) => {
      const nextErrors = { ...previous };

      delete nextErrors[key];

      if (key === 'customCity') {
        delete nextErrors.city;
      }

      if (key === 'city') {
        delete nextErrors.city;
      }

      return nextErrors;
    });
  };

  // ---------------------------------------
  // RESOLVE CITY
  // ---------------------------------------

  const getResolvedCity = () => {
    if (form.city === 'Other') {
      return form.customCity.trim();
    }

    return form.city.trim();
  };

  // ---------------------------------------
  // FORM VALIDATION
  // ---------------------------------------

  const validateForm = () => {
    const nextErrors = {};
    const resolvedCity = getResolvedCity();

    // Full Name
    if (!form.fullName.trim()) {
      nextErrors.fullName = 'Full name is required';
    } else if (form.fullName.trim().length < 3) {
      nextErrors.fullName = 'Name must contain at least 3 characters';
    }

    // Email
    if (!form.email.trim()) {
      nextErrors.email = 'Email address is required';
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      nextErrors.email = 'Please enter a valid email address';
    }

    // Phone
    if (!form.phone.trim()) {
      nextErrors.phone = 'Phone number is required';
    } else {
      const digits = form.phone.replace(/\D/g, '');

      if (digits.length < 7 || digits.length > 15) {
        nextErrors.phone = 'Phone number must contain 7 to 15 digits';
      }
    }

    // Password
    if (!form.password) {
      nextErrors.password = 'Password is required';
    } else if (form.password.length < 8) {
      nextErrors.password = 'Password must contain at least 8 characters';
    }

    // Confirm Password
    if (!form.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password';
    } else if (form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    // Address
    if (!form.address.trim()) {
      nextErrors.address = 'Address is required';
    } else if (form.address.trim().length < 5) {
      nextErrors.address = 'Please enter a complete address';
    }

    // City
    if (!resolvedCity) {
      nextErrors.city =
        form.city === 'Other'
          ? 'Please enter your city name'
          : 'Please select your city';
    }

    // Role
    if (!['patient', 'doctor'].includes(form.role)) {
      nextErrors.role = 'Please select Patient or Doctor';
    }

    return nextErrors;
  };

  // ---------------------------------------
  // HANDLE REGISTRATION
  // ---------------------------------------

  const handleRegister = async () => {
    if (loading) return;

    const validationErrors = validateForm();

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);

    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        address: form.address.trim(),
        city: getResolvedCity(),
        role: form.role,
      };

      const response = await apiRequest(
        '/api/auth/register',
        'POST',
        payload
      );

      const { ok, status, data } = response;

      console.log('Registration status:', status);
      console.log('Registration response:', data);

      // -----------------------------------
      // SUCCESS RESPONSE
      // -----------------------------------

      const registeredUser = data?.user;

      const registrationSucceeded =
        ok &&
        data?.success !== false &&
        registeredUser &&
        ['patient', 'doctor'].includes(registeredUser.role);

      if (registrationSucceeded) {
        // Store authentication token if supplied
        if (data.token) {
          await AsyncStorage.setItem('token', data.token);
        }

        // Store user information
        await AsyncStorage.setItem(
          'user',
          JSON.stringify(registeredUser)
        );

        // Select onboarding screen by role
        if (registeredUser.role === 'patient') {
          navigation.replace('PatientOnboarding');
        } else {
          navigation.replace('DoctorOnboarding');
        }

        return;
      }

      // -----------------------------------
      // VALIDATION / DUPLICATE ERRORS
      // -----------------------------------

      if (status === 400 || status === 409) {
        const backendErrors = data?.errors || {};

        setErrors(backendErrors);

        Alert.alert(
          'Registration Failed',
          data?.message || 'Please check your registration details.'
        );

        return;
      }

      // -----------------------------------
      // OTHER SERVER ERRORS
      // -----------------------------------

      Alert.alert(
        'Registration Failed',
        data?.message || 'Unable to create your account. Please try again.'
      );

    } catch (error) {
      console.error('Registration error:', error);

      Alert.alert(
        'Connection Error',
        'Could not reach the server. Please check your network and API URL.'
      );

    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------
  // RENDER INPUT FIELD
  // ---------------------------------------

  const renderField = ({
    fieldKey,
    label,
    icon,
    keyboardType = 'default',
    secure = false,
    showToggle = false,
    showValue = false,
    onToggle,
    multiline = false,
  }) => {
    const hasError = Boolean(errors[fieldKey]);
    const isFocused = focusedField === fieldKey;

    const iconColor = hasError
      ? ERROR_COLOR
      : isFocused
        ? PRIMARY_ACCENT
        : colors.textSecondary;

    return (
      <View key={fieldKey} style={styles.fieldGroup}>
        <Text
          style={[
            styles.label,
            hasError && styles.labelError,
          ]}
        >
          {label}
        </Text>

        <View
          style={[
            styles.inputRow,
            isFocused && styles.inputRowFocused,
            hasError && styles.inputRowError,
          ]}
        >
          <Ionicons
            name={icon}
            size={18}
            color={iconColor}
          />

          <TextInput
            style={[
              styles.input,
              multiline && styles.inputMultiline,
              Platform.OS === 'web' && styles.webInputClean,
            ]}
            value={form[fieldKey]}
            onChangeText={(text) => updateField(fieldKey, text)}
            onFocus={() => {
              setCityDropdownOpen(false);
              setFocusedField(fieldKey);
            }}
            onBlur={() => {
              setFocusedField((previous) =>
                previous === fieldKey ? null : previous
              );
            }}
            keyboardType={keyboardType}
            secureTextEntry={secure && !showValue}
            autoCapitalize={
              fieldKey === 'email' ? 'none' : 'sentences'
            }
            autoCorrect={fieldKey !== 'email'}
            multiline={multiline}
            underlineColorAndroid="transparent"
            selectionColor={PRIMARY_ACCENT}
            placeholder={`Enter ${label.toLowerCase()}`}
            placeholderTextColor={colors.textSecondary}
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

  // ---------------------------------------
  // CITY DROPDOWN
  // ---------------------------------------

  const renderCityDropdown = () => {
    const hasError = Boolean(errors.city);

    const isFocused =
      focusedField === 'city' || cityDropdownOpen;

    return (
      <View style={styles.fieldGroup}>
        <Text
          style={[
            styles.label,
            hasError && styles.labelError,
          ]}
        >
          City
        </Text>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.inputRow,
            isFocused && styles.inputRowFocused,
            hasError && styles.inputRowError,
            Platform.OS === 'web' && styles.webClickable,
          ]}
          onPress={() => {
            setFocusedField('city');
            setCityDropdownOpen((previous) => !previous);
          }}
        >
          <Ionicons
            name="business-outline"
            size={18}
            color={
              hasError
                ? ERROR_COLOR
                : isFocused
                  ? PRIMARY_ACCENT
                  : colors.textSecondary
            }
          />

          <Text
            style={[
              styles.dropdownValueText,
              !form.city && styles.dropdownPlaceholder,
            ]}
          >
            {form.city || 'Select your city'}
          </Text>

          <Ionicons
            name={
              cityDropdownOpen
                ? 'chevron-up'
                : 'chevron-down'
            }
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>

        {cityDropdownOpen && (
          <View style={styles.dropdownMenu}>
            <ScrollView
              style={styles.dropdownScroll}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {CITY_OPTIONS.map((cityName) => {
                const isSelected = form.city === cityName;

                return (
                  <TouchableOpacity
                    key={cityName}
                    activeOpacity={0.8}
                    style={[
                      styles.dropdownItem,
                      isSelected && styles.dropdownItemSelected,
                      Platform.OS === 'web' && styles.webClickable,
                    ]}
                    onPress={() => {
                      updateField('city', cityName);

                      if (cityName !== 'Other') {
                        updateField('customCity', '');
                      }

                      setCityDropdownOpen(false);
                      setFocusedField(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownItemText,
                        isSelected &&
                          styles.dropdownItemTextSelected,
                      ]}
                    >
                      {cityName}
                    </Text>

                    {isSelected && (
                      <Ionicons
                        name="checkmark"
                        size={17}
                        color={PRIMARY_ACCENT}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {form.city === 'Other' && (
          <View
            style={[
              styles.inputRow,
              styles.customCityInput,
              focusedField === 'customCity' &&
                styles.inputRowFocused,
              hasError && styles.inputRowError,
            ]}
          >
            <Ionicons
              name="location-outline"
              size={18}
              color={PRIMARY_ACCENT}
            />

            <TextInput
              style={[
                styles.input,
                Platform.OS === 'web' && styles.webInputClean,
              ]}
              value={form.customCity}
              onChangeText={(text) =>
                updateField('customCity', text)
              }
              onFocus={() => setFocusedField('customCity')}
              onBlur={() => {
                setFocusedField((previous) =>
                  previous === 'customCity' ? null : previous
                );
              }}
              autoCapitalize="words"
              underlineColorAndroid="transparent"
              selectionColor={PRIMARY_ACCENT}
              placeholder="Enter custom city name"
              placeholderTextColor={colors.textSecondary}
            />
          </View>
        )}

        {hasError && (
          <View style={styles.errorRow}>
            <Ionicons
              name="alert-circle"
              size={14}
              color={ERROR_COLOR}
            />

            <Text style={styles.errorText}>
              {errors.city}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // ---------------------------------------
  // ROLE SELECTOR
  // ---------------------------------------

  const renderRoleSelector = () => {
    const roles = [
      {
        id: 'patient',
        title: 'Patient',
        subtitle: 'Health & symptom tracking',
        icon: 'heart-outline',
      },
      {
        id: 'doctor',
        title: 'Doctor',
        subtitle: 'Clinical consultations',
        icon: 'medkit-outline',
      },
    ];

    return (
      <View style={styles.fieldGroup}>
        <Text
          style={[
            styles.label,
            errors.role && styles.labelError,
          ]}
        >
          Select Account Role
        </Text>

        <View style={styles.roleRow}>
          {roles.map((item) => {
            const isSelected = form.role === item.id;

            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.85}
                style={[
                  styles.roleCard,
                  isSelected && styles.roleCardSelected,
                  errors.role &&
                    !isSelected &&
                    styles.inputRowError,
                  Platform.OS === 'web' && styles.webClickable,
                ]}
                onPress={() => updateField('role', item.id)}
              >
                <View
                  style={[
                    styles.roleIconBadge,
                    isSelected &&
                      styles.roleIconBadgeSelected,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={20}
                    color={
                      isSelected
                        ? colors.textLight
                        : PRIMARY_ACCENT
                    }
                  />
                </View>

                <Text
                  style={[
                    styles.roleTitle,
                    isSelected && styles.roleTitleSelected,
                  ]}
                >
                  {item.title}
                </Text>

                <Text
                  style={[
                    styles.roleSubtitle,
                    isSelected && styles.roleSubtitleSelected,
                  ]}
                >
                  {item.subtitle}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {errors.role && (
          <View style={styles.errorRow}>
            <Ionicons
              name="alert-circle"
              size={14}
              color={ERROR_COLOR}
            />

            <Text style={styles.errorText}>
              {errors.role}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // ---------------------------------------
  // MAIN SCREEN UI
  // ---------------------------------------

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={
        Platform.OS === 'ios' ? 'padding' : undefined
      }
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerWrapper}>

          {/* HEADER */}

          <View style={styles.header}>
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

            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>
                Create Account
              </Text>

              <Text style={styles.subtitle}>
                Join DPDRS with clean, role-based access
              </Text>
            </View>
          </View>

          {/* REGISTRATION FORM */}

          <View style={styles.card}>

            {renderField({
              fieldKey: 'fullName',
              label: 'Full Name',
              icon: 'person-outline',
            })}

            {renderField({
              fieldKey: 'email',
              label: 'Email Address',
              icon: 'mail-outline',
              keyboardType: 'email-address',
            })}

            {renderField({
              fieldKey: 'phone',
              label: 'Phone Number',
              icon: 'call-outline',
              keyboardType: 'phone-pad',
            })}

            {renderField({
              fieldKey: 'password',
              label: 'Password',
              icon: 'lock-closed-outline',
              secure: true,
              showToggle: true,
              showValue: showPassword,
              onToggle: () =>
                setShowPassword((previous) => !previous),
            })}

            {renderField({
              fieldKey: 'confirmPassword',
              label: 'Confirm Password',
              icon: 'shield-checkmark-outline',
              secure: true,
              showToggle: true,
              showValue: showConfirmPassword,
              onToggle: () =>
                setShowConfirmPassword((previous) => !previous),
            })}

            {renderField({
              fieldKey: 'address',
              label: 'Street Address',
              icon: 'location-outline',
              multiline: true,
            })}

            {renderCityDropdown()}

            {renderRoleSelector()}

            {/* CREATE ACCOUNT BUTTON */}

            <TouchableOpacity
              activeOpacity={0.88}
              style={[
                styles.primaryButton,
                loading && styles.buttonDisabled,
                Platform.OS === 'web' && styles.webClickable,
              ]}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.textLight} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Create Account
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* FOOTER */}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>
              Already have an account?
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
                Sign In
              </Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

// -----------------------------------------
// STYLES
// -----------------------------------------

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
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 32,
    paddingBottom: 36,
  },

  innerWrapper: {
    width: '100%',
    maxWidth: 720,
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

  inputMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },

  dropdownValueText: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    color: colors.textPrimary,
    fontSize: 14,
  },

  dropdownPlaceholder: {
    color: colors.textSecondary,
  },

  dropdownMenu: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6EC',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },

  dropdownScroll: {
    maxHeight: 200,
  },

  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  dropdownItemSelected: {
    backgroundColor: '#F0FDFA',
  },

  dropdownItemText: {
    fontSize: 14,
    color: colors.textPrimary,
  },

  dropdownItemTextSelected: {
    color: PRIMARY_ACCENT,
    fontWeight: '700',
  },

  customCityInput: {
    marginTop: 8,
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

  roleRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },

  roleCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#DCE6EC',
    backgroundColor: FIELD_BG,
    padding: 14,
  },

  roleCardSelected: {
    backgroundColor: PRIMARY_ACCENT,
    borderColor: PRIMARY_ACCENT,
    shadowColor: PRIMARY_ACCENT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },

  roleIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: FORM_CARD_BG,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },

  roleIconBadgeSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },

  roleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },

  roleTitleSelected: {
    color: colors.textLight,
  },

  roleSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },

  roleSubtitleSelected: {
    color: 'rgba(255, 255, 255, 0.88)',
  },

  primaryButton: {
    backgroundColor: PRIMARY_ACCENT,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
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

export default RegisterScreen;
