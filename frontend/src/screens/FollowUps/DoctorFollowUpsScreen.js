import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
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

const TOKEN_KEYS = ['token', 'userToken', 'authToken', 'accessToken'];

const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Upcoming', value: 'upcoming' },
  { label: 'Due Today', value: 'today' },
  { label: 'Overdue', value: 'overdue' },
  { label: 'Completed', value: 'completed' },
];

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const token = await AsyncStorage.getItem(key);
    if (token) return token;
  }
  return null;
};

const getTodayPKT = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = {};
  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
};

const getFollowUpCategory = followUp => {
  if (followUp.status === 'completed') return 'completed';
  if (followUp.status === 'cancelled') return 'cancelled';

  const today = getTodayPKT();

  if (followUp.scheduledDate < today) return 'overdue';
  if (followUp.scheduledDate === today) return 'today';

  return 'upcoming';
};

const formatDate = date => {
  if (!date) return 'Date unavailable';

  const parts = date.split('-');
  if (parts.length !== 3) return date;

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const formatTime = time => {
  if (!time) return '';

  const [hourText, minute] = time.split(':');
  const hour = Number(hourText);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minute} ${suffix}`;
};

const DoctorFollowUpsScreen = ({ navigation }) => {
  const [followUps, setFollowUps] = useState([]);
  const [completedAppointments, setCompletedAppointments] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [scheduleVisible, setScheduleVisible] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const [messageVisible, setMessageVisible] = useState(false);
  const [messageTitle, setMessageTitle] = useState('');
  const [messageText, setMessageText] = useState('');
  const [messageType, setMessageType] = useState('success');

  const [confirmConfig, setConfirmConfig] = useState(null);

  const showMessage = (title, message, type = 'success') => {
    setMessageTitle(title);
    setMessageText(message);
    setMessageType(type);
    setMessageVisible(true);
  };

  const loadData = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        showMessage('Session Required', 'Please login again to continue.', 'error');
        return;
      }

      const [followUpResponse, appointmentResponse] = await Promise.all([
        apiRequest('/api/follow-ups/doctor', 'GET', undefined, token),
        apiRequest('/api/appointments/doctor', 'GET', undefined, token),
      ]);

      if (!followUpResponse.ok || !followUpResponse.data?.success) {
        throw new Error(
          followUpResponse.data?.message || 'Unable to load follow-ups.'
        );
      }

      if (!appointmentResponse.ok || !appointmentResponse.data?.success) {
        throw new Error(
          appointmentResponse.data?.message || 'Unable to load appointments.'
        );
      }

      setFollowUps(followUpResponse.data.followUps || []);

      const completed = (appointmentResponse.data.appointments || [])
        .filter(item => item.status === 'completed')
        .sort((a, b) => {
          const first = `${b.appointmentDate || ''} ${b.startTime || ''}`;
          const second = `${a.appointmentDate || ''} ${a.startTime || ''}`;
          return first.localeCompare(second);
        });

      setCompletedAppointments(completed);
    } catch (error) {
      showMessage(
        'Unable to Load',
        error.message || 'Something went wrong.',
        'error'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const filteredFollowUps = useMemo(() => {
    if (selectedFilter === 'all') return followUps;

    return followUps.filter(
      item => getFollowUpCategory(item) === selectedFilter
    );
  }, [followUps, selectedFilter]);

  const counts = useMemo(() => ({
    all: followUps.length,
    upcoming: followUps.filter(
      item => getFollowUpCategory(item) === 'upcoming'
    ).length,
    today: followUps.filter(
      item => getFollowUpCategory(item) === 'today'
    ).length,
    overdue: followUps.filter(
      item => getFollowUpCategory(item) === 'overdue'
    ).length,
    completed: followUps.filter(
      item => item.status === 'completed'
    ).length,
  }), [followUps]);

  const openScheduleModal = () => {
    setSelectedAppointment(null);
    setScheduledDate('');
    setScheduledTime('');
    setReason('');
    setNotes('');
    setScheduleVisible(true);
  };

  const closeScheduleModal = () => {
    if (saving) return;
    setScheduleVisible(false);
    setSelectedAppointment(null);
  };

  const createFollowUp = async () => {
    if (!selectedAppointment) {
      showMessage('Select Patient', 'Please select a completed appointment.', 'error');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate.trim())) {
      showMessage('Invalid Date', 'Enter date in YYYY-MM-DD format.', 'error');
      return;
    }

    const parsedDate = new Date(`${scheduledDate}T00:00:00`);
    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== scheduledDate.trim()
    ) {
      showMessage('Invalid Date', 'Please enter a valid calendar date.', 'error');
      return;
    }

    if (scheduledDate.trim() < getTodayPKT()) {
      showMessage('Past Date', 'Follow-up date cannot be in the past.', 'error');
      return;
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTime.trim())) {
      showMessage('Invalid Time', 'Enter time in 24-hour format, e.g. 14:30.', 'error');
      return;
    }

    if (reason.trim().length < 3) {
      showMessage('Reason Required', 'Please enter a reason of at least 3 characters.', 'error');
      return;
    }

    try {
      setSaving(true);

      const token = await getToken();

      const response = await apiRequest(
        '/api/follow-ups',
        'POST',
        {
          appointmentId: selectedAppointment._id,
          scheduledDate: scheduledDate.trim(),
          scheduledTime: scheduledTime.trim(),
          reason: reason.trim(),
          notes: notes.trim(),
        },
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(response.data?.message || 'Could not schedule follow-up.');
      }

      setScheduleVisible(false);
      setSelectedAppointment(null);

      await loadData(false);

      showMessage(
        'Follow-up Scheduled',
        'The follow-up has been saved successfully. The patient has been notified.'
      );
    } catch (error) {
      showMessage(
        'Scheduling Failed',
        error.message || 'Unable to schedule follow-up.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const requestStatusUpdate = (followUp, status) => {
    setConfirmConfig({
      id: followUp._id,
      status,
      title: status === 'completed' ? 'Complete Follow-up?' : 'Cancel Follow-up?',
      message: status === 'completed'
        ? 'Are you sure this follow-up has been completed?'
        : 'Are you sure you want to cancel this follow-up?',
    });
  };

  const updateFollowUpStatus = async () => {
    if (!confirmConfig?.id) return;

    try {
      setSaving(true);

      const token = await getToken();

      const response = await apiRequest(
        `/api/follow-ups/${confirmConfig.id}/status`,
        'PATCH',
        { status: confirmConfig.status },
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(response.data?.message || 'Unable to update follow-up.');
      }

      const updated = response.data.followUp;

      setFollowUps(previous =>
        previous.map(item => item._id === updated._id ? updated : item)
      );

      const completedStatus = confirmConfig.status;
      setConfirmConfig(null);

      showMessage(
        'Status Updated',
        `Follow-up marked as ${completedStatus}.`
      );
    } catch (error) {
      setConfirmConfig(null);
      showMessage(
        'Update Failed',
        error.message || 'Unable to update follow-up.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderFollowUpCard = item => {
    const category = getFollowUpCategory(item);

    const statusInfo = {
      upcoming: { label: 'Upcoming', color: COLORS.primary },
      today: { label: 'Due Today', color: COLORS.orange },
      overdue: { label: 'Overdue', color: COLORS.red },
      completed: { label: 'Completed', color: COLORS.green },
      cancelled: { label: 'Cancelled', color: COLORS.muted },
    }[category];

    return (
      <View key={item._id} style={styles.followUpCard}>
        <View style={styles.cardTopRow}>
          <View style={styles.patientIcon}>
            <Ionicons name="person-outline" size={21} color={COLORS.primary} />
          </View>

          <View style={styles.patientInfo}>
            <Text style={styles.patientName}>
              {item.patient?.fullName || 'Patient'}
            </Text>
            <Text style={styles.patientEmail}>
              {item.patient?.email || 'No email available'}
            </Text>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: `${statusInfo.color}18` }]}>
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={17} color={COLORS.primary} />
          <Text style={styles.detailText}>{formatDate(item.scheduledDate)}</Text>
          <Ionicons name="time-outline" size={17} color={COLORS.primary} />
          <Text style={styles.detailText}>{formatTime(item.scheduledTime)}</Text>
        </View>

        <Text style={styles.fieldLabel}>Reason</Text>
        <Text style={styles.reasonText}>{item.reason}</Text>

        {!!item.notes && (
          <>
            <Text style={styles.fieldLabel}>Additional Notes</Text>
            <Text style={styles.notesText}>{item.notes}</Text>
          </>
        )}

        {item.appointment && (
          <Text style={styles.appointmentReference}>
            Original appointment: {formatDate(item.appointment.appointmentDate)}
            {' '}at {formatTime(item.appointment.startTime)}
          </Text>
        )}

        {item.status === 'scheduled' && (
          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.completeButton}
              onPress={() => requestStatusUpdate(item, 'completed')}
            >
              <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>Complete</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelFollowUpButton}
              onPress={() => requestStatusUpdate(item, 'cancelled')}
            >
              <Ionicons name="close-circle-outline" size={17} color={COLORS.red} />
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading follow-ups...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>

        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Follow-up Management</Text>
          <Text style={styles.headerSubtitle}>Manage patient follow-up visits</Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={() => {
            setRefreshing(true);
            loadData(false);
          }}
        >
          <Ionicons name="refresh-outline" size={21} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData(false);
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeading}>
            <View>
              <Text style={styles.summaryTitle}>Your Follow-ups</Text>
              <Text style={styles.summarySubtitle}>Patient care and review schedule</Text>
            </View>
            <View style={styles.summaryIcon}>
              <Ionicons name="calendar" size={23} color={COLORS.primary} />
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{counts.upcoming}</Text>
              <Text style={styles.statLabel}>Upcoming</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: COLORS.orange }]}>{counts.today}</Text>
              <Text style={styles.statLabel}>Due Today</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: COLORS.red }]}>{counts.overdue}</Text>
              <Text style={styles.statLabel}>Overdue</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.createButton}
          onPress={openScheduleModal}
        >
          <Ionicons name="add-circle-outline" size={21} color="#FFFFFF" />
          <Text style={styles.createButtonText}>Schedule New Follow-up</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>Follow-up Records</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterContainer}
        >
          {FILTERS.map(filter => {
            const active = selectedFilter === filter.value;
            const count = counts[filter.value] ?? 0;

            return (
              <TouchableOpacity
                key={filter.value}
                onPress={() => setSelectedFilter(filter.value)}
                style={[styles.filterChip, active && styles.activeFilterChip]}
              >
                <Text style={[styles.filterText, active && styles.activeFilterText]}>
                  {filter.label}
                </Text>
                <Text style={[styles.filterCount, active && styles.activeFilterText]}>
                  {count}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {filteredFollowUps.length > 0 ? (
          filteredFollowUps.map(renderFollowUpCard)
        ) : (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="calendar-outline" size={32} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyTitle}>No Follow-ups Found</Text>
            <Text style={styles.emptyText}>
              {selectedFilter === 'all'
                ? 'No follow-ups have been scheduled yet.'
                : 'There are no records in this category.'}
            </Text>
          </View>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>DPDRS Doctor Portal</Text>
        </View>
      </ScrollView>

      {/* Schedule Follow-up Modal */}
      <Modal
        visible={scheduleVisible}
        transparent
        animationType="none"
        onRequestClose={closeScheduleModal}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboardContainer}
          >
            <View style={styles.formModal}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>Schedule Follow-up</Text>
                  <Text style={styles.modalSubtitle}>
                    Select a completed appointment
                  </Text>
                </View>
                <TouchableOpacity onPress={closeScheduleModal} disabled={saving}>
                  <Ionicons name="close-circle-outline" size={27} color={COLORS.muted} />
                </TouchableOpacity>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.inputLabel}>Completed Appointment *</Text>

                {completedAppointments.length === 0 ? (
                  <View style={styles.noAppointmentsBox}>
                    <Ionicons name="information-circle-outline" size={20} color={COLORS.orange} />
                    <Text style={styles.noAppointmentsText}>
                      No completed appointments are available. A follow-up can only be created after an appointment is completed.
                    </Text>
                  </View>
                ) : (
                  completedAppointments.map(appointment => {
                    const active = selectedAppointment?._id === appointment._id;

                    return (
                      <TouchableOpacity
                        key={appointment._id}
                        style={[
                          styles.appointmentOption,
                          active && styles.selectedAppointmentOption,
                        ]}
                        onPress={() => setSelectedAppointment(appointment)}
                      >
                        <View style={styles.optionIcon}>
                          <Ionicons name="person-outline" size={18} color={COLORS.primary} />
                        </View>
                        <View style={styles.optionInfo}>
                          <Text style={styles.optionName}>
                            {appointment.patient?.fullName || 'Patient'}
                          </Text>
                          <Text style={styles.optionDate}>
                            {formatDate(appointment.appointmentDate)} · {formatTime(appointment.startTime)}
                          </Text>
                        </View>
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={21}
                          color={active ? COLORS.primary : COLORS.muted}
                        />
                      </TouchableOpacity>
                    );
                  })
                )}

                {selectedAppointment && (
                  <View style={styles.selectedInfo}>
                    <Ionicons name="checkmark-circle" size={17} color={COLORS.green} />
                    <Text style={styles.selectedInfoText}>
                      Selected: {selectedAppointment.patient?.fullName || 'Patient'}
                    </Text>
                  </View>
                )}

                <Text style={styles.inputLabel}>Follow-up Date * (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={scheduledDate}
                  onChangeText={setScheduledDate}
                  placeholder="2026-12-15"
                  placeholderTextColor="#AAA2B1"
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />

                <Text style={styles.inputLabel}>Follow-up Time * (24-hour)</Text>
                <TextInput
                  style={styles.input}
                  value={scheduledTime}
                  onChangeText={setScheduledTime}
                  placeholder="14:30"
                  placeholderTextColor="#AAA2B1"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                />

                <Text style={styles.inputLabel}>Reason for Follow-up *</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Enter reason for follow-up"
                  placeholderTextColor="#AAA2B1"
                  multiline
                  maxLength={500}
                />

                <Text style={styles.inputLabel}>Additional Notes (Optional)</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Instructions or additional notes"
                  placeholderTextColor="#AAA2B1"
                  multiline
                  maxLength={2000}
                />

                <View style={styles.formActions}>
                  <TouchableOpacity
                    style={styles.formCancelButton}
                    onPress={closeScheduleModal}
                    disabled={saving}
                  >
                    <Text style={styles.formCancelText}>Close</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.formSubmitButton,
                      (saving || completedAppointments.length === 0) && styles.disabledButton,
                    ]}
                    onPress={createFollowUp}
                    disabled={saving || completedAppointments.length === 0}
                  >
                    {saving ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.formSubmitText}>Schedule</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Confirmation Modal */}
      <Modal
        visible={!!confirmConfig}
        transparent
        animationType="none"
        onRequestClose={() => !saving && setConfirmConfig(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmModal}>
            <View style={styles.confirmIcon}>
              <Ionicons
                name={confirmConfig?.status === 'completed' ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                size={31}
                color={confirmConfig?.status === 'completed' ? COLORS.green : COLORS.red}
              />
            </View>

            <Text style={styles.modalTitle}>{confirmConfig?.title}</Text>
            <Text style={styles.confirmMessage}>{confirmConfig?.message}</Text>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.formCancelButton}
                onPress={() => setConfirmConfig(null)}
                disabled={saving}
              >
                <Text style={styles.formCancelText}>Go Back</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.formSubmitButton,
                  confirmConfig?.status === 'cancelled' && { backgroundColor: COLORS.red },
                ]}
                onPress={updateFollowUpStatus}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.formSubmitText}>Confirm</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* In-app Message Modal */}
      <Modal
        visible={messageVisible}
        transparent
        animationType="none"
        onRequestClose={() => setMessageVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setMessageVisible(false)}
        >
          <Pressable style={styles.confirmModal} onPress={() => {}}>
            <View style={styles.confirmIcon}>
              <Ionicons
                name={messageType === 'error' ? 'alert-circle-outline' : 'checkmark-circle-outline'}
                size={32}
                color={messageType === 'error' ? COLORS.red : COLORS.green}
              />
            </View>
            <Text style={styles.modalTitle}>{messageTitle}</Text>
            <Text style={styles.confirmMessage}>{messageText}</Text>
            <TouchableOpacity
              style={styles.messageButton}
              onPress={() => setMessageVisible(false)}
            >
              <Text style={styles.formSubmitText}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: COLORS.muted,
    fontSize: 13,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'web' ? 18 : 48,
    paddingBottom: 16,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 35,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  summaryCard: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 15,
  },
  summaryHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  summarySubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  summaryIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    color: COLORS.primary,
    fontSize: 24,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    height: 34,
    backgroundColor: COLORS.border,
  },
  createButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 15,
    minHeight: 52,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
    marginBottom: 25,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 13,
  },
  filterContainer: {
    gap: 8,
    paddingBottom: 16,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
  },
  activeFilterChip: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  filterCount: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
  },
  activeFilterText: {
    color: '#FFFFFF',
  },
  followUpCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 13,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  patientIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  patientInfo: {
    flex: 1,
    marginLeft: 11,
  },
  patientName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  patientEmail: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 3,
  },
  statusBadge: {
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 9,
    fontWeight: '800',
  },
  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 13,
  },
  detailText: {
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '700',
    marginRight: 9,
  },
  fieldLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 4,
  },
  reasonText: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 19,
  },
  notesText: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
  },
  appointmentReference: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 13,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 16,
  },
  completeButton: {
    flex: 1,
    backgroundColor: COLORS.green,
    borderRadius: 11,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  cancelFollowUpButton: {
    flex: 1,
    backgroundColor: '#FBEFEE',
    borderRadius: 11,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cancelButtonText: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 13,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 7,
  },
  footer: {
    alignItems: 'center',
    paddingTop: 25,
  },
  footerText: {
    color: COLORS.muted,
    fontSize: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(35, 27, 43, 0.50)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  keyboardContainer: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
  },
  formModal: {
    width: '100%',
    maxHeight: '100%',
    backgroundColor: COLORS.card,
    borderRadius: 21,
    padding: 19,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 17,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  inputLabel: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 7,
    marginTop: 13,
  },
  input: {
    minHeight: 45,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    color: COLORS.text,
    fontSize: 12,
    backgroundColor: '#FFFEFD',
  },
  multilineInput: {
    minHeight: 78,
    paddingTop: 11,
    textAlignVertical: 'top',
  },
  appointmentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 11,
    marginBottom: 8,
  },
  selectedAppointmentOption: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.light,
  },
  optionIcon: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionInfo: {
    flex: 1,
    marginLeft: 9,
  },
  optionName: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.text,
  },
  optionDate: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 4,
  },
  noAppointmentsBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 11,
    backgroundColor: '#FBF5E9',
  },
  noAppointmentsText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 10,
    lineHeight: 17,
  },
  selectedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
  },
  selectedInfoText: {
    color: COLORS.green,
    fontSize: 10,
    fontWeight: '700',
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    marginBottom: 5,
  },
  formCancelButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formCancelText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '800',
  },
  formSubmitButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formSubmitText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.5,
  },
  confirmModal: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: COLORS.card,
    borderRadius: 21,
    padding: 23,
    alignItems: 'center',
  },
  confirmIcon: {
    width: 60,
    height: 60,
    borderRadius: 19,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  confirmMessage: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 10,
  },
  messageButton: {
    backgroundColor: COLORS.primary,
    minHeight: 43,
    borderRadius: 11,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 19,
  },
});

export default DoctorFollowUpsScreen;
