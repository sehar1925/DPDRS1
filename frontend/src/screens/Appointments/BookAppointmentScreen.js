import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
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
};

const generateDates = (numberOfDays = 14) => {
  const dates = [];

  for (let i = 1; i <= numberOfDays; i++) {
    const date = new Date();
    date.setDate(date.getDate() + i);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    dates.push({
      value: `${year}-${month}-${day}`,
      date,
    });
  }

  return dates;
};

const formatDate = (dateString) => {
  const date = new Date(`${dateString}T12:00:00`);

  return date.toLocaleDateString('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
};

const BookAppointmentScreen = ({ navigation, route }) => {
  const doctor = route?.params?.doctor;
  const doctorId = doctor?._id || route?.params?.doctorId;
  console.log('BOOKING SCREEN DOCTOR:', {
  name: doctor?.fullName,
  id: doctorId,
});

  const [dates] = useState(() => generateDates(14));
  const [selectedDate, setSelectedDate] = useState(
    () => generateDates(14)[0].value
  );

  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [reason, setReason] = useState('');
  const [patientConsent, setPatientConsent] = useState(false);

  const [loadingSlots, setLoadingSlots] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const showMessage = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Load latest available slots from backend.
  const loadAvailableSlots = useCallback(async () => {
    if (!doctorId || !selectedDate) {
      setError('Doctor information or appointment date is missing.');
      return;
    }

    setLoadingSlots(true);
    setError('');
    setSelectedSlot(null);
    setSlots([]);

    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        throw new Error('Login session missing. Please login again.');
      }
      console.log('SLOTS REQUEST DOCTOR ID:', doctorId);
      console.log('SLOTS REQUEST DATE:', selectedDate);

      const response = await apiRequest(
        `/api/appointments/${doctorId}/slots?date=${selectedDate}&_=${Date.now()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load available slots.'
        );
      }

      setSlots(
        Array.isArray(response.data.slots)
          ? response.data.slots
          : []
      );
    } catch (err) {
      console.error('Available slots error:', err);
      setError(err.message || 'Unable to load appointment slots.');
    } finally {
      setLoadingSlots(false);
    }
  }, [doctorId, selectedDate]);

  // Automatically refresh slots whenever this screen becomes active.
  useFocusEffect(
    useCallback(() => {
      loadAvailableSlots();
      return undefined;
    }, [loadAvailableSlots])
  );

  const formatFee = () => {
    if (
      doctor?.consultationFee === undefined ||
      doctor?.consultationFee === null
    ) {
      return 'Not provided';
    }

    return `PKR ${Number(doctor.consultationFee).toLocaleString('en-PK')}`;
  };

  const submitBooking = async () => {
    if (!selectedSlot) {
      showMessage('Select Time', 'Please select an available time slot.');
      return;
    }

    if (!patientConsent) {
      showMessage(
        'Consent Required',
        'Please confirm your consent before submitting the appointment request.'
      );
      return;
    }

    setBooking(true);
    setError('');

    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        throw new Error('Login session missing. Please login again.');
      }

      const response = await apiRequest(
        '/api/appointments',
        'POST',
        {
          doctorId,
          appointmentDate: selectedDate,
          startTime: selectedSlot.startTime,

          reason: reason.trim(),
          patientConsent: true,
        },
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Appointment booking failed.'
        );
      }

      setSuccessMessage(
        'Your appointment request has been submitted successfully. Please wait for the doctor to accept or reject your request.'
      );

      setSelectedSlot(null);
      setPatientConsent(false);
      setReason('');

      await loadAvailableSlots();
    } catch (err) {
      console.error('Appointment booking error:', err);
      showMessage('Booking Failed', err.message);
    } finally {
      setBooking(false);
    }
  };

  if (!doctorId) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>
          Doctor information is missing.
        </Text>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.primaryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Book Appointment</Text>

        <Text style={styles.subtitle}>
          Select your preferred date and available time
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {successMessage ? (
          <View style={styles.successCard}>
            <Text style={styles.successTitle}>
              Appointment Request Submitted!
            </Text>

            <Text style={styles.successText}>
              {successMessage}
            </Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.primaryButtonText}>
                Back to Doctors
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Doctor Details */}
            <View style={styles.doctorCard}>
              <Text style={styles.sectionTitle}>Doctor Details</Text>

              <Text style={styles.doctorName}>
                {doctor?.fullName || 'Selected Doctor'}
              </Text>

              <Text style={styles.specialization}>
                {doctor?.specialization || 'Specialization not provided'}
              </Text>

              <Text style={styles.detail}>
                Clinic: {doctor?.clinicAddress || 'Not provided'}
              </Text>

              <Text style={styles.detail}>
                City: {doctor?.clinicCity || 'Not provided'}
              </Text>

              <Text style={styles.fee}>
                Consultation Fee: {formatFee()}
              </Text>
            </View>

            {/* Appointment Date */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                1. Select Appointment Date
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
              >
                {dates.map((item) => {
                  const active = selectedDate === item.value;

                  return (
                    <TouchableOpacity
                      key={item.value}
                      style={[
                        styles.dateButton,
                        active && styles.selectedButton,
                      ]}
                      onPress={() => setSelectedDate(item.value)}
                    >
                      <Text
                        style={[
                          styles.dateText,
                          active && styles.selectedText,
                        ]}
                      >
                        {formatDate(item.value)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Available Time Slots */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                2. Available Time Slots
              </Text>

              {loadingSlots ? (
                <ActivityIndicator
                  size="large"
                  color={COLORS.primary}
                />
              ) : error ? (
                <View>
                  <Text style={styles.errorText}>{error}</Text>

                  <TouchableOpacity
                    style={styles.retryButton}
                    onPress={loadAvailableSlots}
                  >
                    <Text style={styles.retryText}>Try Again</Text>
                  </TouchableOpacity>
                </View>
              ) : slots.filter((slot) => slot.available).length === 0 ? (
                <Text style={styles.mutedText}>
                  No available slots for this date. Please select another date.
                </Text>
              ) : (
                <View style={styles.slotsContainer}>
                  {slots.map((slot, index) => {
                    const available = Boolean(slot.available);
                    const active =
                      selectedSlot?.startTime === slot.startTime;

                    return (
                      <TouchableOpacity
                        key={`${slot.startTime}-${index}`}
                        disabled={!available}
                        style={[
                          styles.slotButton,
                          active && styles.selectedButton,
                          !available && styles.disabledSlot,
                        ]}
                        onPress={() => setSelectedSlot(slot)}
                      >
                        <Text
                          style={[
                            styles.slotText,
                            active && styles.selectedText,
                            !available && styles.disabledText,
                          ]}
                        >
                          {slot.startTime} - {slot.endTime}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Reason */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                3. Reason for Appointment
              </Text>

              <TextInput
                style={styles.reasonInput}
                placeholder="Briefly describe why you want to consult this doctor (optional)"
                placeholderTextColor={COLORS.muted}
                multiline
                numberOfLines={4}
                value={reason}
                onChangeText={setReason}
              />
            </View>

            {/* Patient Consent */}
            <TouchableOpacity
              style={styles.consentRow}
              onPress={() => setPatientConsent(!patientConsent)}
            >
              <View
                style={[
                  styles.checkbox,
                  patientConsent && styles.checkboxSelected,
                ]}
              >
                {patientConsent && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </View>

              <Text style={styles.consentText}>
                I confirm that the appointment information is correct and agree to submit this appointment request to the selected doctor.
              </Text>
            </TouchableOpacity>

            {/* Submit Appointment */}
            <TouchableOpacity
              style={[
                styles.primaryButton,
                (booking || loadingSlots) && styles.buttonDisabled,
              ]}
              disabled={booking || loadingSlots}
              onPress={submitBooking}
            >
              {booking ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Confirm Appointment Request
                </Text>
              )}
            </TouchableOpacity>

            <Text style={styles.pendingNote}>
              Your appointment will remain pending until the doctor responds.
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },

  header: {
    paddingTop: 45,
    paddingHorizontal: 20,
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
    fontSize: 13,
    marginTop: 5,
  },

  content: {
    padding: 18,
    paddingBottom: 40,
  },

  doctorCard: {
    backgroundColor: COLORS.card,
    padding: 18,
    borderRadius: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 12,
  },

  doctorName: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 4,
  },

  specialization: {
    color: COLORS.primary,
    fontWeight: '600',
    marginBottom: 10,
  },

  detail: {
    color: COLORS.muted,
    fontSize: 13,
    marginBottom: 5,
  },

  fee: {
    color: COLORS.green,
    fontWeight: '700',
    marginTop: 8,
  },

  section: {
    marginBottom: 23,
  },

  dateButton: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginRight: 9,
  },

  dateText: {
    color: COLORS.text,
    fontWeight: '600',
    fontSize: 13,
  },

  selectedButton: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  selectedText: {
    color: '#FFFFFF',
  },

  slotsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },

  slotButton: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },

  slotText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '600',
  },

  disabledSlot: {
    backgroundColor: '#EEEEEE',
    borderColor: '#DDDDDD',
  },

  disabledText: {
    color: '#999999',
  },

  reasonInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    minHeight: 100,
    textAlignVertical: 'top',
    color: COLORS.text,
  },

  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
    gap: 10,
  },

  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxSelected: {
    backgroundColor: COLORS.primary,
  },

  checkmark: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  consentText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
  },

  primaryButton: {
    backgroundColor: COLORS.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 5,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  retryButton: {
    alignSelf: 'flex-start',
    paddingVertical: 10,
  },

  retryText: {
    color: COLORS.primary,
    fontWeight: '700',
  },

  errorText: {
    color: '#B42318',
    textAlign: 'center',
    marginBottom: 10,
  },

  mutedText: {
    color: COLORS.muted,
    lineHeight: 21,
  },

  pendingNote: {
    color: COLORS.muted,
    textAlign: 'center',
    fontSize: 12,
    marginTop: 12,
  },

  successCard: {
    backgroundColor: COLORS.card,
    padding: 22,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  successTitle: {
    color: COLORS.green,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },

  successText: {
    color: COLORS.text,
    lineHeight: 22,
    marginBottom: 18,
  },
});

export default BookAppointmentScreen;