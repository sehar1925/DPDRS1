
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '../../api/client';

const COLORS = {
  background: '#F7F4EE',
  card: '#FFFFFF',
  primary: '#8B72AD',
  primaryLight: '#EFE9F6',
  text: '#302B38',
  muted: '#81798A',
  border: '#E8E1ED',
  success: '#39866B',
  warning: '#C58B35',
  input: '#FAF8FC',
};

const GENDER_OPTIONS = ['Male', 'Female', 'Other'];

const WEEK_DAYS = [
  { label: 'Monday', value: 'Mon' },
  { label: 'Tuesday', value: 'Tue' },
  { label: 'Wednesday', value: 'Wed' },
  { label: 'Thursday', value: 'Thu' },
  { label: 'Friday', value: 'Fri' },
  { label: 'Saturday', value: 'Sat' },
  { label: 'Sunday', value: 'Sun' },
];

const SECTION_TITLES = {
  all: 'Edit Profile',
  consultation: 'Consultation Details',
  clinic: 'Clinic Details',
  availability: 'Availability',
};

const getToken = async () =>
  (await AsyncStorage.getItem('token')) ||
  (await AsyncStorage.getItem('userToken')) ||
  (await AsyncStorage.getItem('authToken')) ||
  (await AsyncStorage.getItem('accessToken'));

const safeText = (value, fallback = 'Not provided') => {
  if (value === undefined || value === null || value === '') return fallback;
  if (Array.isArray(value)) return value.length ? value.join(', ') : fallback;
  return String(value);
};

const normalizeWorkingDays = (days = []) => {
  const map = {
    Monday: 'Mon',
    Tuesday: 'Tue',
    Wednesday: 'Wed',
    Thursday: 'Thu',
    Friday: 'Fri',
    Saturday: 'Sat',
    Sunday: 'Sun',
    Mon: 'Mon',
    Tue: 'Tue',
    Wed: 'Wed',
    Thu: 'Thu',
    Fri: 'Fri',
    Sat: 'Sat',
    Sun: 'Sun',
  };

  return [...new Set(days.map((day) => map[day]).filter(Boolean))];
};

const getVerification = (doctor) => {
  if (!doctor) return 'Not available';

  if (
    doctor.isVerified === true ||
    doctor.verificationStatus === 'verified'
  ) {
    return 'Verified';
  }

  if (
    doctor.verificationStatus === 'pending' ||
    doctor.isVerified === false
  ) {
    return 'Pending verification';
  }

  if (doctor.verificationStatus) {
    return String(doctor.verificationStatus)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  return 'Not verified';
};

const InfoRow = ({ icon, label, value }) => (
  <View style={styles.infoRow}>
    <View style={styles.infoIcon}>
      <Ionicons name={icon} size={18} color={COLORS.primary} />
    </View>
    <View style={styles.infoContent}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{safeText(value)}</Text>
    </View>
  </View>
);

const SectionCard = ({ title, icon, children }) => (
  <View style={styles.sectionCard}>
    <View style={styles.sectionHeading}>
      <View style={styles.sectionIcon}>
        <Ionicons name={icon} size={19} color={COLORS.primary} />
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
    {children}
  </View>
);

const InputField = ({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  editable = true,
  multiline = false,
}) => (
  <View style={styles.fieldGroup}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[
        styles.input,
        multiline && styles.multilineInput,
        !editable && styles.disabledInput,
      ]}
      value={value === undefined || value === null ? '' : String(value)}
      onChangeText={onChangeText}
      placeholder={placeholder || `Enter ${label.toLowerCase()}`}
      placeholderTextColor={COLORS.muted}
      keyboardType={keyboardType}
      editable={editable}
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
    />
  </View>
);

