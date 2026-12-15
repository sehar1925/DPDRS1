
import React, { useCallback, useState } from 'react';

import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Pressable,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { apiRequest } from '../../api/client';

const COLORS = {
  background: '#F7F4EE',
  card: '#FFFFFF',
  primary: '#8B72AD',
  light: '#EFE9F6',
  text: '#302B38',
  muted: '#81798A',
  border: '#E8E1ED',
  green: '#39866B',
  red: '#B65F59',
  orange: '#B58B42',
};

const TOKEN_KEYS = [
  'token',
  'userToken',
  'authToken',
  'accessToken',
];

const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Completed', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Expired', value: 'expired' },
];

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const token = await AsyncStorage.getItem(key);
    if (token) return token;
  }

  return null;
};

const getPakistanDateTime = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const values = {};

  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
};

const canMarkCompleted = appointment => {
  if (
    appointment.status !== 'confirmed' ||
    !appointment.appointmentDate ||
    !appointment.endTime
  ) {
    return false;
  }

  const now = getPakistanDateTime();

  if (appointment.appointmentDate < now.date) {
    return true;
  }

  if (appointment.appointmentDate > now.date) {
    return false;
  }

  return appointment.endTime <= now.time;
};

const formatStatus = status => {
  if (!status) return 'Unknown';

  return status.charAt(0).toUpperCase() + status.slice(1);
};

