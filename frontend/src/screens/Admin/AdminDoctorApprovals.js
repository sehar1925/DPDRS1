
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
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
  { label: 'Pending', value: 'pending' },
  { label: 'Verified', value: 'verified' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Suspended', value: 'suspended' },
];

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const value = await AsyncStorage.getItem(key);
    if (value) return value;
  }
  return null;
};

const AdminDoctorApprovals = ({ onBack }) => {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updating, setUpdating] = useState(false);

  const [verificationStatus, setVerificationStatus] =
    useState('pending');

  const [search, setSearch] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState(null);

  const [actionDialog, setActionDialog] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [messageDialog, setMessageDialog] = useState(null);

  const showMessage = (
    message,
    title = 'DPDRS Admin',
    type = 'success'
  ) => {
    setMessageDialog({
      visible: true,
      message,
      title,
      type,
    });
  };

  const loadDoctors = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        throw new Error('Admin session expired. Please login again.');
      }

      const params = new URLSearchParams({
        verificationStatus,
        search: search.trim(),
        page: '1',
        limit: '100',
      });

      const response = await apiRequest(
        `/api/admin/doctors?${params.toString()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load doctors.'
        );
      }

      setDoctors(
        Array.isArray(response.data.doctors)
          ? response.data.doctors
          : []
      );
    } catch (error) {
      showMessage(
        error.message || 'Unable to retrieve doctors.',
        'Loading Failed',
        'error'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [verificationStatus, search]);

  useEffect(() => {
    loadDoctors(true);
  }, [loadDoctors]);

  const refreshDoctors = async () => {
    setRefreshing(true);
    await loadDoctors(false);
  };

  const requestVerification = (doctor, status) => {
    setSelectedDoctor(doctor);
    setRejectionReason('');
    setActionDialog(status);
  };

  const confirmVerification = async () => {
    if (!selectedDoctor || !actionDialog) return;

    if (
      actionDialog === 'rejected' &&
      !rejectionReason.trim()
    ) {
      showMessage(
        'Please enter a reason for rejecting this doctor.',
        'Reason Required',
        'warning'
      );
      return;
    }

    try {
      setUpdating(true);

      const token = await getToken();

      const body = {
        verificationStatus: actionDialog,
      };

      if (actionDialog === 'rejected') {
        body.rejectionReason = rejectionReason.trim();
      }

      const response = await apiRequest(
        `/api/admin/doctors/${selectedDoctor._id}/verification`,
        'PATCH',
        body,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message ||
          'Unable to update doctor verification.'
        );
      }

      const successMessage = response.data.message;

      setActionDialog(null);
      setSelectedDoctor(null);
      setRejectionReason('');

      await loadDoctors(false);

      showMessage(successMessage);
    } catch (error) {
      showMessage(
        error.message || 'Doctor verification failed.',
        'Update Failed',
        'error'
      );
    } finally {
      setUpdating(false);
    }
  };

  const renderDoctorCard = doctor => (
    <View key={doctor._id} style={styles.doctorCard}>
      <View style={styles.cardTop}>
        <View style={styles.avatar}>
          <Ionicons
            name="person"
            size={25}
            color={COLORS.primary}
          />
        </View>

        <View style={styles.doctorIdentity}>
          <Text style={styles.doctorName}>
            {doctor.fullName || 'Doctor Name'}
          </Text>

          <Text style={styles.doctorEmail}>
            {doctor.email || 'Email unavailable'}
          </Text>

          <Text style={styles.specialization}>
            {doctor.specialization || 'General Physician'}
          </Text>
        </View>

        <View
          style={[
            styles.statusBadge,
            doctor.verificationStatus === 'verified' &&
              styles.verifiedBadge,
            doctor.verificationStatus === 'rejected' &&
              styles.rejectedBadge,
            doctor.verificationStatus === 'suspended' &&
              styles.suspendedBadge,
          ]}
        >
          <Text style={styles.statusText}>
            {doctor.verificationStatus}
          </Text>
        </View>
      </View>

      <View style={styles.infoGrid}>
        <View style={styles.infoItem}>
          <Ionicons
            name="card-outline"
            size={17}
            color={COLORS.muted}
          />
          <Text style={styles.infoText}>
            {doctor.licenseNumber || 'License unavailable'}
          </Text>
        </View>

        <View style={styles.infoItem}>
          <Ionicons
            name="school-outline"
            size={17}
            color={COLORS.muted}
          />
          <Text style={styles.infoText}>
            {Array.isArray(doctor.degrees) &&
            doctor.degrees.length
              ? doctor.degrees.join(', ')
              : 'Qualifications unavailable'}
          </Text>
        </View>

        <View style={styles.infoItem}>
          <Ionicons
            name="location-outline"
            size={17}
            color={COLORS.muted}
          />
          <Text style={styles.infoText}>
            {[doctor.clinicAddress, doctor.clinicCity]
              .filter(Boolean)
              .join(', ') || 'Clinic location unavailable'}
          </Text>
        </View>

        <View style={styles.infoItem}>
          <Ionicons
            name="briefcase-outline"
            size={17}
            color={COLORS.muted}
          />
          <Text style={styles.infoText}>
            {doctor.yearsOfExperience || 0} years experience
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.detailsButton}
        onPress={() =>
          setSelectedDoctor(
            selectedDoctor?._id === doctor._id ? null : doctor
          )
        }
      >
        <Text style={styles.detailsButtonText}>
          {selectedDoctor?._id === doctor._id
            ? 'Hide Details'
            : 'View License & Details'}
        </Text>

        <Ionicons
          name={
            selectedDoctor?._id === doctor._id
              ? 'chevron-up'
              : 'chevron-down'
          }
          size={18}
          color={COLORS.primary}
        />
      </TouchableOpacity>

      {selectedDoctor?._id === doctor._id && (
        <View style={styles.extraDetails}>
          <Text style={styles.detailHeading}>
            Professional Information
          </Text>

          <Text style={styles.detailText}>
            License Number: {doctor.licenseNumber || 'Not provided'}
          </Text>

          <Text style={styles.detailText}>
            Consultation Fee: Rs. {doctor.consultationFee ?? 0}
          </Text>

          <Text style={styles.detailText}>
            Clinic: {doctor.clinicAddress || 'Not provided'}
          </Text>

          <Text style={styles.detailText}>
            City: {doctor.clinicCity || 'Not provided'}
          </Text>

          <Text style={styles.detailText}>
            License Document: {doctor.licenseDocument || 'Not uploaded'}
          </Text>

          <Text style={styles.detailText}>
            Doctor Profile ID: {doctor._id}
          </Text>
        </View>
      )}

      {verificationStatus === 'pending' && (
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.rejectButton}
            onPress={() =>
              requestVerification(doctor, 'rejected')
            }
          >
            <Ionicons
              name="close-circle-outline"
              size={18}
              color={COLORS.red}
            />
            <Text style={styles.rejectButtonText}>Reject</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.verifyButton}
            onPress={() =>
              requestVerification(doctor, 'verified')
            }
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color="#FFFFFF"
            />
            <Text style={styles.verifyButtonText}>Verify Doctor</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View style={styles.headingText}>
          <Text style={styles.heading}>
            Doctor Verification
          </Text>
          <Text style={styles.subtitle}>
            Review professional credentials and approve doctors.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={refreshDoctors}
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
        placeholder="Search name, email, specialization or license..."
        placeholderTextColor={COLORS.muted}
        value={search}
        onChangeText={setSearch}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContent}
      >
        {STATUS_OPTIONS.map(option => {
          const active = verificationStatus === option.value;

          return (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.filterButton,
                active && styles.activeFilterButton,
              ]}
              onPress={() => {
                setVerificationStatus(option.value);
                setSelectedDoctor(null);
              }}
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
            Loading doctor records...
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        >
          <View style={styles.resultHeader}>
            <Text style={styles.resultTitle}>
              {STATUS_OPTIONS.find(
                option => option.value === verificationStatus
              )?.label} Doctors
            </Text>

            <Text style={styles.resultCount}>
              {doctors.length} records
            </Text>
          </View>

          {doctors.length > 0 ? (
            doctors.map(renderDoctorCard)
          ) : (
            <View style={styles.emptyState}>
              <Ionicons
                name="shield-checkmark-outline"
                size={45}
                color={COLORS.primary}
              />
              <Text style={styles.emptyTitle}>
                No Doctors Found
              </Text>
              <Text style={styles.emptyText}>
                No doctors are available in this verification category.
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Verification confirmation / rejection reason */}
      <Modal
        visible={!!actionDialog}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!updating) setActionDialog(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Ionicons
                name={
                  actionDialog === 'verified'
                    ? 'checkmark-circle'
                    : 'alert-circle'
                }
                size={36}
                color={
                  actionDialog === 'verified'
                    ? COLORS.green
                    : COLORS.red
                }
              />
            </View>

            <Text style={styles.modalTitle}>
              {actionDialog === 'verified'
                ? 'Verify Doctor?'
                : 'Reject Doctor?'}
            </Text>

            <Text style={styles.modalMessage}>
              {actionDialog === 'verified'
                ? `Are you sure you want to verify ${selectedDoctor?.fullName}?`
                : `Please provide a reason for rejecting ${selectedDoctor?.fullName}.`}
            </Text>

            {actionDialog === 'rejected' && (
              <TextInput
                style={styles.reasonInput}
                placeholder="Enter rejection reason..."
                placeholderTextColor={COLORS.muted}
                value={rejectionReason}
                onChangeText={setRejectionReason}
                multiline
                textAlignVertical="top"
              />
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                disabled={updating}
                onPress={() => setActionDialog(null)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmButton,
                  actionDialog === 'rejected' && styles.confirmReject,
                ]}
                disabled={updating}
                onPress={confirmVerification}
              >
                {updating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmText}>
                    {actionDialog === 'verified'
                      ? 'Confirm Verify'
                      : 'Confirm Reject'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <DPDRSMessage
        visible={!!messageDialog?.visible}
        type={messageDialog?.type || 'info'}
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
    paddingHorizontal: 17,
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
  activeFilterText: { color: '#FFFFFF' },
  listContent: { paddingBottom: 30 },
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
  doctorCard: {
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
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  doctorIdentity: { flex: 1 },
  doctorName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '900',
  },
  doctorEmail: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },
  specialization: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 4,
  },
  statusBadge: {
    backgroundColor: '#F6F0E3',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  verifiedBadge: { backgroundColor: '#E7F2EC' },
  rejectedBadge: { backgroundColor: '#F8EAE8' },
  suspendedBadge: { backgroundColor: '#EFE9F6' },
  statusText: {
    fontSize: 10,
    color: COLORS.text,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  infoGrid: { gap: 10, marginTop: 17 },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  infoText: {
    color: COLORS.muted,
    fontSize: 12,
    flex: 1,
    lineHeight: 18,
  },
  detailsButton: {
    marginTop: 16,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailsButtonText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 12,
  },
  extraDetails: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 13,
    marginBottom: 13,
    gap: 8,
  },
  detailHeading: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 3,
  },
  detailText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  rejectButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E9C8C5',
    backgroundColor: '#FDF7F6',
    borderRadius: 11,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  rejectButtonText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '900',
  },
  verifyButton: {
    flex: 1.5,
    backgroundColor: COLORS.green,
    borderRadius: 11,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  verifyButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30,24,38,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 430,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 23,
  },
  modalIcon: {
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
  },
  modalMessage: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 15,
  },
  reasonInput: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    color: COLORS.text,
    fontSize: 13,
    marginBottom: 17,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: COLORS.light,
    padding: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  cancelText: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  confirmButton: {
    flex: 1.4,
    backgroundColor: COLORS.green,
    padding: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  confirmReject: { backgroundColor: COLORS.red },
  confirmText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 12,
  },
});

export default AdminDoctorApprovals;