const DoctorProfile = ({ navigation, route }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [activeSection, setActiveSection] = useState('all');
  const [genderModal, setGenderModal] = useState(false);
  const [user, setUser] = useState({});
  const [doctor, setDoctor] = useState({});

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    age: '',
    gender: '',
    specialization: '',
    degrees: '',
    licenseNumber: '',
    yearsOfExperience: '',
    consultationFee: '',
    clinicAddress: '',
    clinicCity: '',
    workingDays: [],
    startTime: '09:00',
    endTime: '17:00',
    slotDuration: '30',
    isAvailable: true,
  });

  const updateForm = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const loadProfile = useCallback(async () => {
    setLoading(true);

    try {
      const token = await getToken();

      if (!token) {
        Alert.alert('Session expired', 'Please log in again.');
        navigation.replace('Login');
        return;
      }

      const response = await apiRequest(
        '/api/profile/me',
        'GET',
        undefined,
        token
      );

      if (!response?.ok || !response?.data?.success) {
        throw new Error(
          response?.data?.message || 'Unable to load doctor profile.'
        );
      }

      const userData = response.data.user || {};
      const doctorData = response.data.doctorProfile || {};
      const availability = doctorData.availability || {};
      const hours = availability.consultationHours || {};

      setUser(userData);
      setDoctor(doctorData);

      setForm({
        fullName: userData.fullName || doctorData.fullName || '',
        email: userData.email || doctorData.email || '',
        phone: userData.phone || '',
        address: userData.address || '',
        city: userData.city || '',
        age: userData.age != null ? String(userData.age) : '',
        gender: userData.gender
          ? String(userData.gender).charAt(0).toUpperCase() +
            String(userData.gender).slice(1).toLowerCase()
          : '',
        specialization: doctorData.specialization || '',
        degrees: Array.isArray(doctorData.degrees)
          ? doctorData.degrees.join(', ')
          : doctorData.degrees || '',
        licenseNumber: doctorData.licenseNumber || '',
        yearsOfExperience:
          doctorData.yearsOfExperience != null
            ? String(doctorData.yearsOfExperience)
            : '',
        consultationFee:
          doctorData.consultationFee != null
            ? String(doctorData.consultationFee)
            : '',
        clinicAddress: doctorData.clinicAddress || '',
        clinicCity: doctorData.clinicCity || '',
        workingDays: normalizeWorkingDays(availability.workingDays || []),
        startTime: hours.start || hours.startTime || '09:00',
        endTime: hours.end || hours.endTime || '17:00',
        slotDuration:
          availability.slotDuration != null
            ? String(availability.slotDuration)
            : '30',
  
        isAvailable: doctorData.isAvailable !== false,
      });
    } catch (error) {
      Alert.alert(
        'Profile Error',
        error.message || 'Could not load your profile.'
      );
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Handle section navigation coming from DoctorDashboard.
  useEffect(() => {
    const requestedSection = route?.params?.initialSection;

    if (!requestedSection) return;

    const allowedSections = [
      'profile',
      'availability',
      'clinic',
      'consultation',
    ];

    if (!allowedSections.includes(requestedSection)) return;

    if (requestedSection === 'profile') {
      setActiveSection('all');
      setEditing(false);
    } else {
      setActiveSection(requestedSection);
      setEditing(true);
    }

    // Clear the parameter so an old section does not reopen unexpectedly.
    navigation.setParams({ initialSection: undefined });
  }, [route?.params?.initialSection, navigation]);

  const startEditing = (section = 'all') => {
    setActiveSection(section);
    setEditing(true);
  };

  const closeEditing = () => {
    setEditing(false);
    setActiveSection('all');
  };

  const toggleWorkingDay = (day) => {
    setForm((previous) => ({
      ...previous,
      workingDays: previous.workingDays.includes(day)
        ? previous.workingDays.filter((item) => item !== day)
        : [...previous.workingDays, day],
    }));
  };

  const validateForm = () => {
    if (
      (activeSection === 'all' || activeSection === 'all') &&
      !form.fullName.trim()
    ) {
      Alert.alert('Required field', 'Please enter your full name.');
      return false;
    }

    if (activeSection === 'all' && !form.phone.trim()) {
      Alert.alert('Required field', 'Please enter your phone number.');
      return false;
    }

    if (
      activeSection === 'all' &&
      form.age &&
      (!Number.isFinite(Number(form.age)) ||
        Number(form.age) < 18 ||
        Number(form.age) > 120)
    ) {
      Alert.alert('Invalid age', 'Please enter a valid age.');
      return false;
    }

    if (
      activeSection === 'all' &&
      form.yearsOfExperience &&
      (!Number.isFinite(Number(form.yearsOfExperience)) ||
        Number(form.yearsOfExperience) < 0)
    ) {
      Alert.alert('Invalid experience', 'Please enter valid experience.');
      return false;
    }

    if (
      (activeSection === 'all' || activeSection === 'consultation') &&
      form.consultationFee &&
      (!Number.isFinite(Number(form.consultationFee)) ||
        Number(form.consultationFee) < 0)
    ) {
      Alert.alert('Invalid fee', 'Please enter a valid consultation fee.');
      return false;
    }

    if (activeSection === 'all' || activeSection === 'availability') {
      const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

      if (!timePattern.test(form.startTime.trim())) {
        Alert.alert(
          'Invalid time',
          'Start time must use HH:MM format, e.g. 09:00.'
        );
        return false;
      }

      if (!timePattern.test(form.endTime.trim())) {
        Alert.alert(
          'Invalid time',
          'End time must use HH:MM format, e.g. 17:00.'
        );
        return false;
      }

      const start =
        Number(form.startTime.slice(0, 2)) * 60 +
        Number(form.startTime.slice(3, 5));

      const end =
        Number(form.endTime.slice(0, 2)) * 60 +
        Number(form.endTime.slice(3, 5));

      if (start >= end) {
        Alert.alert(
          'Invalid working hours',
          'End time must be later than start time.'
        );
        return false;
      }

      const duration = Number(form.slotDuration);

      if (!Number.isInteger(duration) || duration < 5 || duration > 240) {
        Alert.alert(
          'Invalid slot duration',
          'Duration must be between 5 and 240 minutes.'
        );
        return false;
      }

      if (form.workingDays.length === 0) {
        Alert.alert(
          'Working days required',
          'Please select at least one working day.'
        );
        return false;
      }
    }

    return true;
  };

  const saveProfile = async () => {
    if (!validateForm()) return;

    setSaving(true);

    try {
      const token = await getToken();

      if (!token) {
        Alert.alert('Session expired', 'Please log in again.');
        navigation.replace('Login');
        return;
      }

      // Send the complete loaded form so unrelated fields are preserved.
      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        age: form.age ? Number(form.age) : undefined,
        gender: form.gender || undefined,
        doctorProfile: {
          specialization: form.specialization.trim(),
          degrees: form.degrees
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          licenseNumber: form.licenseNumber.trim(),
          yearsOfExperience: form.yearsOfExperience
            ? Number(form.yearsOfExperience)
            : 0,
          consultationFee: form.consultationFee
            ? Number(form.consultationFee)
            : 0,
          clinicAddress: form.clinicAddress.trim(),
          clinicCity: form.clinicCity.trim(),
          availability: {
            workingDays: normalizeWorkingDays(form.workingDays),
            consultationHours: {
              start: form.startTime.trim(),
              end: form.endTime.trim(),
            },
            slotDuration: Number(form.slotDuration),
          },

          isAvailable: form.isAvailable,
        },
      };

      const response = await apiRequest(
        '/api/profile/update',
        'PUT',
        payload,
        token
      );

      if (!response?.ok || !response?.data?.success) {
        throw new Error(
          response?.data?.message || 'Unable to update profile.'
        );
      }

      await loadProfile();
      closeEditing();

      Alert.alert(
        'Success',
        'Your profile has been updated successfully.'
      );
    } catch (error) {
      Alert.alert(
        'Update failed',
        error.message || 'Could not update your profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const openChangePassword = () => navigation.navigate('ChangePassword');
  const openForgotPassword = () => navigation.navigate('ForgotPassword');

  const renderGenderDropdown = () => (
    <>
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Gender</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => setGenderModal(true)}
        >
          <Text
            style={[
              styles.dropdownText,
              !form.gender && styles.placeholderText,
            ]}
          >
            {form.gender || 'Select gender'}
          </Text>
          <Ionicons name="chevron-down" size={19} color={COLORS.muted} />
        </TouchableOpacity>
      </View>

      <Modal
        visible={genderModal}
        transparent
        animationType="fade"
        onRequestClose={() => setGenderModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setGenderModal(false)}
        >
          <View style={styles.genderModal}>
            <Text style={styles.modalTitle}>Select Gender</Text>

            {GENDER_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option}
                style={styles.genderOption}
                onPress={() => {
                  updateForm('gender', option);
                  setGenderModal(false);
                }}
              >
                <Text style={styles.genderOptionText}>{option}</Text>
                {form.gender === option && (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={COLORS.primary}
                  />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );

  const renderSwitch = (label, value, onChange) => (
    <View style={styles.switchRow}>
      <Text style={styles.switchLabel}>{label}</Text>
      <TouchableOpacity
        style={[styles.switchButton, value && styles.switchButtonActive]}
        onPress={() => onChange(!value)}
      >
        <View
          style={[
            styles.switchCircle,
            value && styles.switchCircleActive,
          ]}
        />
      </TouchableOpacity>
    </View>
  );

  const renderProfileOverview = () => (
    <>
      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={38} color={COLORS.primary} />
        </View>

        <Text style={styles.doctorName}>
          {safeText(user.fullName, 'Doctor Name')}
        </Text>

        <Text style={styles.specializationText}>
          {safeText(doctor.specialization, 'Specialization not added')}
        </Text>

        <View
          style={[
            styles.verificationBadge,
            getVerification(doctor) === 'Verified'
              ? styles.verifiedBadge
              : styles.pendingBadge,
          ]}
        >
          <Ionicons
            name={
              getVerification(doctor) === 'Verified'
                ? 'shield-checkmark'
                : 'time-outline'
            }
            size={15}
            color={
              getVerification(doctor) === 'Verified'
                ? COLORS.success
                : COLORS.warning
            }
          />
          <Text
            style={[
              styles.verificationText,
              {
                color:
                  getVerification(doctor) === 'Verified'
                    ? COLORS.success
                    : COLORS.warning,
              },
            ]}
          >
            {getVerification(doctor)}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => startEditing('all')}
        >
          <Ionicons name="create-outline" size={18} color="#FFFFFF" />
          <Text style={styles.editButtonText}>Edit Profile</Text>
        </TouchableOpacity>
      </View>

      <SectionCard title="Personal Information" icon="person-outline">
        <InfoRow icon="mail-outline" label="Email" value={user.email} />
        <InfoRow icon="call-outline" label="Phone" value={user.phone} />
        <InfoRow icon="calendar-outline" label="Age" value={user.age} />
        <InfoRow
          icon="male-female-outline"
          label="Gender"
          value={user.gender}
        />
        <InfoRow icon="location-outline" label="City" value={user.city} />
        <InfoRow icon="home-outline" label="Address" value={user.address} />
      </SectionCard>

      <SectionCard title="Professional Information" icon="briefcase-outline">
        <InfoRow
          icon="medical-outline"
          label="Specialization"
          value={doctor.specialization}
        />
        <InfoRow
          icon="school-outline"
          label="Degrees"
          value={doctor.degrees}
        />
        <InfoRow
          icon="card-outline"
          label="License Number"
          value={doctor.licenseNumber}
        />
        <InfoRow
          icon="time-outline"
          label="Experience"
          value={
            doctor.yearsOfExperience != null
              ? `${doctor.yearsOfExperience} years`
              : null
          }
        />
      </SectionCard>

      <SectionCard title="Consultation Details" icon="medkit-outline">
        <InfoRow
          icon="cash-outline"
          label="Consultation Fee"
          value={
            doctor.consultationFee != null
              ? `PKR ${doctor.consultationFee}`
              : null
          }
        />
        <InfoRow
          icon="checkmark-circle-outline"
          label="Availability Status"
          value={doctor.isAvailable === false ? 'Unavailable' : 'Available'}
        />
        <TouchableOpacity
          style={styles.sectionEditButton}
          onPress={() => startEditing('consultation')}
        >
          <Text style={styles.sectionEditText}>Edit Consultation Details</Text>
          <Ionicons name="chevron-forward" size={17} color={COLORS.primary} />
        </TouchableOpacity>
      </SectionCard>

      <SectionCard title="Clinic Details" icon="business-outline">
        <InfoRow
          icon="location-outline"
          label="Clinic Address"
          value={doctor.clinicAddress}
        />
        <InfoRow
          icon="business-outline"
          label="Clinic City"
          value={doctor.clinicCity}
        />
        <TouchableOpacity
          style={styles.sectionEditButton}
          onPress={() => startEditing('clinic')}
        >
          <Text style={styles.sectionEditText}>Edit Clinic Details</Text>
          <Ionicons name="chevron-forward" size={17} color={COLORS.primary} />
        </TouchableOpacity>
      </SectionCard>

      <SectionCard title="Availability" icon="calendar-outline">
        <InfoRow
          icon="calendar-number-outline"
          label="Working Days"
          value={normalizeWorkingDays(doctor.availability?.workingDays || [])}
        />
        <InfoRow
          icon="time-outline"
          label="Start Time"
          value={
            doctor.availability?.consultationHours?.start ||
            doctor.availability?.consultationHours?.startTime
          }
        />
        <InfoRow
          icon="time-outline"
          label="End Time"
          value={
            doctor.availability?.consultationHours?.end ||
            doctor.availability?.consultationHours?.endTime
          }
        />
        <InfoRow
          icon="hourglass-outline"
          label="Appointment Slot"
          value={
            doctor.availability?.slotDuration
              ? `${doctor.availability.slotDuration} minutes`
              : null
          }
        />
        <TouchableOpacity
          style={styles.sectionEditButton}
          onPress={() => startEditing('availability')}
        >
          <Text style={styles.sectionEditText}>Edit Availability</Text>
          <Ionicons name="chevron-forward" size={17} color={COLORS.primary} />
        </TouchableOpacity>
      </SectionCard>

      <SectionCard title="Account Security" icon="shield-checkmark-outline">
        <TouchableOpacity
          style={styles.securityButton}
          onPress={openChangePassword}
        >
          <View style={styles.securityIcon}>
            <Ionicons
              name="lock-closed-outline"
              size={19}
              color={COLORS.primary}
            />
          </View>
          <View style={styles.securityTextContainer}>
            <Text style={styles.securityTitle}>Change Password</Text>
            <Text style={styles.securityDescription}>
              Update your current account password
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={19}
            color={COLORS.muted}
          />
        </TouchableOpacity>

        <View style={styles.securityDivider} />

        <TouchableOpacity
          style={styles.securityButton}
          onPress={openForgotPassword}
        >
          <View style={styles.securityIcon}>
            <Ionicons name="key-outline" size={19} color={COLORS.primary} />
          </View>
          <View style={styles.securityTextContainer}>
            <Text style={styles.securityTitle}>Forgot Password</Text>
            <Text style={styles.securityDescription}>
              Recover your password through email OTP
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={19}
            color={COLORS.muted}
          />
        </TouchableOpacity>
      </SectionCard>
    </>
  );

  const renderEditForm = () => {
    const showAll = activeSection === 'all';
    const showConsultation =
      showAll || activeSection === 'consultation';
    const showClinic = showAll || activeSection === 'clinic';
    const showAvailability =
      showAll || activeSection === 'availability';

    return (
      <>
        <View style={styles.editHeader}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={closeEditing}
          >
            <Ionicons name="arrow-back" size={21} color={COLORS.text} />
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.editTitle}>
              {SECTION_TITLES[activeSection] || 'Edit Profile'}
            </Text>
            <Text style={styles.editSubtitle}>
              Update your professional information
            </Text>
          </View>
        </View>

        {showAll && (
          <>
            <SectionCard
              title="Personal Information"
              icon="person-outline"
            >
              <InputField
                label="Full Name"
                value={form.fullName}
                onChangeText={(v) => updateForm('fullName', v)}
              />
              <InputField
                label="Email Address"
                value={form.email}
                editable={false}
              />
              <InputField
                label="Phone Number"
                value={form.phone}
                onChangeText={(v) => updateForm('phone', v)}
                keyboardType="phone-pad"
              />
              <InputField
                label="Age"
                value={form.age}
                onChangeText={(v) => updateForm('age', v)}
                keyboardType="numeric"
              />
              {renderGenderDropdown()}
              <InputField
                label="City"
                value={form.city}
                onChangeText={(v) => updateForm('city', v)}
              />
              <InputField
                label="Residential Address"
                value={form.address}
                onChangeText={(v) => updateForm('address', v)}
                multiline
              />
            </SectionCard>

            <SectionCard
              title="Professional Information"
              icon="briefcase-outline"
            >
              <InputField
                label="Specialization"
                value={form.specialization}
                onChangeText={(v) => updateForm('specialization', v)}
              />
              <InputField
                label="Degrees"
                value={form.degrees}
                onChangeText={(v) => updateForm('degrees', v)}
                placeholder="Example: MBBS, FCPS"
              />
              <InputField
                label="License Number"
                value={form.licenseNumber}
                onChangeText={(v) => updateForm('licenseNumber', v)}
              />
              <InputField
                label="Years of Experience"
                value={form.yearsOfExperience}
                onChangeText={(v) =>
                  updateForm('yearsOfExperience', v)
                }
                keyboardType="numeric"
              />
            </SectionCard>
          </>
        )}

        {showConsultation && (
          <SectionCard
            title="Consultation Details"
            icon="medkit-outline"
          >
            <InputField
              label="Consultation Fee (PKR)"
              value={form.consultationFee}
              onChangeText={(v) => updateForm('consultationFee', v)}
              keyboardType="numeric"
            />
            {renderSwitch('Currently Available', form.isAvailable, (v) =>
              updateForm('isAvailable', v)
            )}
          </SectionCard>
        )}

        {showClinic && (
          <SectionCard title="Clinic Details" icon="business-outline">
            <InputField
              label="Clinic Address"
              value={form.clinicAddress}
              onChangeText={(v) => updateForm('clinicAddress', v)}
              multiline
            />
            <InputField
              label="Clinic City"
              value={form.clinicCity}
              onChangeText={(v) => updateForm('clinicCity', v)}
              placeholder="Example: Karachi"
            />
          </SectionCard>
        )}

        {showAvailability && (
          <SectionCard title="Availability" icon="calendar-outline">
            <Text style={styles.fieldLabel}>Working Days</Text>

            <View style={styles.daysContainer}>
              {WEEK_DAYS.map((day) => {
                const selected = form.workingDays.includes(day.value);

                return (
                  <TouchableOpacity
                    key={day.value}
                    style={[
                      styles.dayChip,
                      selected && styles.dayChipSelected,
                    ]}
                    onPress={() => toggleWorkingDay(day.value)}
                  >
                    <Text
                      style={[
                        styles.dayChipText,
                        selected && styles.dayChipTextSelected,
                      ]}
                    >
                      {day.label.slice(0, 3)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <InputField
              label="Start Time (HH:MM)"
              value={form.startTime}
              onChangeText={(v) => updateForm('startTime', v)}
              placeholder="09:00"
            />
            <InputField
              label="End Time (HH:MM)"
              value={form.endTime}
              onChangeText={(v) => updateForm('endTime', v)}
              placeholder="17:00"
            />
            <InputField
              label="Appointment Slot Duration (minutes)"
              value={form.slotDuration}
              onChangeText={(v) => updateForm('slotDuration', v)}
              keyboardType="numeric"
            />
          </SectionCard>
        )}

        <View style={styles.editActions}>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={closeEditing}
            disabled={saving}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.saveButton,
              saving && styles.disabledButton,
            ]}
            onPress={saveProfile}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={19}
                  color="#FFFFFF"
                />
                <Text style={styles.saveButtonText}>Save Changes</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading your profile...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.topBackButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>
          {editing ? SECTION_TITLES[activeSection] : 'My Profile'}
        </Text>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={loadProfile}
          disabled={saving}
        >
          <Ionicons
            name="refresh-outline"
            size={21}
            color={COLORS.primary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {editing ? renderEditForm() : renderProfileOverview()}
        <Text style={styles.footerText}>
          DPDRS · Your healthcare profile
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 15,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topBackButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  refreshButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    width: '100%',
    maxWidth: 850,
    alignSelf: 'center',
    padding: 16,
    paddingBottom: 35,
  },
  profileHeader: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 25,
    alignItems: 'center',
    marginBottom: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  doctorName: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  specializationText: {
    fontSize: 14,
    color: COLORS.muted,
    marginTop: 5,
    textAlign: 'center',
  },
  verificationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 13,
    gap: 6,
  },
  verifiedBadge: {
    backgroundColor: '#EAF5EF',
  },
  pendingBadge: {
    backgroundColor: '#FFF4E3',
  },
  verificationText: {
    fontSize: 12,
    fontWeight: '700',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 19,
    gap: 8,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 18,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: '#F1EDF4',
  },
  infoIcon: {
    width: 30,
    paddingTop: 2,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: COLORS.muted,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '600',
    lineHeight: 20,
  },
  sectionEditButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 13,
    marginTop: 5,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  sectionEditText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  securityButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  securityIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  securityTextContainer: {
    flex: 1,
  },
  securityTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  securityDescription: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  securityDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 17,
    gap: 12,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.text,
  },
  editSubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 3,
  },
  fieldGroup: {
    marginBottom: 15,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 7,
  },
  input: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    backgroundColor: COLORS.input,
    color: COLORS.text,
    fontSize: 14,
  },
  multilineInput: {
    minHeight: 85,
  },
  disabledInput: {
    backgroundColor: '#F0EDF2',
    color: COLORS.muted,
  },
  dropdown: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    backgroundColor: COLORS.input,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownText: {
    fontSize: 14,
    color: COLORS.text,
  },
  placeholderText: {
    color: COLORS.muted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 24, 38, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  genderModal: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 12,
  },
  genderOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  genderOptionText: {
    fontSize: 15,
    color: COLORS.text,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1EDF4',
  },
  switchLabel: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '600',
  },
  switchButton: {
    width: 45,
    height: 25,
    borderRadius: 20,
    backgroundColor: '#D8D2DE',
    padding: 3,
    justifyContent: 'center',
  },
  switchButtonActive: {
    backgroundColor: COLORS.primary,
    alignItems: 'flex-end',
  },
  switchCircle: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  switchCircleActive: {
    backgroundColor: '#FFFFFF',
  },
  daysContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 17,
  },
  dayChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.input,
  },
  dayChipSelected: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  dayChipText: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
  },
  dayChipTextSelected: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  editActions: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 15,
  },
  cancelButton: {
    flex: 1,
    minHeight: 49,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  saveButton: {
    flex: 1.5,
    minHeight: 49,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  disabledButton: {
    opacity: 0.6,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 12,
    fontSize: 14,
  },
  footerText: {
    color: COLORS.muted,
    textAlign: 'center',
    fontSize: 11,
    marginTop: 5,
  },
});

export default DoctorProfile;