const formatDate = dateString => {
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

const formatTime = time => {
  if (!time || !time.includes(':')) return '--:--';

  const [hours, minutes] = time.split(':');
  const hour = Number(hours);

  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minutes} ${suffix}`;
};

const getStatusBackground = status => {
  switch (status) {
    case 'confirmed':
    case 'completed':
      return '#E7F2EC';

    case 'cancelled':
    case 'rejected':
      return '#F8ECEB';

    case 'expired':
      return '#ECEBF0';

    default:
      return '#F6F0E3';
  }
};

const DoctorAppointmentsScreen = ({ navigation }) => {
  const [appointments, setAppointments] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadAppointments = useCallback(async () => {
    try {
      setError('');

      const token = await getToken();

      if (!token) {
        setError('Please login again to view appointments.');
        return;
      }

      const response = await apiRequest(
        '/api/appointments/doctor',
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message ||
          'Unable to load appointments.'
        );
      }

      const list = response.data.appointments;

      setAppointments(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(
        err.message || 'Unable to load appointments.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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

  const filteredAppointments =
    selectedFilter === 'all'
      ? appointments
      : appointments.filter(
          item => item.status === selectedFilter
        );

  const getFilterCount = filter => {
    if (filter === 'all') return appointments.length;

    return appointments.filter(
      item => item.status === filter
    ).length;
  };

  const openConfirmation = (appointment, status) => {
    const isAccepting = status === 'confirmed';
    const isCompleting = status === 'completed';

    setModalConfig({
      appointmentId: appointment._id,
      status,
      title: isAccepting
        ? 'Accept Appointment'
        : isCompleting
        ? 'Mark Appointment Completed'
        : 'Reject Appointment',
      message: isAccepting
        ? 'Are you sure you want to accept this patient appointment?'
        : isCompleting
        ? 'Confirm that this consultation has been completed.'
        : 'Are you sure you want to reject this appointment?',
      confirmText: isAccepting
        ? 'Accept'
        : isCompleting
        ? 'Mark Completed'
        : 'Reject',
    });

    setModalVisible(true);
  };

  const closeConfirmation = () => {
    if (actionLoading) return;

    setModalVisible(false);
    setModalConfig(null);
  };

  const confirmAction = async () => {
    if (!modalConfig?.appointmentId) return;

    try {
      setActionLoading(true);
      setError('');

      const token = await getToken();

      if (!token) {
        throw new Error('Please login again.');
      }

      const response = await apiRequest(
        `/api/appointments/${modalConfig.appointmentId}/status`,
        'PATCH',
        { status: modalConfig.status },
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message ||
          'Unable to update appointment.'
        );
      }

      setAppointments(previous =>
        previous.map(item =>
          item._id === modalConfig.appointmentId
            ? {
                ...item,
                status: modalConfig.status,
              }
            : item
        )
      );

      setModalVisible(false);
      setModalConfig(null);

      await loadAppointments();
    } catch (err) {
      setError(
        err.message || 'Unable to update appointment.'
      );

      setModalVisible(false);
      setModalConfig(null);
    } finally {
      setActionLoading(false);
    }
  };

  const getEmptyMessage = () => {
    switch (selectedFilter) {
      case 'pending':
        return 'There are no pending appointment requests.';

      case 'confirmed':
        return 'There are no confirmed appointments.';

      case 'completed':
        return 'No completed appointments yet.';

      case 'cancelled':
        return 'There are no cancelled appointments.';

      case 'rejected':
        return 'There are no rejected appointments.';

      case 'expired':
        return 'There are no expired appointments.';

      default:
        return 'Patient bookings will appear here.';
    }
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator
          size="large"
          color={COLORS.primary}
        />

        <Text style={styles.loadingText}>
          Loading appointments...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Go back"
        >
          <Ionicons
            name="arrow-back"
            size={22}
            color={COLORS.text}
          />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerSmall}>
            DPDRS DOCTOR PORTAL
          </Text>

          <Text style={styles.headerTitle}>
            Appointments
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
          accessibilityLabel="Refresh appointments"
        >
          <Ionicons
            name="refresh-outline"
            size={21}
            color={COLORS.primary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.summaryCard}>
          <View style={styles.summaryIcon}>
            <Ionicons
              name="calendar-outline"
              size={25}
              color={COLORS.primary}
            />
          </View>

          <View style={styles.summaryInfo}>
            <Text style={styles.summaryNumber}>
              {appointments.length}
            </Text>

            <Text style={styles.summaryLabel}>
              Total Appointment Records
            </Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons
              name="alert-circle-outline"
              size={19}
              color={COLORS.red}
            />

            <Text style={styles.errorText}>
              {error}
            </Text>

            <TouchableOpacity onPress={() => setError('')}>
              <Ionicons
                name="close"
                size={19}
                color={COLORS.red}
              />
            </TouchableOpacity>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>
          Appointment Status
        </Text>

        <Text style={styles.sectionSubtitle}>
          Select a status to view its appointments
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
        >
          {FILTERS.map(filter => {
            const active = selectedFilter === filter.value;

            return (
              <TouchableOpacity
                key={filter.value}
                style={[
                  styles.filterButton,
                  active && styles.filterButtonActive,
                ]}
                onPress={() => setSelectedFilter(filter.value)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && styles.filterTextActive,
                  ]}
                >
                  {filter.label}
                </Text>

                <View
                  style={[
                    styles.filterCount,
                    active && styles.filterCountActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterCountText,
                      active && styles.filterCountTextActive,
                    ]}
                  >
                    {getFilterCount(filter.value)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.listHeading}>
          <Text style={styles.listTitle}>
            {selectedFilter === 'all'
              ? 'All Appointments'
              : `${formatStatus(selectedFilter)} Appointments`}
          </Text>

          <Text style={styles.listCount}>
            {filteredAppointments.length} records
          </Text>
        </View>

        {filteredAppointments.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="calendar-clear-outline"
                size={32}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.emptyTitle}>
              No Appointments Found
            </Text>

            <Text style={styles.emptyText}>
              {getEmptyMessage()}
            </Text>
          </View>
        ) : (
          filteredAppointments
            .slice()
            .sort((a, b) => {
              const first =
                `${a.appointmentDate || ''} ${a.startTime || ''}`;

              const second =
                `${b.appointmentDate || ''} ${b.startTime || ''}`;

              if (
                selectedFilter === 'completed' ||
                selectedFilter === 'cancelled' ||
                selectedFilter === 'rejected' ||
                selectedFilter === 'expired'
              ) {
                return second.localeCompare(first);
              }

              return first.localeCompare(second);
            })
            .map(appointment => {
              const patient = appointment.patient || {};
              const isPending = appointment.status === 'pending';
              const isConfirmed = appointment.status === 'confirmed';
              const completionAllowed =
                isConfirmed && canMarkCompleted(appointment);

              return (
                <View
                  key={appointment._id}
                  style={styles.appointmentCard}
                >
                  <View style={styles.appointmentTop}>
                    <View style={styles.patientIcon}>
                      <Ionicons
                        name="person-outline"
                        size={23}
                        color={COLORS.primary}
                      />
                    </View>

                    <View style={styles.patientInfo}>
                      <Text style={styles.patientName}>
                        {patient.fullName || 'Patient'}
                      </Text>

                      <Text style={styles.patientEmail}>
                        {patient.email || 'Email not available'}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            getStatusBackground(appointment.status),
                        },
                      ]}
                    >
                      <Text style={styles.statusText}>
                        {formatStatus(appointment.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.detailRow}>
                    <Ionicons
                      name="calendar-outline"
                      size={17}
                      color={COLORS.primary}
                    />

                    <Text style={styles.detailText}>
                      {formatDate(appointment.appointmentDate)}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Ionicons
                      name="time-outline"
                      size={17}
                      color={COLORS.primary}
                    />

                    <Text style={styles.detailText}>
                      {formatTime(appointment.startTime)} -{' '}
                      {formatTime(appointment.endTime)}
                    </Text>
                  </View>

                  {patient.age != null ? (
                    <Text style={styles.extraText}>
                      Patient age: {patient.age}
                    </Text>
                  ) : null}

                  {appointment.reason ? (
                    <Text style={styles.reasonText}>
                      Reason: {appointment.reason}
                    </Text>
                  ) : null}

                  {isPending ? (
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={styles.rejectButton}
                        disabled={actionLoading}
                        onPress={() =>
                          openConfirmation(appointment, 'rejected')
                        }
                      >
                        <Text style={styles.rejectButtonText}>
                          Reject
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.acceptButton}
                        disabled={actionLoading}
                        onPress={() =>
                          openConfirmation(appointment, 'confirmed')
                        }
                      >
                        <Text style={styles.acceptButtonText}>
                          Accept
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  {isConfirmed ? (
                    <View style={styles.completionArea}>
                      {completionAllowed ? (
                        <TouchableOpacity
                          style={styles.completeButton}
                          disabled={actionLoading}
                          onPress={() =>
                            openConfirmation(appointment, 'completed')
                          }
                        >
                          <Ionicons
                            name="checkmark-done-outline"
                            size={18}
                            color="#FFFFFF"
                          />

                          <Text style={styles.completeButtonText}>
                            Mark Completed
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.waitingNotice}>
                          <Ionicons
                            name="time-outline"
                            size={17}
                            color={COLORS.orange}
                          />

                          <Text style={styles.waitingText}>
                            Available at scheduled end time: {formatTime(appointment.endTime)} PKT
                          </Text>
                        </View>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })
        )}

        <Text style={styles.footerText}>
          DPDRS Doctor Portal | Your Health, Our Priority
        </Text>
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmation}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeConfirmation}
        >
          <Pressable
            style={styles.modalCard}
            onPress={() => {}}
          >
            <View style={styles.modalIcon}>
              <Ionicons
                name={
                  modalConfig?.status === 'confirmed'
                    ? 'checkmark-circle-outline'
                    : modalConfig?.status === 'completed'
                    ? 'checkmark-done-outline'
                    : 'alert-circle-outline'
                }
                size={30}
                color={
                  modalConfig?.status === 'rejected'
                    ? COLORS.red
                    : COLORS.primary
                }
              />
            </View>

            <Text style={styles.modalTitle}>
              {modalConfig?.title}
            </Text>

            <Text style={styles.modalMessage}>
              {modalConfig?.message}
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeConfirmation}
                disabled={actionLoading}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmButton,
                  modalConfig?.status === 'rejected' && {
                    backgroundColor: COLORS.red,
                  },
                  modalConfig?.status === 'completed' && {
                    backgroundColor: COLORS.green,
                  },
                ]}
                onPress={confirmAction}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator
                    size="small"
                    color="#FFFFFF"
                  />
                ) : (
                  <Text style={styles.confirmButtonText}>
                    {modalConfig?.confirmText}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },

  loadingText: {
    marginTop: 12,
    color: COLORS.muted,
  },

  header: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 17,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  backButton: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerTitleContainer: {
    flex: 1,
    marginLeft: 13,
  },

  headerSmall: {
    fontSize: 9,
    letterSpacing: 1.3,
    color: COLORS.primary,
    fontWeight: '800',
  },

  headerTitle: {
    fontSize: 21,
    color: COLORS.text,
    fontWeight: '800',
    marginTop: 3,
  },

  refreshButton: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  content: {
    padding: 16,
    paddingBottom: 35,
  },

  summaryCard: {
    backgroundColor: '#EDE5F4',
    borderRadius: 18,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },

  summaryIcon: {
    width: 49,
    height: 49,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  summaryInfo: {
    marginLeft: 13,
  },

  summaryNumber: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '900',
  },

  summaryLabel: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8ECEB',
    padding: 12,
    borderRadius: 12,
    marginBottom: 15,
    gap: 9,
  },

  errorText: {
    flex: 1,
    color: COLORS.red,
    fontSize: 12,
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  filterScroll: {
    marginTop: 14,
    marginBottom: 19,
    flexGrow: 0,
  },

  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  filterButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  filterText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
  },

  filterTextActive: {
    color: '#FFFFFF',
  },

  filterCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 7,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  filterCountActive: {
    backgroundColor: 'rgba(255,255,255,0.23)',
  },

  filterCountText: {
    color: COLORS.primary,
    fontSize: 9,
    fontWeight: '800',
  },

  filterCountTextActive: {
    color: '#FFFFFF',
  },

  listHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  listTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },

  listCount: {
    color: COLORS.muted,
    fontSize: 10,
  },

  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },

  emptyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },

  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 7,
  },

  appointmentCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  appointmentTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  patientIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  patientInfo: {
    flex: 1,
    marginLeft: 10,
  },

  patientName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },

  patientEmail: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },

  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
  },

  statusText: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '800',
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 13,
  },

  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
    gap: 9,
  },

  detailText: {
    color: COLORS.text,
    fontSize: 12,
  },

  extraText: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 2,
  },

  reasonText: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 7,
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },

  rejectButton: {
    flex: 1,
    backgroundColor: '#F8ECEB',
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
  },

  rejectButtonText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '800',
  },

  acceptButton: {
    flex: 1,
    backgroundColor: COLORS.green,
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
  },

  acceptButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },

  completionArea: {
    marginTop: 14,
  },

  completeButton: {
    backgroundColor: COLORS.green,
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },

  completeButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },

  waitingNotice: {
    backgroundColor: '#F6F0E3',
    borderRadius: 11,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  waitingText: {
    flex: 1,
    color: COLORS.orange,
    fontSize: 11,
    fontWeight: '700',
  },

  footerText: {
    color: COLORS.muted,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 15,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(35, 27, 43, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },

  modalCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
  },

  modalIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  modalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },

  modalMessage: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 9,
    marginBottom: 22,
  },

  modalActions: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: COLORS.background,
    borderRadius: 11,
    alignItems: 'center',
  },

  cancelButtonText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },

  confirmButton: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});

export default DoctorAppointmentsScreen;
