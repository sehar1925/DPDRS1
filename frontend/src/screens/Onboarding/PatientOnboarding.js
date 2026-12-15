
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

// ==========================================
// DROPDOWN OPTIONS
// ==========================================

const BLOOD_GROUP_OPTIONS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
  "I don't know",
];

const CONDITION_OPTIONS = [
  'None',
  'Diabetes',
  'High Blood Pressure',
  'Asthma',
  'Thyroid Problem',
  'Migraine',
  'Heart Problem',
  'Other',
];

const ALLERGY_OPTIONS = [
  'None',
  'Penicillin',
  'Peanuts',
  'Dust or Pollen',
  'Seafood',
  'Milk or Dairy',
  'Other',
];

// Height: 3 feet to 7 feet
const HEIGHT_OPTIONS = Array.from(
  { length: 49 },
  (_, index) => {
    const totalInches = 36 + index;
    const feet = Math.floor(totalInches / 12);
    const inches = totalInches % 12;

    return {
      value: String(totalInches),
      label: `${feet} ft ${inches} in`,
    };
  }
);

// ==========================================
// THEME
// ==========================================

const ERROR_COLOR = colors?.error || '#DC2626';
const ERROR_BG = '#FEF2F2';
const SCREEN_BG = '#EEF4F6';
const FORM_CARD_BG = '#FCFDFE';
const FIELD_BG = '#F4F8FA';
const PRIMARY_ACCENT = colors?.primary || '#0F766E';

// ==========================================
// INITIAL FORM
// ==========================================

