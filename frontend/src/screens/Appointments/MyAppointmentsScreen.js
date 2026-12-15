
import React, {
  useCallback,
  useState,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';

import {
  useNavigation,
  useFocusEffect,
} from '@react-navigation/native';

import { apiRequest } from '../../api/client';

const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Completed', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Expired', value: 'expired' },
];

const MyAppointmentsScreen = () => {
  const navigation = useNavigation();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [selectedFilter, setSelectedFilter] = useState('all');

  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  // Load patient's appointments
  const loadAppointments = useCallback(async () => {
    try {
      setError('');

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        setError('Please login again to view your appointments.');
        return;
      }

      const response = await apiRequest(
        '/api/appointments/my',
        'GET',
        undefined,
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message ||
          'Unable to load appointments.'
        );
      }

      const result = response.data;

      const list =
        result.appointments ||
        result.data?.appointments ||
        [];

      setAppointments(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload whenever this screen becomes active
  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadAppointments();
    }, [loadAppointments])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadAppointments();
  };

  // Get appointment count for each filter
  const getFilterCount = (filter) => {
    if (filter === 'all') {
      return appointments.length;
    }

    return appointments.filter(
      (appointment) => appointment.status === filter
    ).length;
  };

  // Filter appointments
  const filteredAppointments =
    selectedFilter === 'all'
      ? appointments
      : appointments.filter(
          (appointment) => appointment.status === selectedFilter
        );

  // Empty message for selected filter
  const getEmptyMessage = () => {
    switch (selectedFilter) {
      case 'pending':
        return 'You have no pending appointments.';

      case 'confirmed':
        return 'You have no confirmed appointments.';

      case 'completed':
        return 'You have no completed appointments yet.';

      case 'cancelled':
        return 'You have no cancelled appointments.';

      case 'rejected':
        return 'You have no rejected appointments.';

      case 'expired':
        return 'You have no expired appointments.';

      default:
        return 'Your booked appointments will appear here.';
    }
  };

  // Open cancellation confirmation
  const confirmCancellation = (appointment) => {
    setSelectedAppointment(appointment);
    setCancelModalVisible(true);
  };

  const closeCancelModal = () => {
    if (cancelling) return;

    setCancelModalVisible(false);
    setSelectedAppointment(null);
  };

  // Cancel appointment
  const cancelAppointment = async () => {
    if (!selectedAppointment?._id) return;

    try {
      setCancelling(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        throw new Error('Please login again.');
      }

      const response = await apiRequest(
        `/api/appointments/${selectedAppointment._id}/cancel`,
        'PATCH',
        {
          cancellationReason: 'Cancelled by patient.',
        },
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message ||
          'Unable to cancel appointment.'
        );
      }

      setAppointments((previous) =>
        previous.map((item) =>
          item._id === selectedAppointment._id
            ? {
                ...item,
                status: 'cancelled',
                cancelledBy: 'patient',
              }
            : item
        )
      );

      setCancelModalVisible(false);
      setSelectedAppointment(null);
    } catch (err) {
      setCancelModalVisible(false);
      setSelectedAppointment(null);
      setError(err.message || 'Unable to cancel appointment.');
    } finally {
      setCancelling(false);
    }
  };

  // Format YYYY-MM-DD without timezone conversion
  const formatDate = (dateString) => {
    if (!dateString) return 'Date unavailable';

    const parts = dateString.split('-');

    if (parts.length !== 3) return dateString;

    const [year, month, day] = parts;

    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day)
    );

    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  // Format 24-hour time into 12-hour time
  const formatTime = (time) => {
    if (!time || !time.includes(':')) return '';

    const [hours, minutes] = time.split(':');
    const hour = Number(hours);

    const suffix = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;

    return `${displayHour}:${minutes} ${suffix}`;
  };

  // Status badge styling
  const getStatusStyle = (status) => {
    switch (status) {
      case 'confirmed':
        return styles.confirmedBadge;

      case 'pending':
        return styles.pendingBadge;

      case 'rejected':
        return styles.rejectedBadge;

      case 'cancelled':
        return styles.cancelledBadge;

      case 'completed':
        return styles.completedBadge;

      case 'expired':
        return styles.expiredBadge;

      default:
        return styles.pendingBadge;
    }
  };

  // Status display text
  const getStatusText = (status) => {
    switch (status) {
      case 'confirmed':
        return 'Confirmed';

      case 'pending':
        return 'Pending';

      case 'rejected':
        return 'Rejected';

      case 'cancelled':
        return 'Cancelled';

      case 'completed':
        return 'Completed';

      case 'expired':
        return 'Expired';

      default:
        return status || 'Unknown';
    }
  };

  const getDoctorName = (doctor) => {
    if (!doctor) return 'Doctor information unavailable';

    return doctor.fullName || 'Doctor name unavailable';
  };

  // Only pending and confirmed appointments can be cancelled
  const canCancel = (appointment) => {
    return (
      ['pending', 'confirmed'].includes(appointment.status)
    );
  };

  // Render appointment card
  const renderAppointment = (appointment) => {
    const doctor = appointment.doctor || {};

    return (
      <View
        key={appointment._id}
        style={styles.appointmentCard}
      >
        <View style={styles.cardHeader}>
          <View style={styles.doctorIcon}>
            <Ionicons
              name="person-outline"
              size={25}
              color="#8B72AD"
            />
          </View>

          <View style={styles.doctorInfo}>
            <Text style={styles.doctorName}>
              {getDoctorName(doctor)}
            </Text>

            <Text style={styles.specialization}>
              {doctor.specialization || 'Specialization unavailable'}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              getStatusStyle(appointment.status),
            ]}
          >
            <Text style={styles.statusText}>
              {getStatusText(appointment.status)}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.detailRow}>
          <Ionicons
            name="calendar-outline"
            size={19}
            color="#8B72AD"
          />

          <Text style={styles.detailText}>
            {formatDate(appointment.appointmentDate)}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Ionicons
            name="time-outline"
            size={19}
            color="#8B72AD"
          />

          <Text style={styles.detailText}>
            {formatTime(appointment.startTime)}
            {appointment.endTime
              ? ` - ${formatTime(appointment.endTime)}`
              : ''}
          </Text>
        </View>

        {doctor.clinicAddress ? (
          <View style={styles.detailRow}>
            <Ionicons
              name="business-outline"
              size={19}
              color="#8B72AD"
            />

            <Text style={styles.detailText}>
              {doctor.clinicAddress}
            </Text>
          </View>
        ) : null}

        {appointment.reason ? (
          <View style={styles.reasonContainer}>
            <Text style={styles.reasonLabel}>
              Reason for Appointment
            </Text>

            <Text style={styles.reasonText}>
              {appointment.reason}
            </Text>
          </View>
        ) : null}

        {appointment.status === 'rejected' ? (
          <View style={styles.statusInfoContainer}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color="#B65F68"
            />

            <Text style={styles.rejectedInfoText}>
              This appointment was rejected by the doctor.
            </Text>
          </View>
        ) : null}

        {appointment.status === 'expired' ? (
          <View style={styles.statusInfoContainer}>
            <Ionicons
              name="time-outline"
              size={18}
              color="#81768E"
            />

            <Text style={styles.expiredInfoText}>
              This appointment has expired.
            </Text>
          </View>
        ) : null}

        {canCancel(appointment) && (
          <TouchableOpacity
            style={styles.cancelAppointmentButton}
            onPress={() => confirmCancellation(appointment)}
            activeOpacity={0.8}
          >
            <Ionicons
              name="close-circle-outline"
              size={19}
              color="#B65F68"
            />

            <Text style={styles.cancelAppointmentText}>
              Cancel Appointment
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons
            name="arrow-back"
            size={23}
            color="#403653"
          />
        </TouchableOpacity>

        <View style={styles.headerText}>
          <Text style={styles.heading}>
            My Appointments
          </Text>

          <Text style={styles.subtitle}>
            View and manage your appointments
          </Text>
        </View>

        <Ionicons
          name="calendar-outline"
          size={25}
          color="#8B72AD"
        />
      </View>

      {/* Loading */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#8B72AD"
          />

          <Text style={styles.infoText}>
            Loading appointments...
          </Text>
        </View>
      ) : error ? (
        /* Error */
        <View style={styles.center}>
          <Ionicons
            name="alert-circle-outline"
            size={45}
            color="#C65B5B"
          />

          <Text style={styles.errorText}>
            {error}
          </Text>

          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              setLoading(true);
              loadAppointments();
            }}
          >
            <Text style={styles.retryText}>
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* Appointment History */
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#8B72AD"
            />
          }
        >
          {/* List Heading */}
          <View style={styles.listHeading}>
            <View>
              <Text style={styles.listTitle}>
                Appointment History
              </Text>

              <Text style={styles.listSubtitle}>
                Filter by appointment status
              </Text>
            </View>

            <Text style={styles.countText}>
              {filteredAppointments.length} appointment
              {filteredAppointments.length !== 1 ? 's' : ''}
            </Text>
          </View>

          {/* Status Filters */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterContainer}
          >
            {FILTERS.map((filter) => {
              const isSelected =
                selectedFilter === filter.value;

              const count = getFilterCount(filter.value);

              return (
                <TouchableOpacity
                  key={filter.value}
                  style={[
                    styles.filterButton,
                    isSelected && styles.activeFilterButton,
                  ]}
                  onPress={() => setSelectedFilter(filter.value)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.filterText,
                      isSelected && styles.activeFilterText,
                    ]}
                  >
                    {filter.label}
                  </Text>

                  <View
                    style={[
                      styles.filterCountBadge,
                      isSelected && styles.activeFilterCountBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterCountText,
                        isSelected && styles.activeFilterCountText,
                      ]}
                    >
                      {count}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Appointment Cards */}
          {filteredAppointments.length > 0 ? (
            filteredAppointments.map(renderAppointment)
          ) : (
            /* Filter-specific Empty State */
            <View style={styles.emptyContainer}>
              <Ionicons
                name="calendar-clear-outline"
                size={55}
                color="#B7A9C8"
              />

              <Text style={styles.emptyTitle}>
                No {selectedFilter === 'all'
                  ? ''
                  : selectedFilter.charAt(0).toUpperCase() +
                    selectedFilter.slice(1) + ' '}
                Appointments
              </Text>

              <Text style={styles.infoText}>
                {getEmptyMessage()}
              </Text>

              {selectedFilter === 'all' && (
                <TouchableOpacity
                  style={styles.bookButton}
                  onPress={() =>
                    navigation.navigate('DoctorDirectory')
                  }
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={19}
                    color="#FFFFFF"
                  />

                  <Text style={styles.bookButtonText}>
                    Book Appointment
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* Cancellation Confirmation Modal */}
      <Modal
        transparent
        visible={cancelModalVisible}
        animationType="fade"
        onRequestClose={closeCancelModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalIcon}>
              <Ionicons
                name="calendar-outline"
                size={30}
                color="#B96A6A"
              />
            </View>

            <Text style={styles.modalTitle}>
              Cancel Appointment?
            </Text>

            <Text style={styles.modalMessage}>
              Are you sure you want to cancel your appointment
              with {getDoctorName(selectedAppointment?.doctor)}?
            </Text>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.keepButton}
                onPress={closeCancelModal}
                disabled={cancelling}
              >
                <Text style={styles.keepButtonText}>
                  Keep Appointment
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmCancelButton}
                onPress={cancelAppointment}
                disabled={cancelling}
              >
                {cancelling ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmCancelText}>
                    Yes, Cancel
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F4EE',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE8F2',
  },

  backButton: {
    marginRight: 14,
    padding: 5,
  },

  headerText: {
    flex: 1,
  },

  heading: {
    fontSize: 22,
    fontWeight: '700',
    color: '#403653',
  },

  subtitle: {
    fontSize: 13,
    color: '#81768E',
    marginTop: 3,
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25,
  },

  infoText: {
    color: '#81768E',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
    lineHeight: 21,
  },

  errorText: {
    color: '#B34E4E',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 21,
  },

  retryButton: {
    backgroundColor: '#8B72AD',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 15,
  },

  retryText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#403653',
    marginTop: 15,
    textAlign: 'center',
  },

  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 25,
    marginTop: 8,
    minHeight: 240,
  },

  bookButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#8B72AD',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 22,
    gap: 8,
  },

  bookButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },

  list: {
    padding: 16,
    paddingBottom: 30,
  },

  listHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  listTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#403653',
  },

  listSubtitle: {
    fontSize: 12,
    color: '#81768E',
    marginTop: 4,
  },

  countText: {
    fontSize: 12,
    color: '#81768E',
  },

  filterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 16,
    gap: 8,
  },

  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6DDEC',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 7,
  },

  activeFilterButton: {
    backgroundColor: '#8B72AD',
    borderColor: '#8B72AD',
  },

  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#655A72',
  },

  activeFilterText: {
    color: '#FFFFFF',
  },

  filterCountBadge: {
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#F0EAF5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },

  activeFilterCountBadge: {
    backgroundColor: '#FFFFFF',
  },

  filterCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#705B8D',
  },

  activeFilterCountText: {
    color: '#705B8D',
  },

  appointmentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#EEE8F2',
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  doctorIcon: {
    width: 45,
    height: 45,
    borderRadius: 23,
    backgroundColor: '#EAE2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 11,
  },

  doctorInfo: {
    flex: 1,
  },

  doctorName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#403653',
  },

  specialization: {
    fontSize: 12,
    color: '#81768E',
    marginTop: 4,
  },

  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 5,
  },

  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },

  pendingBadge: {
    backgroundColor: '#FFF2D9',
  },

  confirmedBadge: {
    backgroundColor: '#E2F3E8',
  },

  rejectedBadge: {
    backgroundColor: '#FBE7E7',
  },

  cancelledBadge: {
    backgroundColor: '#EEEAF1',
  },

  completedBadge: {
    backgroundColor: '#E5EDF8',
  },

  expiredBadge: {
    backgroundColor: '#F0EAF5',
  },

  divider: {
    height: 1,
    backgroundColor: '#EEE8F2',
    marginVertical: 14,
  },

  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 11,
    gap: 10,
  },

  detailText: {
    flex: 1,
    fontSize: 13,
    color: '#6E6578',
    lineHeight: 20,
  },

  reasonContainer: {
    backgroundColor: '#F7F4EE',
    padding: 11,
    borderRadius: 9,
    marginTop: 3,
  },

  reasonLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#403653',
    marginBottom: 5,
  },

  reasonText: {
    fontSize: 13,
    color: '#6E6578',
    lineHeight: 19,
  },

  statusInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8F8',
    padding: 10,
    borderRadius: 9,
    marginTop: 13,
    gap: 8,
  },

  rejectedInfoText: {
    flex: 1,
    fontSize: 12,
    color: '#B65F68',
    lineHeight: 18,
  },

  expiredInfoText: {
    flex: 1,
    fontSize: 12,
    color: '#81768E',
    lineHeight: 18,
  },

  cancelAppointmentButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8CACA',
    backgroundColor: '#FFF8F8',
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 15,
    gap: 7,
  },

  cancelAppointmentText: {
    color: '#B65F68',
    fontWeight: '700',
    fontSize: 13,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(40, 30, 50, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalContainer: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },

  modalIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#F8EEEE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#403653',
    marginBottom: 10,
  },

  modalMessage: {
    fontSize: 14,
    color: '#81768E',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 24,
  },

  modalButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },

  keepButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#F0EAF7',
    alignItems: 'center',
    justifyContent: 'center',
  },

  keepButtonText: {
    color: '#705B8D',
    fontWeight: '700',
    fontSize: 12,
  },

  confirmCancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#B96A6A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  confirmCancelText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
});

export default MyAppointmentsScreen;
