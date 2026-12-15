import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  FlatList,
} from 'react-native';

import { getCurrentLocation } from '../../services/locationService';
import DoctorClinicMap from '../../components/DoctorClinicMap/DoctorClinicMap';


import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '../../api/client';

const COLORS = {
  background: '#F7F4EE',
  card: '#FFFFFF',
  primary: '#8B72AD',
  primaryLight: '#EEE7F5',
  text: '#393344',
  muted: '#81798B',
  border: '#E8E1ED',
  green: '#34765B',
  greenLight: '#E7F3EC',
  red: '#A34E58',
  redLight: '#F8E9EA',
  grey: '#77717F',
  greyLight: '#EFEDF1',
};

const SPECIALIZATIONS = [
  'General Physician',
  'Cardiologist',
  'Dermatologist',
  'Neurologist',
  'Gynecologist',
  'Pediatrician',
  'Orthopedic Surgeon',
  'ENT Specialist',
  'Psychiatrist',
  'Urologist',
  'Ophthalmologist',
  'Dentist',
  'Pulmonologist',
  'Gastroenterologist',
  'Endocrinologist',
  'Nephrologist',
  'Oncologist',
  'Other',
];

const CITIES = [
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
  'Hyderabad',
  'Abbottabad',
  'Bahawalpur',
  'Sargodha',
  'Other',
];