const initialForm = {
  bloodGroup: '',
  heightInches: '',
  weightKg: '',

  systolic: '',
  diastolic: '',
  temperature: '',

  existingConditions: '',
  allergies: '',

  currentMedications: '',
  notes: '',
};

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const getSelectedValues = (value) => {
  if (!value) return [];

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const feetLabel = (totalInches) => {
  const inches = Number(totalInches);

  if (!inches) return '';

  const feet = Math.floor(inches / 12);
  const remainingInches = inches % 12;

  return `${feet} ft ${remainingInches} in`;
};

const numberOrUndefined = (value) => {
  if (
    value === undefined ||
    value === null ||
    String(value).trim() === ''
  ) {
    return undefined;
  }

  return Number(value);
};

// ==========================================
// MAIN COMPONENT
// ==========================================

const PatientOnboarding = ({ navigation }) => {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [focusedField, setFocusedField] = useState(null);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [loading, setLoading] = useState(false);

  // ==========================================
  // UPDATE FORM
  // ==========================================

  const updateField = (key, value) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setErrors((previous) => {
      const updated = { ...previous };
      delete updated[key];
      delete updated.general;
      return updated;
    });
  };

  // ==========================================
  // SINGLE SELECTION
  // ==========================================

  const selectSingleOption = (fieldKey, value) => {
    updateField(fieldKey, value);
    setOpenDropdown(null);
    setFocusedField(null);
  };

  // ==========================================
  // MULTIPLE SELECTION
  // ==========================================

  const toggleMultipleOption = (fieldKey, option) => {
    setForm((previous) => {
      const selected = getSelectedValues(previous[fieldKey]);

      let updatedValues = [];

      if (option === 'None') {
        updatedValues = ['None'];
      } else if (selected.includes('None')) {
        updatedValues = [option];
      } else if (selected.includes(option)) {
        updatedValues = selected.filter(
          (item) => item !== option
        );
      } else {
        updatedValues = [...selected, option];
      }

      return {
        ...previous,
        [fieldKey]: updatedValues.join(', '),
      };
    });

    setErrors((previous) => {
      const updated = { ...previous };
      delete updated[fieldKey];
      delete updated.general;
      return updated;
    });
  };

  // ==========================================
  // NUMBER VALIDATION
  // ==========================================

  const validateNumber = (
    value,
    fieldName,
    min,
    max,
    newErrors
  ) => {
    if (value.trim() === '') return;

    const number = Number(value);

    if (
      !Number.isFinite(number) ||
      number < min ||
      number > max
    ) {
      newErrors[fieldName] =
        `Please enter a value between ${min} and ${max}.`;
    }
  };

  // ==========================================
  // FORM VALIDATION
  // ==========================================

  const validate = () => {
    const newErrors = {};

    const hasInformation =
      form.bloodGroup !== '' ||
      form.heightInches !== '' ||
      form.weightKg.trim() !== '' ||
      form.systolic.trim() !== '' ||
      form.diastolic.trim() !== '' ||
      form.temperature.trim() !== '' ||
      form.existingConditions.trim() !== '' ||
      form.allergies.trim() !== '' ||
      form.currentMedications.trim() !== '' ||
      form.notes.trim() !== '';

    if (!hasInformation) {
      newErrors.general =
        'Please add at least one health detail. You can leave optional fields empty.';
    }

    validateNumber(
      form.weightKg,
      'weightKg',
      1,
      500,
      newErrors
    );

    validateNumber(
      form.systolic,
      'systolic',
      40,
      300,
      newErrors
    );

    validateNumber(
      form.diastolic,
      'diastolic',
      20,
      200,
      newErrors
    );

    validateNumber(
      form.temperature,
      'temperature',
      25,
      45,
      newErrors
    );

    if (
      (form.systolic.trim() === '') !==
      (form.diastolic.trim() === '')
    ) {
      newErrors.systolic =
        'Please enter both blood pressure numbers.';

      newErrors.diastolic =
        'Please enter both blood pressure numbers.';
    }

    return newErrors;
  };

  // ==========================================
  // SUBMIT FORM
  // ==========================================

  const handleSubmit = async () => {
    if (loading) return;

    const validationErrors = validate();

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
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
        ]);

        Alert.alert(
          'Login Required',
          'Your session has ended. Please login again.'
        );

        navigation.replace('Login');
        return;
      }

      // Convert height into centimeters
      const heightCm = form.heightInches
        ? Math.round(
            Number(form.heightInches) * 2.54 * 10
          ) / 10
        : undefined;

      // Prepare data for backend
      const payload = {
        bloodGroup:
          form.bloodGroup === "I don't know"
            ? undefined
            : form.bloodGroup || undefined,

        weightKg: numberOrUndefined(form.weightKg),

        heightCm,

        existingConditions:
          form.existingConditions.trim(),

        allergies:
          form.allergies.trim(),

        currentMedications:
          form.currentMedications.trim(),

        additionalNotes:
          form.notes.trim(),

        vitals: {
          systolic: numberOrUndefined(form.systolic),

          diastolic: numberOrUndefined(form.diastolic),

          temperature: numberOrUndefined(form.temperature),

          temperatureUnit: 'C',
        },
      };

      // Send data to backend
      const response = await apiRequest(
        '/api/auth/onboarding/patient',
        'POST',
        payload,
        token
      );

      const { ok, status, data } = response || {};

      // ========================================
      // SUCCESS
      // ========================================

      if (ok && data?.success) {
        await AsyncStorage.setItem(
          'isProfileComplete',
          'true'
        );

        const savedUser = await AsyncStorage.getItem('user');

        if (savedUser) {
          try {
            const user = JSON.parse(savedUser);

            await AsyncStorage.setItem(
              'user',
              JSON.stringify({
                ...user,
                patientOnboardingCompleted: true,
              })
            );
          } catch (storageError) {
            console.log(
              'Local user update error:',
              storageError.message
            );
          }
        }

        // Navigate directly to Patient Dashboard
        navigation.replace('PatientDashboard');

        return;
      }

      // ========================================
      // SESSION EXPIRED
      // ========================================

      if (status === 401) {
        await AsyncStorage.multiRemove([
          'token',
          'user',
          'isProfileComplete',
        ]);

        Alert.alert(
          'Session Expired',
          'Please login again.'
        );

        navigation.replace('Login');
        return;
      }

      // ========================================
      // VALIDATION ERRORS FROM BACKEND
      // ========================================

      if (status === 400 && data?.errors) {
        setErrors(data.errors);
        return;
      }

      // ========================================
      // OTHER SERVER ERRORS
      // ========================================

      Alert.alert(
        'Could Not Save',
        data?.message || 'Please try again.'
      );

    } catch (error) {
      console.error(
        'Patient Onboarding Error:',
        error
      );

      Alert.alert(
        'Connection Problem',
        'Could not connect to the server. Please check your internet connection.'
      );

    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // SINGLE DROPDOWN
  // ==========================================

  const renderSingleDropdown = ({
    dropdownKey,
    fieldKey,
    label,
    icon,
    options,
    placeholder,
    helperText,
    getLabel,
  }) => {
    const isOpen = openDropdown === dropdownKey;
    const hasError = Boolean(errors[fieldKey]);
    const selectedValue = form[fieldKey];

    const selectedLabel = selectedValue
      ? getLabel
        ? getLabel(selectedValue)
        : selectedValue
      : '';

    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{label}</Text>

        {helperText ? (
          <Text style={styles.helperText}>
            {helperText}
          </Text>
        ) : null}

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={loading}
          style={[
            styles.inputRow,
            isOpen && styles.inputRowFocused,
            hasError && styles.inputRowError,
          ]}
          onPress={() => {
            setFocusedField(null);

            setOpenDropdown(
              isOpen ? null : dropdownKey
            );
          }}
        >
          <Ionicons
            name={icon}
            size={19}
            color={PRIMARY_ACCENT}
          />

          <Text
            style={[
              styles.dropdownValueText,
              !selectedLabel && styles.dropdownPlaceholder,
            ]}
          >
            {selectedLabel || placeholder}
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
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={styles.dropdownScroll}
            >
              {options.map((option) => {
                const value = option.value || option;
                const labelText = option.label || option;

                const isSelected =
                  String(selectedValue) === String(value);

                return (
                  <TouchableOpacity
                    key={String(value)}
                    activeOpacity={0.8}
                    style={[
                      styles.dropdownItem,
                      isSelected && styles.dropdownItemSelected,
                    ]}
                    onPress={() =>
                      selectSingleOption(fieldKey, value)
                    }
                  >
                    <Text
                      style={[
                        styles.dropdownItemText,
                        isSelected && styles.dropdownItemTextSelected,
                      ]}
                    >
                      {labelText}
                    </Text>

                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={19}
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
          <Text style={styles.errorText}>
            {errors[fieldKey]}
          </Text>
        )}
      </View>
    );
  };

  // ==========================================
  // MULTIPLE SELECT DROPDOWN
  // ==========================================

  const renderMultiDropdown = ({
    dropdownKey,
    fieldKey,
    label,
    icon,
    options,
    placeholder,
    helperText,
  }) => {
    const isOpen = openDropdown === dropdownKey;
    const hasError = Boolean(errors[fieldKey]);

    const selectedValues = getSelectedValues(
      form[fieldKey]
    );

    const displayValue = selectedValues.length
      ? selectedValues.join(', ')
      : placeholder;

    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{label}</Text>

        <Text style={styles.helperText}>
          {helperText}
        </Text>

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={loading}
          style={[
            styles.inputRow,
            isOpen && styles.inputRowFocused,
            hasError && styles.inputRowError,
          ]}
          onPress={() => {
            setFocusedField(null);

            setOpenDropdown(
              isOpen ? null : dropdownKey
            );
          }}
        >
          <Ionicons
            name={icon}
            size={19}
            color={PRIMARY_ACCENT}
          />

          <Text
            style={[
              styles.dropdownValueText,
              !selectedValues.length && styles.dropdownPlaceholder,
            ]}
            numberOfLines={2}
          >
            {displayValue}
          </Text>

          <Ionicons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.dropdownMenu}>
            {options.map((option) => {
              const isSelected =
                selectedValues.includes(option);

              return (
                <TouchableOpacity
                  key={option}
                  activeOpacity={0.8}
                  style={[
                    styles.dropdownItem,
                    isSelected && styles.dropdownItemSelected,
                  ]}
                  onPress={() =>
                    toggleMultipleOption(fieldKey, option)
                  }
                >
                  <Text
                    style={[
                      styles.dropdownItemText,
                      isSelected && styles.dropdownItemTextSelected,
                    ]}
                  >
                    {option}
                  </Text>

                  <Ionicons
                    name={
                      isSelected
                        ? 'checkbox'
                        : 'square-outline'
                    }
                    size={19}
                    color={
                      isSelected
                        ? PRIMARY_ACCENT
                        : colors.textSecondary
                    }
                  />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.doneButton}
              onPress={() => setOpenDropdown(null)}
            >
              <Text style={styles.doneButtonText}>
                Done
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {hasError && (
          <Text style={styles.errorText}>
            {errors[fieldKey]}
          </Text>
        )}
      </View>
    );
  };

  // ==========================================
  // NORMAL INPUT
  // ==========================================

  const renderInput = ({
    fieldKey,
    label,
    icon,
    multiline = false,
    placeholder,
    helperText,
    keyboardType = 'default',
  }) => {
    const isFocused = focusedField === fieldKey;
    const hasError = Boolean(errors[fieldKey]);

    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{label}</Text>

        {helperText ? (
          <Text style={styles.helperText}>
            {helperText}
          </Text>
        ) : null}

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
            size={19}
            color={
              isFocused
                ? PRIMARY_ACCENT
                : colors.textSecondary
            }
            style={multiline ? styles.topIcon : undefined}
          />

          <TextInput
            style={[
              styles.input,
              multiline && styles.inputMultiline,
              Platform.OS === 'web' && styles.webInputClean,
            ]}
            value={form[fieldKey]}
            onChangeText={(value) =>
              updateField(fieldKey, value)
            }
            onFocus={() => {
              setOpenDropdown(null);
              setFocusedField(fieldKey);
            }}
            onBlur={() => setFocusedField(null)}
            multiline={multiline}
            keyboardType={keyboardType}
            placeholder={placeholder}
            placeholderTextColor={colors.textSecondary}
            underlineColorAndroid="transparent"
            selectionColor={PRIMARY_ACCENT}
            editable={!loading}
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

  // ==========================================
  // SECTION HEADING
  // ==========================================

  const renderSectionHeading = (
    title,
    subtitle,
    icon
  ) => (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionIcon}>
        <Ionicons
          name={icon}
          size={19}
          color={PRIMARY_ACCENT}
        />
      </View>

      <View style={styles.sectionTextWrap}>
        <Text style={styles.sectionTitle}>
          {title}
        </Text>

        <Text style={styles.sectionSubtitle}>
          {subtitle}
        </Text>
      </View>
    </View>
  );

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

          {/* HEADER */}

          <View style={styles.header}>
            {navigation.canGoBack() ? (
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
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
                  name="heart"
                  size={20}
                  color={colors.textLight}
                />
              </View>
            )}

            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>
                Your Health Information
              </Text>

              <Text style={styles.subtitle}>
                A few details to help us understand your health
              </Text>
            </View>
          </View>

          {/* FORM CARD */}

          <View style={styles.card}>

            <View style={styles.introNote}>
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={PRIMARY_ACCENT}
              />

              <Text style={styles.introNoteText}>
                Please share what you know about your health.
                You can skip any question you don't know.
                Your information will be saved in your medical records.
              </Text>
            </View>

            {/* SECTION 1 */}

            {renderSectionHeading(
              'About You',
              'A few basic details',
              'person-outline'
            )}

            {renderSingleDropdown({
              dropdownKey: 'bloodGroup',
              fieldKey: 'bloodGroup',
              label: 'Blood Group',
              icon: 'water-outline',
              options: BLOOD_GROUP_OPTIONS,
              placeholder: 'Choose your blood group',
              helperText: 'Select only one option.',
            })}

            {renderSingleDropdown({
              dropdownKey: 'height',
              fieldKey: 'heightInches',
              label: 'Your Height',
              icon: 'resize-outline',
              options: HEIGHT_OPTIONS,
              placeholder: 'Choose your height',
              helperText: 'Select your height in feet and inches.',
              getLabel: feetLabel,
            })}

            {renderInput({
              fieldKey: 'weightKg',
              label: 'Your Weight (kg)',
              icon: 'speedometer-outline',
              keyboardType: 'decimal-pad',
              placeholder: 'e.g. 65',
              helperText: 'Enter your weight in kilograms, if you know it.',
            })}

            <View style={styles.sectionDivider} />

            {/* SECTION 2 */}

            {renderSectionHeading(
              'Your Health Readings',
              'Optional readings from a health check',
              'pulse-outline'
            )}

            <Text style={styles.label}>
              Blood Pressure
            </Text>

            <Text style={styles.helperText}>
              If you have checked your blood pressure,
              enter the two numbers shown on your machine.
            </Text>

            <View style={styles.twoColumnRow}>
              <View style={styles.column}>
                {renderInput({
                  fieldKey: 'systolic',
                  label: 'Upper Number',
                  icon: 'heart-outline',
                  keyboardType: 'numeric',
                  placeholder: 'e.g. 120',
                })}
              </View>

              <View style={styles.column}>
                {renderInput({
                  fieldKey: 'diastolic',
                  label: 'Lower Number',
                  icon: 'heart-outline',
                  keyboardType: 'numeric',
                  placeholder: 'e.g. 80',
                })}
              </View>
            </View>

            {renderInput({
              fieldKey: 'temperature',
              label: 'Body Temperature (°C)',
              icon: 'thermometer-outline',
              keyboardType: 'decimal-pad',
              placeholder: 'e.g. 37',
              helperText: 'Enter your temperature if you have checked it.',
            })}

            <View style={styles.sectionDivider} />

            {/* SECTION 3 */}

            {renderSectionHeading(
              'Your Health Background',
              'Tell us about your health',
              'document-text-outline'
            )}

            {renderMultiDropdown({
              dropdownKey: 'conditions',
              fieldKey: 'existingConditions',
              label: 'Do You Have Any Health Problems?',
              icon: 'pulse-outline',
              options: CONDITION_OPTIONS,
              placeholder: 'Choose an option',
              helperText:
                'You can select more than one. Choose None if you do not have any health problems.',
            })}

            {renderMultiDropdown({
              dropdownKey: 'allergies',
              fieldKey: 'allergies',
              label: 'Are You Allergic to Anything?',
              icon: 'warning-outline',
              options: ALLERGY_OPTIONS,
              placeholder: 'Choose an option',
              helperText:
                'Select anything that causes an allergy. Choose None if you have no known allergies.',
            })}

            {renderInput({
              fieldKey: 'currentMedications',
              label: 'Medicines You Currently Take',
              icon: 'bandage-outline',
              placeholder: 'e.g. medicine names',
              helperText:
                'Write the names of medicines you currently take. Separate multiple names with commas.',
            })}

            {renderInput({
              fieldKey: 'notes',
              label: 'Anything Else We Should Know?',
              icon: 'document-text-outline',
              multiline: true,
              placeholder: 'Write any other important health information...',
              helperText:
                'You can share any other information about your health here.',
            })}

            {/* GENERAL ERROR */}

            {errors.general && (
              <View style={styles.errorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color={ERROR_COLOR}
                />

                <Text style={styles.errorText}>
                  {errors.general}
                </Text>
              </View>
            )}

            {/* SAVE BUTTON */}

            <TouchableOpacity
              activeOpacity={0.88}
              style={[
                styles.primaryButton,
                loading && styles.buttonDisabled,
              ]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.textLight} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Save My Information
                </Text>
              )}
            </TouchableOpacity>

            {/* SKIP BUTTON */}

            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.skipBtn}
              onPress={() =>
                navigation.replace('PatientDashboard')
              }
              disabled={loading}
            >
              <Text style={styles.skipText}>
                I'll do this later
              </Text>
            </TouchableOpacity>

            <Text style={styles.bottomNote}>
              You can update your health information later from your profile.
            </Text>

          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

// ==========================================
// STYLES
// ==========================================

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
    marginTop: 3,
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

  introNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#EFFAF8',
    borderRadius: 12,
    padding: 13,
    marginBottom: 25,
    gap: 10,
  },

  introNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 19,
    color: colors.textSecondary,
  },

  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },

  sectionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#E6F4F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sectionTextWrap: {
    marginLeft: 11,
    flex: 1,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },

  sectionSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 3,
  },

  sectionDivider: {
    height: 1,
    backgroundColor: '#E5EDF1',
    marginVertical: 23,
  },

  fieldGroup: {
    marginBottom: 18,
  },

  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 5,
  },

  helperText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 8,
    lineHeight: 18,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FIELD_BG,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#DCE6EC',
    paddingHorizontal: 12,
    minHeight: 49,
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
    backgroundColor: ERROR_BG,
  },

  input: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    color: colors.textPrimary,
    fontSize: 14,
  },

  inputMultiline: {
    minHeight: 90,
    textAlignVertical: 'top',
  },

  topIcon: {
    marginTop: 13,
  },

  twoColumnRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 2,
  },

  column: {
    flex: 1,
  },

  dropdownValueText: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    color: colors.textPrimary,
    fontSize: 14,
  },

  dropdownPlaceholder: {
    color: colors.textSecondary,
  },

  dropdownMenu: {
    marginTop: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6EC',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },

  dropdownScroll: {
    maxHeight: 230,
  },

  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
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

  doneButton: {
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: '#EFFAF8',
  },

  doneButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: PRIMARY_ACCENT,
  },

  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingHorizontal: 2,
  },

  errorText: {
    color: ERROR_COLOR,
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 5,
    flex: 1,
  },

  primaryButton: {
    backgroundColor: PRIMARY_ACCENT,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  primaryButtonText: {
    color: colors.textLight,
    fontSize: 15,
    fontWeight: '700',
  },

  skipBtn: {
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 9,
  },

  skipText: {
    color: PRIMARY_ACCENT,
    fontSize: 13,
    fontWeight: '600',
  },

  bottomNote: {
    fontSize: 11,
    lineHeight: 17,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },

  webInputClean: {
    outlineStyle: 'none',
    outlineWidth: 0,
    boxShadow: 'none',
  },
});

export default PatientOnboarding;
