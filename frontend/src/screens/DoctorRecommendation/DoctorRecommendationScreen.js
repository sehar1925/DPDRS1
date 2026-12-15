
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { apiRequest } from '../../api/client';

import DoctorClinicMap from '../../components/DoctorClinicMap/DoctorClinicMap';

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
  warning: '#A36B35',
};

const DoctorRecommendationScreen = ({ navigation, route }) => {
  const diseases = route?.params?.diseases || [];

  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [patientCity, setPatientCity] = useState('');
  const [locationBasedSearch, setLocationBasedSearch] = useState(false);
  const [locationMessage, setLocationMessage] = useState(
    'Checking your location...'
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedMapDoctor, setSelectedMapDoctor] = useState(null);
  const [patientLocation, setPatientLocation] = useState(null);

  useEffect(() => {
    loadRecommendations();
  }, []);

  const showMessage = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  

const getPatientLocation = async () => {
  try {
    const permission =
      await Location.requestForegroundPermissionsAsync();

    if (permission.status !== 'granted') {
      setLocationMessage(
        'Location permission not granted. Showing city-based results.'
      );
      return null;
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
      mayShowUserSettingsDialog: true,
    });

    const { latitude, longitude, accuracy } = position.coords;

    console.log('Recommendation GPS Fix:', {
      latitude,
      longitude,
      accuracyMeters: accuracy,
      timestamp: position.timestamp,
    });

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      setLocationMessage(
        'Invalid GPS location. Showing city-based results.'
      );
      return null;
    }

    if (
      !Number.isFinite(accuracy) ||
      accuracy > 100
    ) {
      console.warn(
        'Recommendation GPS rejected: accuracy is unreliable.',
        accuracy
      );

      setLocationMessage(
        'Your location is not accurate enough. Showing city-based results.'
      );
      return null;
    }

    setLocationMessage(
      `Accurate GPS location acquired (±${Math.round(accuracy)} metres).`
    );

    return {
      latitude,
      longitude,
      accuracy,
      timestamp: position.timestamp,
    };
  } catch (error) {
    console.error('Recommendation GPS error:', error);

    setLocationMessage(
      'Unable to access GPS. Showing city-based results.'
    );

    return null;
  }
};



  const loadRecommendations = async () => {
    setLoading(true);
    setError('');

    try {
      if (!diseases.length) {
        setError(
          'No prediction results found. Please complete disease prediction first.'
        );
        setLoading(false);
        return;
      }

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        setError('Your login session is missing. Please login again.');
        setLoading(false);
        return;
      }

      const currentPatientLocation = await getPatientLocation();

      setPatientLocation(currentPatientLocation);

      const params = new URLSearchParams();

      params.append('diseases', diseases.slice(0, 3).join(','));

     if (currentPatientLocation) {
        params.append('latitude', String(currentPatientLocation.latitude));
        params.append('longitude', String(currentPatientLocation.longitude));
      }
      const response = await apiRequest(
        `/api/doctors/recommendations?${params.toString()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message ||
            'Unable to load doctor recommendations.'
        );
      }

      const data = response.data;

      setDoctors(
        Array.isArray(data.recommendations)
          ? data.recommendations
          : []
      );

      setSpecializations(
        Array.isArray(data.relevantSpecializations)
          ? data.relevantSpecializations
          : []
      );

      setPatientCity(data.patientCity || '');
      setLocationBasedSearch(Boolean(data.locationBasedSearch));

      if (!data.locationBasedSearch && data.patientCity) {
        setLocationMessage(
          `Showing recommendations based on your registered city: ${data.patientCity}`
        );
      }
    } catch (err) {
      console.error('Doctor recommendations error:', err);

      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const formatFee = (fee) => {
    if (fee === undefined || fee === null || fee === '') {
      return 'Fee not provided';
    }

    return `PKR ${Number(fee).toLocaleString('en-PK')}`;
  };

  const formatDistance = (distance) => {
    if (distance === null || distance === undefined) {
      return null;
    }

    const value = Number(distance);

    return Number.isFinite(value)
      ? `${value.toFixed(1)} km away`
      : null;
  };

  
  const formatWorkingHours = (availability) => {
    const hours = availability?.consultationHours;

    if (!hours?.start || !hours?.end) {
      return 'Hours not provided';
    }

    return `${hours.start} - ${hours.end}`;
  };

  // Open clinic location and directions in Google Maps
  const openClinicMap = (doctor) => {
  setSelectedMapDoctor(doctor);
};
 const openClinicDirections = (doctor) => {
  if (!doctor?._id) {
    showMessage(
      'Location Unavailable',
      'Doctor information is missing.'
    );
    return;
  }

  setSelectedDoctor(null);
  setSelectedMapDoctor(doctor);
};

  // Open existing appointment booking screen
  const bookAppointment = (doctor) => {
    if (!doctor?._id) {
      showMessage(
        'Unable to Book',
        'Doctor information is missing. Please try again.'
      );
      return;
    }

    setSelectedDoctor(null);
    console.log('RECOMMENDATION SELECTED DOCTOR:', {
  name: doctor.fullName,
  id: doctor._id,
});

    navigation.navigate('BookAppointment', {
      doctor: doctor,
    });
  };

  const renderDoctor = (doctor) => {
    const distance = formatDistance(doctor.distanceKm);

    return (
      <View key={doctor._id} style={styles.doctorCard}>
        <View style={styles.doctorHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {doctor.fullName?.charAt(0)?.toUpperCase() || 'D'}
            </Text>
          </View>

          <View style={styles.doctorHeading}>
            <Text style={styles.doctorName}>
              {doctor.fullName || 'Doctor'}
            </Text>

            <Text style={styles.detailText}>
              Doctor ID: {doctor._id}
            </Text>

            <Text style={styles.specialization}>
              {doctor.specialization || 'Specialization not provided'}
            </Text>
          </View>

          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedText}>Verified</Text>
          </View>
        </View>

        <View style={styles.separator} />

        <Text style={styles.detailText}>
          Education: {doctor.degrees || 'Not provided'}
        </Text>

        <Text style={styles.detailText}>
          Experience: {doctor.yearsOfExperience ?? 'Not provided'} years
        </Text>

        <Text style={styles.detailText}>
          Consultation Fee: {formatFee(doctor.consultationFee)}
        </Text>

        <Text style={styles.detailText}>
          Clinic: {doctor.clinicAddress || 'Address not provided'}
        </Text>

        <Text style={styles.detailText}>
          City: {doctor.clinicCity || 'Not provided'}
        </Text>

        {distance ? (
          <Text style={styles.distanceText}>{distance}</Text>
        ) : null}

        <Text style={styles.detailText}>
          Working Hours: {formatWorkingHours(doctor.availability)}
        </Text>

        <Text style={styles.detailText}>
          Rating: {doctor.rating ? `${doctor.rating} / 5` : 'Not rated'}
          {doctor.totalReviews
            ? ` (${doctor.totalReviews} reviews)`
            : ''}
        </Text>

        {/* View Profile */}
        <TouchableOpacity
          style={styles.profileButton}
          onPress={() => setSelectedDoctor(doctor)}
        >
          <Text style={styles.profileButtonText}>View Profile</Text>
        </TouchableOpacity>

        {/* View Clinic on Map */}
<TouchableOpacity
  style={styles.mapButton}
  onPress={() => openClinicMap(doctor)}>
  <Text style={styles.mapButtonText}>
    View Clinic on Map
  </Text>
</TouchableOpacity>

{/* Get Directions */}
<TouchableOpacity
  style={styles.directionsButton}
  onPress={() => openClinicDirections(doctor)}
>
  <Text style={styles.directionsButtonText}>
  Directions & Route
</Text>
</TouchableOpacity>

        {/* Book Appointment */}
        <TouchableOpacity
          style={styles.bookButton}
          onPress={() => bookAppointment(doctor)}
        >
          <Text style={styles.bookButtonText}>Book Appointment</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Recommended Doctors</Text>

        <Text style={styles.subtitle}>
          Doctors related to your predicted conditions
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Your Predicted Conditions</Text>

          {diseases.slice(0, 3).map((disease, index) => (
            <Text key={`${disease}-${index}`} style={styles.diseaseText}>
              • {disease}
            </Text>
          ))}
        </View>

        <View style={styles.locationCard}>
          <Text style={styles.sectionTitle}>Location</Text>

          <Text style={styles.locationText}>
            {locationMessage}
          </Text>

          {patientCity ? (
            <Text style={styles.locationText}>
              Registered city: {patientCity}
            </Text>
          ) : null}
        </View>

        {specializations.length > 0 && (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>
              Relevant Specializations
            </Text>

            <Text style={styles.detailText}>
              {specializations.join(', ')}
            </Text>
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />

            <Text style={styles.loadingText}>
              Finding relevant doctors...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Unable to Load Doctors</Text>

            <Text style={styles.emptyText}>{error}</Text>

            <TouchableOpacity
              style={styles.profileButton}
              onPress={loadRecommendations}
            >
              <Text style={styles.profileButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : doctors.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              No Matching Doctors Found
            </Text>

            <Text style={styles.emptyText}>
              No verified and available doctors matching these
              specializations were found.
            </Text>

            <TouchableOpacity
              style={styles.profileButton}
              onPress={loadRecommendations}
            >
              <Text style={styles.profileButtonText}>Refresh</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={styles.resultsTitle}>
              {doctors.length} Recommended Doctor
              {doctors.length === 1 ? '' : 's'}
            </Text>

            {doctors.map(renderDoctor)}
          </>
        )}

        <Text style={styles.disclaimer}>
          These recommendations are based on estimated disease
          predictions and doctor information available in the system.
          Prediction results are not a medical diagnosis. Consult a
          qualified doctor for clinical assessment.
        </Text>
      </ScrollView>

      {/* Doctor Profile Modal */}
      <Modal
        visible={Boolean(selectedDoctor)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDoctor(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Doctor Profile</Text>

              {selectedDoctor && (
                <>
                  <Text style={styles.modalDoctorName}>
                    {selectedDoctor.fullName}
                  </Text>

                  <Text style={styles.specialization}>
                    {selectedDoctor.specialization}
                  </Text>

                  <View style={styles.separator} />

                  <Text style={styles.detailText}>
                    Degrees: {selectedDoctor.degrees || 'Not provided'}
                  </Text>

                  <Text style={styles.detailText}>
                    Experience: {selectedDoctor.yearsOfExperience ?? 'Not provided'} years
                  </Text>

                  <Text style={styles.detailText}>
                    Consultation Fee: {formatFee(selectedDoctor.consultationFee)}
                  </Text>

                  <Text style={styles.detailText}>
                    Clinic Address: {selectedDoctor.clinicAddress || 'Not provided'}
                  </Text>

                  <Text style={styles.detailText}>
                    Clinic City: {selectedDoctor.clinicCity || 'Not provided'}
                  </Text>

                  

                  <Text style={styles.detailText}>
                    Working Hours: {formatWorkingHours(selectedDoctor.availability)}
                  </Text>

                  <Text style={styles.detailText}>
                    Working Days: {Array.isArray(selectedDoctor.availability?.workingDays)
                      ? selectedDoctor.availability.workingDays.join(', ')
                      : 'Not provided'}
                  </Text>

                  <Text style={styles.detailText}>
                    Rating: {selectedDoctor.rating || 'Not rated'}
                    {selectedDoctor.totalReviews
                      ? ` (${selectedDoctor.totalReviews} reviews)`
                      : ''}
                  </Text>

                  {/* View Clinic on Map in Profile */}
<TouchableOpacity
  style={styles.mapButton}
  onPress={() => openClinicMap(selectedDoctor)}
>
  <Text style={styles.mapButtonText}>
    View Clinic on Map
  </Text>
</TouchableOpacity>

{/* Get Directions in Profile */}
<TouchableOpacity
  style={styles.directionsButton}
  onPress={() => openClinicDirections(selectedDoctor)}
>
  <Text style={styles.directionsButtonText}>
    Get Directions
  </Text>
</TouchableOpacity>

                  {/* Book Appointment in Profile */}
                  <TouchableOpacity
                    style={styles.bookButton}
                    onPress={() => bookAppointment(selectedDoctor)}
                  >
                    <Text style={styles.bookButtonText}>
                      Book Appointment
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setSelectedDoctor(null)}
              >
                <Text style={styles.closeButtonText}>Close Profile</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* Doctor Clinic Map Modal */}
<Modal
  visible={Boolean(selectedMapDoctor)}
  transparent
  animationType="slide"
  onRequestClose={() => setSelectedMapDoctor(null)}
>
  <View style={styles.modalOverlay}>
    <View style={styles.modalCard}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.modalTitle}>Clinic Location</Text>

        {selectedMapDoctor && (
          <DoctorClinicMap
          doctor={selectedMapDoctor}
          patientLocation={patientLocation}
        />
        )}

        <TouchableOpacity
          style={styles.closeButton}
          onPress={() => setSelectedMapDoctor(null)}
        >
          <Text style={styles.closeButtonText}>Close Map</Text>
        </TouchableOpacity>
      </ScrollView>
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
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 18,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  backText: {
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 14,
    marginTop: 5,
  },
  content: {
    padding: 18,
    paddingBottom: 35,
  },
  infoCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  locationCard: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 9,
  },
  diseaseText: {
    color: COLORS.text,
    fontSize: 14,
    marginBottom: 5,
  },
  locationText: {
    color: COLORS.muted,
    fontSize: 13,
    marginBottom: 4,
  },
  doctorCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 17,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  doctorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: COLORS.primary,
    fontSize: 21,
    fontWeight: '700',
  },
  doctorHeading: {
    flex: 1,
  },
  doctorName: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  specialization: {
    color: COLORS.primary,
    fontSize: 13,
    marginTop: 4,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  verifiedBadge: {
    backgroundColor: COLORS.greenLight,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  verifiedText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },
  separator: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },
  detailText: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 21,
    marginBottom: 5,
  },
  distanceText: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '700',
    marginVertical: 5,
  },
  profileButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 13,
  },
  profileButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  mapButton: {
    backgroundColor: COLORS.greenLight,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mapButtonText: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  directionsButton: {
  backgroundColor: COLORS.primaryLight,
  paddingVertical: 11,
  paddingHorizontal: 12,
  borderRadius: 10,
  alignItems: 'center',
  marginTop: 4,
  marginBottom: 8,
  borderWidth: 1,
  borderColor: COLORS.border,
},
directionsButtonText: {
  color: COLORS.primary,
  fontSize: 13,
  fontWeight: '700',
  textAlign: 'center',
},
  bookButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  bookButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  center: {
    alignItems: 'center',
    padding: 35,
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 12,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    padding: 22,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 17,
    marginBottom: 8,
  },
  emptyText: {
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 21,
  },
  resultsTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 13,
    marginTop: 5,
  },
  disclaimer: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 10,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 20, 40, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 22,
    maxHeight: '85%',
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 15,
  },
  modalDoctorName: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '700',
  },
  closeButton: {
    backgroundColor: COLORS.primaryLight,
    padding: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 20,
  },
  closeButtonText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});

export default DoctorRecommendationScreen;