// Searchable dropdown
const DropdownField = ({
  label,
  placeholder,
  value,
  options,
  onSelect,
}) => {
  const [visible, setVisible] = useState(false);
  const [searchText, setSearchText] = useState('');

  const filteredOptions = options.filter((item) =>
    item.toLowerCase().includes(searchText.toLowerCase())
  );

  const selectOption = (item) => {
    onSelect(item);
    setSearchText('');
    setVisible(false);
  };

  return (
    <View>
      <Text style={styles.label}>{label}</Text>

      <TouchableOpacity
        style={styles.dropdownField}
        onPress={() => {
          setSearchText('');
          setVisible(true);
        }}
        activeOpacity={0.8}
      >
        <Text
          style={[
            styles.dropdownValue,
            !value && styles.dropdownPlaceholder,
          ]}
        >
          {value || placeholder}
        </Text>

        <Text style={styles.dropdownArrow}>⌄</Text>
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.dropdownOverlay}>
          <View style={styles.dropdownModal}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>{label}</Text>

              <TouchableOpacity
                onPress={() => setVisible(false)}
              >
                <Text style={styles.dropdownClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.dropdownSearch}
              placeholder={`Search ${label.toLowerCase()}...`}
              placeholderTextColor={COLORS.muted}
              value={searchText}
              onChangeText={setSearchText}
              autoFocus={Platform.OS === 'web'}
            />

            <FlatList
              data={filteredOptions}
              keyExtractor={(item) => item}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.noOptionText}>
                  No matching option found.
                </Text>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.dropdownOption,
                    value === item && styles.dropdownOptionActive,
                  ]}
                  onPress={() => selectOption(item)}
                >
                  <Text
                    style={[
                      styles.dropdownOptionText,
                      value === item &&
                        styles.dropdownOptionTextActive,
                    ]}
                  >
                    {item}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const DoctorDirectoryScreen = ({ navigation }) => {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [city, setCity] = useState('');
  const [maxFee, setMaxFee] = useState('');

  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [profileVisible, setProfileVisible] = useState(false);

  const [mapLocationMessage, setMapLocationMessage] = useState('');
  const [selectedMapDoctor, setSelectedMapDoctor] = useState(null);
  const [patientLocation, setPatientLocation] = useState(null);
  const [mapVisible, setMapVisible] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);

  useEffect(() => {
    loadDoctors();
  }, []);

  // Messages for web and mobile
  const showMessage = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // A doctor is verified only when the backend identifies
  // the record as a registered and verified DPDRS doctor.
  const isVerifiedDoctor = (doctor) => {
    return (
      doctor?.recordType === 'registered' &&
      doctor?.verificationStatus === 'verified'
    );
  };

  // Booking requires all three conditions.
  const canBookDoctor = (doctor) => {
    return (
      isVerifiedDoctor(doctor) &&
      doctor?.isBookable === true &&
      doctor?.isAvailable === true
    );
  };

  const getDoctorTypeLabel = (doctor) => {
    if (isVerifiedDoctor(doctor)) {
      return '✓ Verified DPDRS Doctor';
    }

    return 'Unverified Directory Listing';
  };

  const getBookingLabel = (doctor) => {
    if (!isVerifiedDoctor(doctor)) {
      return 'Directory Listing Only';
    }

    if (!doctor.isAvailable || doctor.isBookable !== true) {
      return 'Currently Unavailable';
    }

    return 'Book Appointment';
  };

  const getAvailabilityLabel = (doctor) => {
    if (!isVerifiedDoctor(doctor)) {
      return 'Listing Only';
    }

    return doctor.isAvailable
      ? 'Available'
      : 'Unavailable';
  };

  const loadDoctors = async (filterValues = null) => {
    setLoading(true);
    setError('');

    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        throw new Error('Please login again to view doctors.');
      }

      const filters = filterValues || {
        search,
        specialization,
        city,
        maxFee,
      };

      const params = new URLSearchParams();

      if (filters.search?.trim()) {
        params.append('search', filters.search.trim());
      }

      if (filters.specialization?.trim()) {
        params.append(
          'specialization',
          filters.specialization.trim()
        );
      }

      if (filters.city?.trim()) {
        params.append('city', filters.city.trim());
      }

      if (filters.maxFee?.trim()) {
        const fee = Number(filters.maxFee);

        if (!Number.isFinite(fee) || fee < 0) {
          throw new Error('Please enter a valid maximum fee.');
        }

        params.append('maxFee', String(fee));
      }

      const query = params.toString();

      const path = `/api/doctors/directory${
        query ? `?${query}` : ''
      }`;

      const response = await apiRequest(
        path,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load doctors.'
        );
      }

      const receivedDoctors = Array.isArray(response.data.doctors)
        ? response.data.doctors
        : [];

      // Keep unavailable doctors visible.
      // Do not treat unverified directory records as bookable.
      setDoctors(receivedDoctors);
    } catch (err) {
      console.error('Doctor directory error:', err);
      setError(err.message || 'Something went wrong.');
      setDoctors([]);
    } finally {
      setLoading(false);
    }
  };

  const formatFee = (fee) => {
    if (fee === null || fee === undefined || fee === '') {
      return 'Fee not provided';
    }

    const numericFee = Number(fee);

    if (!Number.isFinite(numericFee)) {
      return 'Fee not provided';
    }

    return `PKR ${numericFee.toLocaleString('en-PK')}`;
  };

  const formatDegrees = (degrees) => {
    if (Array.isArray(degrees)) {
      return degrees.length
        ? degrees.filter(Boolean).join(', ')
        : 'Not provided';
    }

    if (typeof degrees === 'string' && degrees.trim()) {
      return degrees;
    }

    return 'Not provided';
  };

  const getWorkingHours = (doctor) => {
    const availability = doctor?.availability;

    if (!availability) {
      return 'Not provided';
    }

    const days = Array.isArray(availability.workingDays)
      ? availability.workingDays.join(', ')
      : '';

    const hours = availability.consultationHours;

    let time = '';

    if (hours?.start && hours?.end) {
      time = `${hours.start} - ${hours.end}`;
    }

    if (days && time) {
      return `${days} (${time})`;
    }

    return days || time || 'Not provided';
  };

  const openDoctorProfile = (doctor) => {
    setSelectedDoctor(doctor);
    setProfileVisible(true);
  };

  const closeDoctorProfile = () => {
    setProfileVisible(false);
    setSelectedDoctor(null);
  };

 
  
// Get patient GPS location with highest available accuracy


