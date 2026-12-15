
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
import * as Location from 'expo-location';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { apiRequest } from '../../api/client';
import ClinicMapPicker from './ClinicMapPicker';
// Available working days
const ALL_DAYS = [
  'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'
];

// Doctor specializations
const SPECIALIZATION_OPTIONS = [
  'General Physician',
  'Cardiologist',
  'Dermatologist',
  'Neurologist',
  'Pediatrician',
  'Orthopedic Surgeon',
  'Gynecologist',
  'Psychiatrist',
  'ENT Specialist',
  'Other',
];

// Generate time slots from 08:00 AM to 10:00 PM
// Every 30 minutes
const TIME_SLOTS = Array.from({ length: 29 }, (_, index) => {
  const totalMinutes = 8 * 60 + index * 30;

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
});

// Convert 24-hour time into 12-hour display
const formatTime = (time) => {
  const [hours, minutes] = time.split(':').map(Number);

  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;

  return `${String(displayHours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
};

// Convert HH:MM into total minutes
const timeToMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

// Colors
const ERROR_COLOR = colors?.error || '#DC2626';
const ERROR_BG = '#FEF2F2';
const SCREEN_BG = '#EEF4F6';
const FORM_CARD_BG = '#FCFDFE';
const FIELD_BG = '#F4F8FA';
const PRIMARY_ACCENT = colors?.primary || '#0F766E';

// Initial form values
const initialForm = {
  specialization: '',
  customSpecialization: '',
  licenseNumber: '',
  degrees: '',
  yearsOfExperience: '',
  consultationFee: '',
  clinicAddress: '',
  clinicCity: '',

  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],

  consultationStart: '09:00',
  consultationEnd: '17:00',

};

const DoctorOnboarding = ({ navigation }) => {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [focusedField, setFocusedField] = useState(null);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [loading, setLoading] = useState(false);
  // Doctor clinic GPS location
const [clinicLocation, setClinicLocation] = useState(null);
const [locationLoading, setLocationLoading] = useState(false);
// Capture doctor's current clinic location
const captureClinicLocation = async () => {
  try {
    setLocationLoading(true);

    // Request location permission
    const { status } =
      await Location.requestForegroundPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Please allow location access to capture your clinic location.'
      );
      return;
    }

    // Get current GPS location
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const { latitude, longitude } = location.coords;

    setClinicLocation({
      latitude,
      longitude,
    });

    Alert.alert(
      'Location Captured',
      'Your clinic location has been captured successfully.'
    );
  } catch (error) {
    console.error('Clinic location error:', error);

    Alert.alert(
      'Location Error',
      'Unable to capture location. Please try again.'
    );
  } finally {
    setLocationLoading(false);
  }
};

  // Update form fields
  const updateField = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));

    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  // Get final specialization value
  const getResolvedSpecialization = () => {
    return form.specialization === 'Other'
      ? form.customSpecialization.trim()
      : form.specialization.trim();
  };

  // Select or unselect working days
  const toggleDay = (day) => {
    setForm((prev) => {
      const hasDay = prev.workingDays.includes(day);

      const updatedDays = hasDay
        ? prev.workingDays.filter((item) => item !== day)
        : [...prev.workingDays, day];

      return {
        ...prev,
        workingDays: updatedDays,
      };
    });

    setErrors((prev) => {
      const next = { ...prev };
      delete next.workingDays;
      return next;
    });
  };



  // Validate all fields
  const validate = () => {
    const e = {};

    const resolvedSpec = getResolvedSpecialization();

    // Specialization
    if (!resolvedSpec) {
      e.specialization =
        form.specialization === 'Other'
          ? 'Please enter your specialization'
          : 'Please select your specialization';
    }

    // License number
    if (!form.licenseNumber.trim()) {
      e.licenseNumber = 'Medical license number is required';
    }

    // Experience
    if (form.yearsOfExperience.trim()) {
      const experience = Number(form.yearsOfExperience);

      if (
        !Number.isInteger(experience) ||
        experience < 0 ||
        experience > 70
      ) {
        e.yearsOfExperience = 'Enter whole years between 0 and 70';
      }
    }

    // Consultation fee
    if (form.consultationFee.trim()) {
      const fee = Number(form.consultationFee);

      if (!Number.isFinite(fee) || fee < 0) {
        e.consultationFee = 'Please enter a valid fee';
      }
    }

    // Time format
    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (!timeRegex.test(form.consultationStart)) {
      e.consultationStart = 'Please select a valid start time';
    }

    if (!timeRegex.test(form.consultationEnd)) {
      e.consultationEnd = 'Please select a valid end time';
    }

    // End time must be later than start time
    if (
      timeRegex.test(form.consultationStart) &&
      timeRegex.test(form.consultationEnd)
    ) {
      if (
        timeToMinutes(form.consultationEnd) <=
        timeToMinutes(form.consultationStart)
      ) {
        e.consultationEnd = 'End time must be after start time';
      }
    }

    // At least one working day
    if (form.workingDays.length === 0) {
      e.workingDays = 'Please select at least one working day';
    }
// Clinic address and city are required
if (!form.clinicAddress.trim()) {
  e.clinicAddress = 'Please enter your clinic or hospital address';
}

if (!form.clinicCity.trim()) {
  e.clinicCity = 'Please enter your clinic city';
}

return e;
};

    // Submit doctor profile
    const handleSubmit = async () => {
      if (loading) return;

      const validationErrors = validate();

      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);

        Alert.alert(
          'Check your information',
          'Please correct the highlighted fields.'
        );

        return;
      }

    setLoading(true);

    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        await AsyncStorage.multiRemove([
          'token',
          'user',
          'isProfileComplete',
          'doctorProfile',
        ]);

        Alert.alert(
          'Session expired',
          'Please login again.'
        );

        navigation.replace('Login');
        return;
      }

      // Data sent to backend
      const payload = {
        specialization: getResolvedSpecialization(),

        licenseNumber: form.licenseNumber.trim(),

        degrees: form.degrees.trim(),

        yearsOfExperience: form.yearsOfExperience.trim()
          ? Number(form.yearsOfExperience)
          : 0,

        consultationFee: form.consultationFee.trim()
          ? Number(form.consultationFee)
          : 0,

        clinicAddress: form.clinicAddress.trim(),
        clinicCity: form.clinicCity.trim(),
        latitude: clinicLocation?.latitude ?? null,
        longitude: clinicLocation?.longitude ?? null,


        workingDays: form.workingDays,

        // Backend receives 24-hour HH:MM
        consultationStart: form.consultationStart,
        consultationEnd: form.consultationEnd,

      };

      const { ok, status, data } = await apiRequest(
        '/api/auth/onboarding/doctor',
        'POST',
        payload,
        token
      );

      // Successful response
      if (ok && data?.success) {
        await AsyncStorage.setItem(
          'isProfileComplete',
          'true'
        );

       const doctorProfile = data.doctorProfile || data.doctor || data.profile;

        if (doctorProfile) {
          await AsyncStorage.setItem(
            'doctorProfile',
            JSON.stringify(doctorProfile)
          );
        }

        navigation.replace('DoctorDashboard');
        return;
      }

      // Backend validation errors
      if (status === 400 && data?.errors) {
        setErrors(data.errors);

        Alert.alert(
          'Invalid information',
          data.message || 'Please check your information.'
        );

        return;
      }

      // Duplicate license number
      if (status === 409) {
        setErrors(
          data?.errors || {
            licenseNumber: data?.message || 'License number already exists',
          }
        );

        Alert.alert(
          'Duplicate License',
          data?.message || 'This license number is already registered.'
        );

        return;
      }

      // Invalid or expired session
      if (status === 401 || status === 403) {
        await AsyncStorage.multiRemove([
          'token',
          'user',
          'isProfileComplete',
          'doctorProfile',
        ]);

        Alert.alert(
          'Session issue',
          data?.message || 'Please login again.'
        );

        navigation.replace('Login');
        return;
      }

      Alert.alert(
        'Error',
        data?.message || 'Could not save your doctor profile.'
      );

    } catch (error) {
      console.error('Doctor Onboarding Error:', error);

      Alert.alert(
        'Network Error',
        'Could not connect to the server. Please check your internet connection.'
      );

    } finally {
      setLoading(false);
    }
  };

   // Reusable text input
  const renderInput = ({
    fieldKey,
    label,
    icon,
    keyboardType = 'default',
    multiline = false,
    placeholder,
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
            multiline && styles.inputRowMultiline,
            isFocused && styles.inputRowFocused,
            hasError && styles.inputRowError,
          ]}
        >
          <Ionicons
            name={icon}
            size={18}
            color={iconColor}
            style={multiline ? styles.topIcon : undefined}
          />

          <TextInput
            style={[
              styles.input,
              multiline && styles.inputMultiline,
              Platform.OS === 'web' && styles.webInputClean,
            ]}
            value={form[fieldKey]}
            onChangeText={(value) => updateField(fieldKey, value)}
            onFocus={() => {
              setOpenDropdown(null);
              setFocusedField(fieldKey);
            }}
            onBlur={() => {
              setFocusedField((prev) =>
                prev === fieldKey ? null : prev
              );
            }}
            keyboardType={keyboardType}
            multiline={multiline}
            underlineColorAndroid="transparent"
            selectionColor={PRIMARY_ACCENT}
            placeholder={placeholder || label}
            placeholderTextColor={colors.textSecondary}
          />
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

  // Specialization dropdown
  const renderSpecializationDropdown = () => {
    const hasError = Boolean(errors.specialization);
    const isOpen = openDropdown === 'specialization';
    const isFocused = focusedField === 'specialization' || isOpen;

    return (
      <View style={styles.fieldGroup}>
        <Text style={[
          styles.label,
          hasError && styles.labelError,
        ]}>
          Specialization *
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
            setFocusedField('specialization');

            setOpenDropdown((prev) =>
              prev === 'specialization' ? null : 'specialization'
            );
          }}
        >
          <Ionicons
            name="medkit-outline"
            size={18}
            color={
              hasError
                ? ERROR_COLOR
                : isFocused
                  ? PRIMARY_ACCENT
                  : colors.textSecondary
            }
          />

          <Text style={[
            styles.dropdownValueText,
            !form.specialization && styles.dropdownPlaceholder,
          ]}>
            {form.specialization || 'Select your specialization'}
          </Text>

          <Ionicons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.dropdownMenu}>
            <ScrollView
              style={styles.dropdownScroll}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {SPECIALIZATION_OPTIONS.map((spec) => {
                const selected = form.specialization === spec;

                return (
                  <TouchableOpacity
                    key={spec}
                    activeOpacity={0.8}
                    style={[
                      styles.dropdownItem,
                      selected && styles.dropdownItemSelected,
                      Platform.OS === 'web' && styles.webClickable,
                    ]}
                    onPress={() => {
                      updateField('specialization', spec);

                      if (spec !== 'Other') {
                        updateField('customSpecialization', '');
                      }

                      setOpenDropdown(null);
                      setFocusedField(null);
                    }}
                  >
                    <Text style={[
                      styles.dropdownItemText,
                      selected && styles.dropdownItemTextSelected,
                    ]}>
                      {spec}
                    </Text>

                    {selected && (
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

        {form.specialization === 'Other' && (
          <View style={[
            styles.inputRow,
            styles.customFieldGap,
            focusedField === 'customSpecialization' &&
              styles.inputRowFocused,
            hasError && styles.inputRowError,
          ]}>
            <Ionicons
              name="create-outline"
              size={18}
              color={PRIMARY_ACCENT}
            />

            <TextInput
              style={[
                styles.input,
                Platform.OS === 'web' && styles.webInputClean,
              ]}
              value={form.customSpecialization}
              onChangeText={(value) =>
                updateField('customSpecialization', value)
              }
              onFocus={() =>
                setFocusedField('customSpecialization')
              }
              onBlur={() =>
                setFocusedField((prev) =>
                  prev === 'customSpecialization' ? null : prev
                )
              }
              underlineColorAndroid="transparent"
              selectionColor={PRIMARY_ACCENT}
              placeholder="Enter your specialization"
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
              {errors.specialization}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // Start and end time dropdown
  const renderTimeDropdown = ({
    fieldKey,
    dropdownKey,
    label,
  }) => {
    const hasError = Boolean(errors[fieldKey]);
    const isOpen = openDropdown === dropdownKey;
    const isFocused = focusedField === fieldKey || isOpen;

    return (
      <View style={styles.timeCol}>
        <Text style={[
          styles.label,
          hasError && styles.labelError,
        ]}>
          {label}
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
            setFocusedField(fieldKey);

            setOpenDropdown((prev) =>
              prev === dropdownKey ? null : dropdownKey
            );
          }}
        >
          <Ionicons
            name="time-outline"
            size={17}
            color={
              hasError
                ? ERROR_COLOR
                : isFocused
                  ? PRIMARY_ACCENT
                  : colors.textSecondary
            }
          />

          <Text style={styles.dropdownValueText}>
            {formatTime(form[fieldKey])}
          </Text>

          <Ionicons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={colors.textSecondary}
          />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.dropdownMenu}>
            <ScrollView
              style={styles.dropdownScrollSmall}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {TIME_SLOTS.map((slot) => {
                const selected = form[fieldKey] === slot;

                return (
                  <TouchableOpacity
                    key={slot}
                    activeOpacity={0.8}
                    style={[
                      styles.dropdownItem,
                      selected && styles.dropdownItemSelected,
                      Platform.OS === 'web' && styles.webClickable,
                    ]}
                    onPress={() => {
                      updateField(fieldKey, slot);
                      setOpenDropdown(null);
                      setFocusedField(null);
                    }}
                  >
                    <Text style={[
                      styles.dropdownItemText,
                      selected && styles.dropdownItemTextSelected,
                    ]}>
                      {formatTime(slot)}
                    </Text>

                    {selected && (
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={PRIMARY_ACCENT}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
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
              {errors[fieldKey]}
            </Text>
          </View>
        )}
      </View>
    );
  };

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
                Doctor Onboarding
              </Text>

              <Text style={styles.subtitle}>
                Complete your profile to open Doctor Dashboard
              </Text>
            </View>
          </View>

          {/* Section 1 */}
          <Text style={styles.sectionTitle}>
            Professional Information
          </Text>

          <View style={styles.card}>
            {renderSpecializationDropdown()}

            {renderInput({
              fieldKey: 'licenseNumber',
              label: 'Medical License Number *',
              icon: 'ribbon-outline',
              placeholder: 'e.g. PMDC-12345',
            })}

            {renderInput({
              fieldKey: 'degrees',
              label: 'Degrees',
              icon: 'school-outline',
              placeholder: 'e.g. MBBS, FCPS',
            })}
          </View>

          {/* Section 2 */}
          <Text style={styles.sectionTitle}>
            Experience & Consultation Fee
          </Text>

          <View style={styles.card}>
            {renderInput({
              fieldKey: 'yearsOfExperience',
              label: 'Years of Experience',
              icon: 'time-outline',
              keyboardType: 'numeric',
              placeholder: 'e.g. 5',
            })}

            {renderInput({
              fieldKey: 'consultationFee',
              label: 'Consultation Fee (PKR)',
              icon: 'cash-outline',
              keyboardType: 'numeric',
              placeholder: 'e.g. 2000',
            })}
          </View>

          {/* Section 3 */}
          <Text style={styles.sectionTitle}>
            Clinic Location
          </Text>

         <View style={styles.card}>
          
        {renderInput({
        fieldKey: 'clinicAddress',
        label: 'Clinic or Hospital Address',
        icon: 'location-outline',
        multiline: true,
        placeholder: 'Enter your full clinic address',
      })}
       {renderInput({
    fieldKey: 'clinicCity',
    label: 'Clinic City',
    icon: 'business-outline',
    placeholder: 'e.g. Islamabad, Lahore, Karachi',
  })}

  <TouchableOpacity
    style={{
      backgroundColor: PRIMARY_ACCENT,
      padding: 14,
      borderRadius: 10,
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    }}
    onPress={captureClinicLocation}
    disabled={locationLoading}
  >
    {locationLoading ? (
      <ActivityIndicator color="#FFFFFF" />
    ) : (
      <>
        <Ionicons
          name="location"
          size={20}
          color="#FFFFFF"
        />
        <Text style={{
          color: '#FFFFFF',
          fontWeight: '600',
          marginLeft: 8,
        }}>
          Capture Clinic Location
        </Text>
      </>
    )}
  </TouchableOpacity>
    <ClinicMapPicker
    value={clinicLocation}
    onChange={setClinicLocation}
  />
  
  {clinicLocation && (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: '#15803D', fontWeight: '600' }}>
        Clinic location captured successfully
      </Text>

      <Text style={{ color: '#475569', marginTop: 4 }}>
        Latitude: {clinicLocation.latitude}
      </Text>

      <Text style={{ color: '#475569' }}>
        Longitude: {clinicLocation.longitude}
      </Text>
    </View>
  )}
</View>

          {/* Section 4 */}
          <Text style={styles.sectionTitle}>
            Working Days & Timings
          </Text>

          <View style={styles.card}>
            <Text style={styles.label}>
              Select Your Working Days
            </Text>

            <View style={styles.daysRow}>
              {ALL_DAYS.map((day) => {
                const active = form.workingDays.includes(day);

                return (
                  <TouchableOpacity
                    key={day}
                    activeOpacity={0.85}
                    style={[
                      styles.dayPill,
                      active && styles.dayPillActive,
                      Platform.OS === 'web' && styles.webClickable,
                    ]}
                    onPress={() => toggleDay(day)}
                  >
                    <Text style={[
                      styles.dayText,
                      active && styles.dayTextActive,
                    ]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {errors.workingDays && (
              <View style={styles.errorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color={ERROR_COLOR}
                />
                <Text style={styles.errorText}>
                  {errors.workingDays}
                </Text>
              </View>
            )}

            <Text style={[styles.label, { marginTop: 12 }]}>
              Clinic Opening and Closing Time
            </Text>

            <View style={styles.timeRow}>
              {renderTimeDropdown({
                fieldKey: 'consultationStart',
                dropdownKey: 'startTime',
                label: 'Opening Time',
              })}

              {renderTimeDropdown({
                fieldKey: 'consultationEnd',
                dropdownKey: 'endTime',
                label: 'Closing Time',
              })}
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            activeOpacity={0.88}
            style={[
              styles.primaryButton,
              loading && styles.buttonDisabled,
              Platform.OS === 'web' && styles.webClickable,
            ]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.textLight} />
            ) : (
              <Text style={styles.primaryButtonText}>
                Save & Open Doctor Dashboard
              </Text>
            )}
          </TouchableOpacity>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

// Styles
const styles = StyleSheet.create({
  flexOne: { flex: 1 },

  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 32,
    paddingBottom: 40,
  },

  innerWrapper: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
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

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: PRIMARY_ACCENT,
    marginTop: 14,
    marginBottom: 6,
    marginLeft: 2,
  },

  card: {
    backgroundColor: FORM_CARD_BG,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#DCE6EC',
    shadowColor: PRIMARY_ACCENT,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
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

  inputRowMultiline: {
    alignItems: 'flex-start',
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

  topIcon: {
    marginTop: 13,
  },

  input: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    color: colors.textPrimary,
    fontSize: 14,
  },

  inputMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },

  webInputClean: {
    outlineStyle: 'none',
    outlineWidth: 0,
    boxShadow: 'none',
  },

  webClickable: {
    cursor: 'pointer',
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

  dropdownScrollSmall: {
    maxHeight: 165,
  },

  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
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

  customFieldGap: {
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

  daysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
  },

  dayPill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#DCE6EC',
    backgroundColor: FIELD_BG,
  },

  dayPillActive: {
    backgroundColor: PRIMARY_ACCENT,
    borderColor: PRIMARY_ACCENT,
  },

  dayText: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '600',
  },

  dayTextActive: {
    color: colors.textLight,
  },

  timeRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },

  timeCol: {
    flex: 1,
  },

  primaryButton: {
    backgroundColor: PRIMARY_ACCENT,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  primaryButtonText: {
    color: colors.textLight,
    fontSize: 15,
    fontWeight: '700',
  },
});

export default DoctorOnboarding;
