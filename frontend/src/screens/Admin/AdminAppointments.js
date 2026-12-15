
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import DPDRSMessage from '../../components/DPDRSMessage';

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

const STATUS_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Completed', value: 'completed' },
];

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const value = await AsyncStorage.getItem(key);
    if (value) return value;
  }
  return null;
};

const formatDate = (date) => {
  if (!date) return 'Date unavailable';

  const parts = date.split('-');

  if (parts.length !== 3) return date;

  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

const formatTime = (time) => {
  if (!time) return '--';

  const [hours, minutes] = time.split(':');
  const hour = Number(hours);

  if (Number.isNaN(hour)) return time;

  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minutes} ${suffix}`;
};

const AdminAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    totalAppointments: 0,
    currentPage: 1,
    totalPages: 0,
    pageSize: 10,
  });

  const [messageDialog, setMessageDialog] = useState(null);

  const showMessage = (
    message,
    title = 'DPDRS Admin',
    type = 'error'
  ) => {
    setMessageDialog({
      visible: true,
      message,
      title,
      type,
    });
  };

  const loadAppointments = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        throw new Error('Admin session expired. Please login again.');
      }

      const params = new URLSearchParams({
        status,
        search: search.trim(),
        page: String(page),
        limit: '10',
      });

      const response = await apiRequest(
        `/api/admin/appointments?${params.toString()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load appointments.'
        );
      }

      setAppointments(
        Array.isArray(response.data.appointments)
          ? response.data.appointments
          : []
      );

      setPagination(
        response.data.pagination || {
          totalAppointments: 0,
          currentPage: 1,
          totalPages: 0,
          pageSize: 10,
        }
      );
    } catch (error) {
      showMessage(
        error.message || 'Unable to retrieve appointments.',
        'Loading Failed'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    loadAppointments(true);
  }, [loadAppointments]);

  const refreshAppointments = async () => {
    setRefreshing(true);
    await loadAppointments(false);
  };

  const changeStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  const changeSearch = (value) => {
    setSearch(value);
    setPage(1);
  };

  const getStatusStyle = (value) => {
    switch (value) {
      case 'confirmed':
        return styles.confirmedBadge;
      case 'completed':
        return styles.completedBadge;
      case 'rejected':
        return styles.rejectedBadge;
      case 'cancelled':
        return styles.cancelledBadge;
      default:
        return styles.pendingBadge;
    }
  };

  const renderAppointmentCard = (appointment) => {
    const patient = appointment.patient || {};
    const doctor = appointment.doctor || {};

    return (
      <View key={appointment._id} style={styles.appointmentCard}>
        <View style={styles.cardTop}>
          <View style={styles.avatar}>
            <Ionicons
              name="calendar-outline"
              size={24}
              color={COLORS.primary}
            />
          </View>

          <View style={styles.identity}>
            <Text style={styles.patientName}>
              {patient.fullName || 'Patient unavailable'}
            </Text>

            <Text style={styles.patientEmail}>
              {patient.email || 'Email unavailable'}
            </Text>
          </View>

          <View style={[styles.statusBadge, getStatusStyle(appointment.status)]}>
            <Text style={styles.statusText}>
              {appointment.status || 'Unknown'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoItem}>
          <Ionicons
            name="medkit-outline"
            size={18}
            color={COLORS.primary}
          />
          <View style={styles.infoContent}>
            <Text style={styles.infoLabel}>Doctor</Text>
            <Text style={styles.infoValue}>
              {doctor.fullName || 'Doctor unavailable'}
            </Text>
            <Text style={styles.infoSecondary}>
              {doctor.specialization || 'Specialization unavailable'}
            </Text>
          </View>
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Ionicons
              name="calendar-outline"
              size={17}
              color={COLORS.muted}
            />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>Appointment Date</Text>
              <Text style={styles.infoValue}>
                {formatDate(appointment.appointmentDate)}
              </Text>
            </View>
          </View>

          <View style={styles.infoItem}>
            <Ionicons
              name="time-outline"
              size={17}
              color={COLORS.muted}
            />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>Appointment Time</Text>
              <Text style={styles.infoValue}>
                {formatTime(appointment.startTime)}
                {' - '}
                {formatTime(appointment.endTime)}
              </Text>
            </View>
          </View>


          <View style={styles.infoItem}>
            <Ionicons
              name="cash-outline"
              size={17}
              color={COLORS.muted}
            />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>Consultation Fee</Text>
              <Text style={styles.infoValue}>
                Rs. {doctor.consultationFee ?? 'N/A'}
              </Text>
            </View>
          </View>
        </View>

        {appointment.reason ? (
          <View style={styles.reasonBox}>
            <Text style={styles.infoLabel}>Appointment Reason</Text>
            <Text style={styles.reasonText}>
              {appointment.reason}
            </Text>
          </View>
        ) : null}

        <View style={styles.readOnlyLabel}>
          <Ionicons
            name="eye-outline"
            size={15}
            color={COLORS.muted}
          />
          <Text style={styles.readOnlyText}>
            Admin View Only
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View style={styles.headingText}>
          <Text style={styles.heading}>
            Appointments Management
          </Text>

          <Text style={styles.subtitle}>
            Monitor patient appointments and consultation records.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={refreshAppointments}
          disabled={refreshing}
        >
          <Ionicons
            name="refresh-outline"
            size={20}
            color={COLORS.primary}
          />
        </TouchableOpacity>
      </View>

      <TextInput
        style={styles.searchInput}
        placeholder="Search patient or doctor name, email..."
        placeholderTextColor={COLORS.muted}
        value={search}
        onChangeText={changeSearch}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContent}
      >
        {STATUS_OPTIONS.map((option) => {
          const active = status === option.value;

          return (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.filterButton,
                active && styles.activeFilterButton,
              ]}
              onPress={() => changeStatus(option.value)}
            >
              <Text
                style={[
                  styles.filterText,
                  active && styles.activeFilterText,
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={COLORS.primary}
          />
          <Text style={styles.loadingText}>
            Loading appointments...
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshAppointments}
              tintColor={COLORS.primary}
            />
          }
          contentContainerStyle={styles.listContent}
        >
          <View style={styles.resultHeader}>
            <Text style={styles.resultTitle}>
              {STATUS_OPTIONS.find(
                (option) => option.value === status
              )?.label} Appointments
            </Text>

            <Text style={styles.resultCount}>
              {pagination.totalAppointments} records
            </Text>
          </View>

          {appointments.length > 0 ? (
            appointments.map(renderAppointmentCard)
          ) : (
            <View style={styles.emptyState}>
              <Ionicons
                name="calendar-outline"
                size={45}
                color={COLORS.primary}
              />

              <Text style={styles.emptyTitle}>
                No Appointments Found
              </Text>

              <Text style={styles.emptyText}>
                No appointments match the selected filter or search.
              </Text>
            </View>
          )}

          {pagination.totalPages > 1 && (
            <View style={styles.pagination}>
              <TouchableOpacity
                style={[
                  styles.pageButton,
                  page <= 1 && styles.disabledButton,
                ]}
                disabled={page <= 1}
                onPress={() => setPage((current) => current - 1)}
              >
                <Ionicons
                  name="chevron-back"
                  size={17}
                  color={page <= 1 ? COLORS.muted : COLORS.primary}
                />
                <Text style={styles.pageButtonText}>Previous</Text>
              </TouchableOpacity>

              <Text style={styles.pageText}>
                Page {pagination.currentPage} of {pagination.totalPages}
              </Text>

              <TouchableOpacity
                style={[
                  styles.pageButton,
                  page >= pagination.totalPages && styles.disabledButton,
                ]}
                disabled={page >= pagination.totalPages}
                onPress={() => setPage((current) => current + 1)}
              >
                <Text style={styles.pageButtonText}>Next</Text>
                <Ionicons
                  name="chevron-forward"
                  size={17}
                  color={
                    page >= pagination.totalPages
                      ? COLORS.muted
                      : COLORS.primary
                  }
                />
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      <DPDRSMessage
        visible={!!messageDialog?.visible}
        type={messageDialog?.type || 'error'}
        title={messageDialog?.title}
        message={messageDialog?.message}
        confirmText="OK"
        onConfirm={() => setMessageDialog(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: COLORS.background,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  headingText: { flex: 1 },
  heading: {
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 5,
    lineHeight: 19,
  },
  refreshButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    paddingHorizontal: 15,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 13,
    marginBottom: 14,
  },
  filterScroll: {
    height: 48,
    minHeight: 48,
    flexGrow: 0,
    marginBottom: 16,
  },
  filterContent: {
    gap: 8,
    paddingRight: 8,
    alignItems: 'center',
  },
  filterButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderRadius: 20,
  },
  activeFilterButton: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  activeFilterText: {
    color: '#FFFFFF',
  },
  listContent: {
    paddingBottom: 30,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.text,
  },
  resultCount: {
    fontSize: 12,
    color: COLORS.muted,
  },
  appointmentCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 17,
    padding: 16,
    marginBottom: 13,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  identity: {
    flex: 1,
  },
  patientName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '900',
  },
  patientEmail: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  pendingBadge: {
    backgroundColor: '#F6F0E3',
  },
  confirmedBadge: {
    backgroundColor: '#E7F2EC',
  },
  completedBadge: {
    backgroundColor: '#E7F2EC',
  },
  rejectedBadge: {
    backgroundColor: '#F8EAE8',
  },
  cancelledBadge: {
    backgroundColor: '#EFE9F6',
  },
  statusText: {
    fontSize: 10,
    color: COLORS.text,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 15,
  },
  infoGrid: {
    gap: 15,
    marginTop: 16,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 10,
    color: COLORS.muted,
    fontWeight: '700',
  },
  infoValue: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '800',
    marginTop: 3,
  },
  infoSecondary: {
    fontSize: 11,
    color: COLORS.primary,
    marginTop: 3,
  },
  reasonBox: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 11,
    marginTop: 16,
    gap: 5,
  },
  reasonText: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 19,
  },
  readOnlyLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 15,
    paddingTop: 12,
  },
  readOnlyText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 13,
  },
  emptyState: {
    backgroundColor: COLORS.card,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    padding: 35,
    marginTop: 8,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '900',
    marginTop: 14,
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 7,
    lineHeight: 19,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingVertical: 12,
  },
  pageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.light,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  disabledButton: {
    opacity: 0.45,
  },
  pageButtonText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  pageText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '800',
  },
});

export default AdminAppointments;