// Get patient location through the shared GPS service.
const getPatientLocation = async () => {
  try {
    const result = await getCurrentLocation({
      maxAccuracyMeters: 100,
      timeoutMs: 20000,
    });

    console.log('Directory Shared GPS Result:', result);

    if (!result.isUsable || result.status !== 'precise') {
      return {
        location: null,
        message: result.message ||
          'A reliable current location could not be obtained.',
      };
    }

    return {
      location: {
        latitude: result.latitude,
        longitude: result.longitude,
        accuracy: result.accuracy,
        timestamp: result.timestamp,
      },
      message: 'Current location acquired successfully.',
    };
  } catch (error) {
    console.error('Directory shared GPS error:', error);

    return {
      location: null,
      message: error.message ||
        'Unable to access your current location.',
    };
  }
};


  const openClinicDirections = async (doctor) => {
  if (!doctor) return;

  setMapLoading(true);
  setProfileVisible(false);
  setSelectedDoctor(null);
  setPatientLocation(null);
  setMapLocationMessage('');
  setSelectedMapDoctor(doctor);
  setMapVisible(true);

  try {
    const result = await getPatientLocation();

    if (result.location) {
      setPatientLocation(result.location);
      setMapLocationMessage('');
    } else {
      setPatientLocation(null);
      setMapLocationMessage(result.message);
    }
  } catch (error) {
    console.error('Opening clinic map error:', error);

    setPatientLocation(null);
    setMapLocationMessage(
      'Unable to determine your current location.'
    );
  } finally {
    setMapLoading(false);
  }
};
  // Close clinic map
  const closeClinicMap = () => {
  setMapVisible(false);
  setSelectedMapDoctor(null);
  setPatientLocation(null);
  setMapLocationMessage('');
};


  // Secure frontend booking check
  const bookAppointment = (doctor) => {
    if (!doctor?._id) {
      showMessage(
        'Error',
        'Doctor information is incomplete.'
      );
      return;
    }

    if (!isVerifiedDoctor(doctor)) {
      showMessage(
        'Booking Not Available',
        'This is an unverified directory listing. You can view its details, but appointments cannot be booked through DPDRS.'
      );
      return;
    }

    if (!canBookDoctor(doctor)) {
      showMessage(
        'Currently Unavailable',
        'This verified doctor is currently unavailable for appointment booking.'
      );
      return;
    }

    closeDoctorProfile();

    navigation.navigate('BookAppointment', { doctor });
  };

  const clearFilters = () => {
    setSearch('');
    setSpecialization('');
    setCity('');
    setMaxFee('');

    loadDoctors({
      search: '',
      specialization: '',
      city: '',
      maxFee: '',
    });
  };

  const ProfileRow = ({ label, value }) => (
    <View style={styles.profileRow}>
      <Text style={styles.profileLabel}>{label}</Text>

      <Text style={styles.profileValue}>
        {value || 'Not provided'}
      </Text>
    </View>
  );

  // Doctor profile modal
  const renderDoctorProfile = () => {
    if (!selectedDoctor) return null;

    const doctor = selectedDoctor;
    const verified = isVerifiedDoctor(doctor);
    const bookable = canBookDoctor(doctor);

    return (
      <Modal
        visible={profileVisible}
        transparent
        animationType="slide"
        onRequestClose={closeDoctorProfile}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.profileModal}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.profileContent}
            >
              <TouchableOpacity
                style={styles.modalClose}
                onPress={closeDoctorProfile}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>

              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>
                  {(doctor.fullName || 'D')
                    .replace(/^Dr\.?\s*/i, '')
                    .charAt(0)
                    .toUpperCase()}
                </Text>
              </View>

              <Text style={styles.profileName}>
                {doctor.fullName || 'Doctor'}
              </Text>

              <Text style={styles.profileSpecialty}>
                {doctor.specialization ||
                  'Specialization not provided'}
              </Text>

              <View
                style={[
                  styles.profileVerified,
                  !verified && styles.profileUnverified,
                ]}
              >
                <Text
                  style={[
                    styles.profileVerifiedText,
                    !verified && styles.profileUnverifiedText,
                  ]}
                >
                  {getDoctorTypeLabel(doctor)}
                </Text>
              </View>

              <View style={styles.profileSection}>
                <Text style={styles.profileSectionTitle}>
                  Professional Information
                </Text>

                <ProfileRow
                  label="Qualifications"
                  value={formatDegrees(doctor.degrees)}
                />

                <ProfileRow
                  label="Specialization"
                  value={doctor.specialization}
                />

                <ProfileRow
                  label="Experience"
                  value={
                    doctor.yearsOfExperience !== null &&
                    doctor.yearsOfExperience !== undefined
                      ? `${doctor.yearsOfExperience} years`
                      : 'Not provided'
                  }
                />

                <ProfileRow
                  label="Consultation Fee"
                  value={formatFee(doctor.consultationFee)}
                />

                {doctor.rating !== null &&
                  doctor.rating !== undefined && (
                    <ProfileRow
                      label="Rating"
                      value={`★ ${doctor.rating} (${
                        doctor.totalReviews || 0
                      } reviews)`}
                    />
                  )}
              </View>

              <View style={styles.profileSection}>
                <Text style={styles.profileSectionTitle}>
                  Clinic Information
                </Text>

                <ProfileRow
                  label="Clinic Address"
                  value={doctor.clinicAddress}
                />

                <ProfileRow
                  label="City"
                  value={doctor.clinicCity}
                />

                <ProfileRow
                  label="Working Days & Hours"
                  value={getWorkingHours(doctor)}
                />

                <ProfileRow
                  label="Availability"
                  value={
                    !verified
                      ? 'Not verified for DPDRS booking'
                      : doctor.isAvailable
                        ? 'Currently Available'
                        : 'Currently Unavailable'
                  }
                />

                <ProfileRow
                  label="Directory Source"
                  value={doctor.source}
                />
              </View>

              <TouchableOpacity
                style={styles.mapButton}
                onPress={() => openClinicDirections(doctor)}
                activeOpacity={0.85}
              >
                <Text style={styles.mapButtonText}>
                  View Clinic on Map & Directions
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.bookButton,
                  !bookable && styles.disabledBookButton,
                ]}
                disabled={!bookable}
                onPress={() => bookAppointment(doctor)}
                activeOpacity={0.85}
              >
                <Text style={styles.bookButtonText}>
                  {getBookingLabel(doctor)}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.closeProfileButton}
                onPress={closeDoctorProfile}
              >
                <Text style={styles.closeProfileText}>
                  Close Profile
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Doctor Directory</Text>

        <Text style={styles.subtitle}>
          Explore verified DPDRS doctors and other directory
          listings. Booking is available only with verified,
          available doctors.
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.filterCard}>
          <Text style={styles.filterTitle}>
            Find a Doctor
          </Text>

          <Text style={styles.label}>
            Doctor name or specialization
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Search doctors..."
            placeholderTextColor={COLORS.muted}
            value={search}
            onChangeText={setSearch}
          />

          <DropdownField
            label="Specialization"
            placeholder="Select specialization"
            value={specialization}
            options={SPECIALIZATIONS}
            onSelect={setSpecialization}
          />

          <DropdownField
            label="City"
            placeholder="Select city"
            value={city}
            options={CITIES}
            onSelect={setCity}
          />

          <Text style={styles.label}>
            Maximum consultation fee (PKR)
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Enter maximum fee"
            placeholderTextColor={COLORS.muted}
            keyboardType="numeric"
            value={maxFee}
            onChangeText={setMaxFee}
          />

          <View style={styles.filterActions}>
            <TouchableOpacity
              style={[
                styles.searchButton,
                loading && styles.disabledAction,
              ]}
              onPress={() => loadDoctors()}
              disabled={loading}
            >
              <Text style={styles.searchButtonText}>
                Search Doctors
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.clearButton,
                loading && styles.disabledAction,
              ]}
              onPress={clearFilters}
              disabled={loading}
            >
              <Text style={styles.clearButtonText}>
                Clear
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>
            Doctors
          </Text>

          {!loading && (
            <Text style={styles.countText}>
              {doctors.length} found
            </Text>
          )}
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color={COLORS.primary}
            style={styles.loader}
          />
        ) : error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              Unable to load doctors
            </Text>

            <Text style={styles.emptyText}>
              {error}
            </Text>

            <TouchableOpacity
              style={styles.searchButton}
              onPress={() => loadDoctors()}
            >
              <Text style={styles.searchButtonText}>
                Try Again
              </Text>
            </TouchableOpacity>
          </View>
        ) : doctors.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              No doctors found
            </Text>

            <Text style={styles.emptyText}>
              Try changing or clearing your filters.
            </Text>
          </View>
        ) : (
          doctors.map((doctor, index) => {
            const verified = isVerifiedDoctor(doctor);
            const bookable = canBookDoctor(doctor);

            return (
              <View
                key={doctor._id || `doctor-${index}`}
                style={styles.doctorCard}
              >
                <View style={styles.doctorTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(doctor.fullName || 'D')
                        .replace(/^Dr\.?\s*/i, '')
                        .charAt(0)
                        .toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.doctorInfo}>
                    <Text style={styles.doctorName}>
                      {doctor.fullName || 'Doctor'}
                    </Text>

                    <Text style={styles.specialty}>
                      {doctor.specialization ||
                        'Specialization not provided'}
                    </Text>

                    <Text
                      style={[
                        styles.verified,
                        !verified && styles.unverifiedText,
                      ]}
                    >
                      {getDoctorTypeLabel(doctor)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      !verified
                        ? styles.listingBadge
                        : doctor.isAvailable
                          ? styles.availableBadge
                          : styles.unavailableBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        !verified
                          ? styles.listingText
                          : doctor.isAvailable
                            ? styles.availableText
                            : styles.unavailableText,
                      ]}
                    >
                      {getAvailabilityLabel(doctor)}
                    </Text>
                  </View>
                </View>

                <View style={styles.details}>
                  <Text style={styles.detailText}>
                    Qualifications: {formatDegrees(doctor.degrees)}
                  </Text>

                  <Text style={styles.detailText}>
                    Experience:{' '}
                    {doctor.yearsOfExperience ?? 'Not provided'}
                    {doctor.yearsOfExperience !== null &&
                    doctor.yearsOfExperience !== undefined
                      ? ' years'
                      : ''}
                  </Text>

                  <Text style={styles.detailText}>
                    Fee: {formatFee(doctor.consultationFee)}
                  </Text>

                  <Text style={styles.detailText}>
                    City: {doctor.clinicCity || 'Not provided'}
                  </Text>

                  <Text style={styles.detailText}>
                    Clinic: {doctor.clinicAddress || 'Not provided'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.profileButton}
                  onPress={() => openDoctorProfile(doctor)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.profileButtonText}>
                    View Profile
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.mapButton}
                  onPress={() => openClinicDirections(doctor)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.mapButtonText}>
                    View Clinic on Map & Directions
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.bookButton,
                    !bookable && styles.disabledBookButton,
                  ]}
                  disabled={!bookable}
                  onPress={() => bookAppointment(doctor)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.bookButtonText}>
                    {getBookingLabel(doctor)}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>

            {renderDoctorProfile()}

      <Modal
        visible={mapVisible}
        transparent
        animationType="slide"
        onRequestClose={closeClinicMap}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.mapModal}>
            <View style={styles.mapModalHeader}>
              <Text style={styles.mapModalTitle}>
                Clinic Location & Directions
              </Text>

              <TouchableOpacity
                onPress={closeClinicMap}
                style={styles.mapModalClose}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedMapDoctor && (
              <Text style={styles.mapDoctorName}>
                {selectedMapDoctor.fullName || 'Doctor'}
              </Text>
            )}

            {mapLoading ? (
              <View style={styles.mapLoading}>
                <ActivityIndicator
                  size="large"
                  color={COLORS.primary}
                />
                <Text style={styles.mapLoadingText}>
                  Getting your location...
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.mapContent}
                contentContainerStyle={styles.mapContentContainer}
              >
                <DoctorClinicMap
                  doctor={selectedMapDoctor}
                  patientLocation={patientLocation}
                />

                {!patientLocation && (
            <Text style={styles.mapHint}>
              {mapLocationMessage ||
                'Your current location is unavailable. The clinic is still displayed, but directions cannot be calculated.'}
            </Text>
          )}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.closeProfileButton}
              onPress={closeClinicMap}
            >
              <Text style={styles.closeProfileText}>
                Close Map
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  header: {
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 18,
  },

  backButton: {
    alignSelf: 'flex-start',
    marginBottom: 14,
  },

  backText: {
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: '600',
  },

  title: {
    fontSize: 27,
    fontWeight: '800',
    color: COLORS.text,
  },

  subtitle: {
    color: COLORS.muted,
    marginTop: 6,
    fontSize: 14,
    lineHeight: 21,
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 18,
    paddingBottom: 35,
  },

  filterCard: {
    backgroundColor: COLORS.card,
    padding: 17,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 22,
  },

  filterTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 14,
  },

  label: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 7,
    marginTop: 11,
  },

  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: '#FFFEFC',
  },

  dropdownField: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 13,
    backgroundColor: '#FFFEFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  dropdownValue: {
    color: COLORS.text,
    fontSize: 14,
  },

  dropdownPlaceholder: {
    color: COLORS.muted,
  },

  dropdownArrow: {
    color: COLORS.primary,
    fontSize: 20,
    fontWeight: '700',
  },

  dropdownOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 24, 38, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  dropdownModal: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '75%',
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 17,
  },

  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  dropdownTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },

  dropdownClose: {
    fontSize: 20,
    color: COLORS.primary,
    fontWeight: '700',
    padding: 5,
  },

  dropdownSearch: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: COLORS.text,
    marginBottom: 10,
  },

  dropdownOption: {
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  dropdownOptionActive: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 8,
  },

  dropdownOptionText: {
    color: COLORS.text,
    fontSize: 14,
  },

  dropdownOptionTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },

  noOptionText: {
    textAlign: 'center',
    color: COLORS.muted,
    padding: 18,
  },

  filterActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 17,
  },

  searchButton: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },

  searchButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },

  clearButton: {
    paddingHorizontal: 19,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: COLORS.primaryLight,
  },

  clearButtonText: {
    color: COLORS.primary,
    fontWeight: '700',
  },

  disabledAction: {
    opacity: 0.55,
  },

  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },

  resultsTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.text,
  },

  countText: {
    color: COLORS.muted,
    fontSize: 13,
  },

  loader: {
    marginTop: 35,
  },

  doctorCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },

  doctorTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  avatar: {
    width: 49,
    height: 49,
    borderRadius: 25,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarText: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.primary,
  },

  doctorInfo: {
    flex: 1,
    marginLeft: 11,
  },

  doctorName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },

  specialty: {
    color: COLORS.primary,
    fontSize: 13,
    marginTop: 3,
  },

  verified: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },

  unverifiedText: {
    color: COLORS.grey,
  },

  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },

  availableBadge: {
    backgroundColor: COLORS.greenLight,
  },

  unavailableBadge: {
    backgroundColor: COLORS.redLight,
  },

  listingBadge: {
    backgroundColor: COLORS.greyLight,
  },

  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },

  availableText: {
    color: COLORS.green,
  },

  unavailableText: {
    color: COLORS.red,
  },

  listingText: {
    color: COLORS.grey,
  },

  details: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 14,
    paddingTop: 11,
    gap: 7,
  },

  detailText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
  },

  profileButton: {
    marginTop: 15,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },

  profileButtonText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },

  mapButton: {
    marginTop: 10,
    backgroundColor: '#F1EDF5',
    borderWidth: 1,
    borderColor: '#D9CDE7',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },

  mapButtonText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },

  bookButton: {
    marginTop: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },

  disabledBookButton: {
    backgroundColor: '#D8D2DD',
  },

  bookButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },

  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  emptyTitle: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 16,
  },

  emptyText: {
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 13,
  },

  // Profile modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 24, 38, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 15,
  },
    mapModal: {
    backgroundColor: COLORS.background,
    width: '100%',
    maxWidth: 600,
    maxHeight: '90%',
    borderRadius: 20,
    padding: 16,
    overflow: 'hidden',
  },

  mapModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },

  mapModalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    flex: 1,
  },

  mapModalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },

  mapDoctorName: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
  },

  mapContent: {
    flexGrow: 0,
  },

  mapContentContainer: {
    paddingBottom: 8,
  },

  mapLoading: {
    height: 300,
    justifyContent: 'center',
    alignItems: 'center',
  },

  mapLoadingText: {
    color: COLORS.muted,
    marginTop: 12,
    fontSize: 13,
  },

  mapHint: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 10,
    textAlign: 'center',
  },

  profileModal: {
    backgroundColor: COLORS.background,
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderRadius: 20,
    overflow: 'hidden',
  },

  profileContent: {
    padding: 20,
    paddingBottom: 25,
  },

  modalClose: {
    alignSelf: 'flex-end',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },

  modalCloseText: {
    color: COLORS.primary,
    fontSize: 17,
    fontWeight: '700',
  },

  profileAvatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 5,
  },

  profileAvatarText: {
    color: COLORS.primary,
    fontSize: 32,
    fontWeight: '800',
  },

  profileName: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginTop: 12,
  },

  profileSpecialty: {
    color: COLORS.primary,
    textAlign: 'center',
    fontSize: 14,
    marginTop: 5,
  },

  profileVerified: {
    alignSelf: 'center',
    backgroundColor: COLORS.greenLight,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 10,
  },

  profileVerifiedText: {
    color: COLORS.green,
    fontWeight: '700',
    fontSize: 12,
  },

  profileUnverified: {
    backgroundColor: COLORS.greyLight,
  },

  profileUnverifiedText: {
    color: COLORS.grey,
  },

  profileSection: {
    backgroundColor: COLORS.card,
    padding: 15,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 17,
  },

  profileSectionTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },

  profileRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 10,
  },

  profileLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },

  profileValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 19,
  },

  closeProfileButton: {
    marginTop: 11,
    paddingVertical: 12,
    alignItems: 'center',
  },

  closeProfileText: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '700',
  },
});

export default DoctorDirectoryScreen;