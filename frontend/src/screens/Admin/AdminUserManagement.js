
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

const TOKEN_KEYS = ['token', 'userToken', 'authToken', 'accessToken'];

const STATUS_OPTIONS = [
  { label: 'All Status', value: '' },
  { label: 'Active', value: 'active' },
  { label: 'Pending Review', value: 'pending_review' },
  { label: 'Suspended', value: 'suspended' },
  { label: 'Deactivated', value: 'deactivated' },
];

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const value = await AsyncStorage.getItem(key);
    if (value) return value;
  }
  return null;
};

const formatDate = value => {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : date.toLocaleDateString();
};

const statusColor = status => {
  if (status === 'active') return COLORS.green;
  if (status === 'suspended' || status === 'deactivated') return COLORS.red;
  return COLORS.orange;
};

const AdminUserManagement = ({ role = 'patient', onBack }) => {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    totalUsers: 0,
    totalPages: 1,
    currentPage: 1,
    pageSize: 10,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [error, setError] = useState('');
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [messageDialog, setMessageDialog] = useState(null);

  const roleLabel = role === 'doctor' ? 'Doctors' : 'Patients';

  const loadUsers = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      setError('');

      const token = await getToken();

      if (!token) {
        setError('Session expired. Please login again.');
        return;
      }

      const params = new URLSearchParams({
        role,
        page: String(page),
        limit: '10',
      });

      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);

      const response = await apiRequest(
        `/api/admin/users?${params.toString()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load users.'
        );
      }

      setUsers(Array.isArray(response.data.users) ? response.data.users : []);
      setPagination(response.data.pagination || {
        totalUsers: 0,
        totalPages: 1,
        currentPage: 1,
        pageSize: 10,
      });
    } catch (err) {
      console.error('Admin User Management Error:', err);
      setError(err.message || 'Unable to load users.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [role, page, search, status]);

  useEffect(() => {
    loadUsers(true);
  }, [loadUsers]);

  const refreshUsers = async () => {
    setRefreshing(true);
    await loadUsers(false);
  };

 const showMessage = (message, title = 'DPDRS Admin') => {
  const isError =
    title.toLowerCase().includes('error') ||
    title.toLowerCase().includes('failed');

  setMessageDialog({
    visible: true,
    type: isError ? 'error' : 'success',
    title,
    message,
  });
};

 const updateStatus = (user, nextStatus) => {
  const actionLabel =
    nextStatus === 'active'
      ? 'activate'
      : nextStatus === 'suspended'
        ? 'suspend'
        : 'deactivate';

  setConfirmDialog({
    user,
    nextStatus,
    actionLabel,
  });
};

const confirmStatusUpdate = async () => {
  if (!confirmDialog) return;

  const { user, nextStatus, actionLabel } = confirmDialog;

  try {
    setBusyId(user._id);
    setConfirmDialog(null);

    const token = await getToken();

    const response = await apiRequest(
      `/api/admin/users/${user._id}/status`,
      'PATCH',
      { accountStatus: nextStatus },
      token
    );

    if (!response.ok || !response.data?.success) {
      throw new Error(
        response.data?.message || 'Unable to update account.'
      );
    }

    setSelectedUser(null);

    showMessage(
      `${user.fullName}'s account has been ${actionLabel}d successfully.`
    );

    await loadUsers(false);
  } catch (err) {
    showMessage(
      err.message || 'Account update failed.',
      'Update Failed'
    );
  } finally {
    setBusyId(null);
  }
};

  const openDetails = async user => {
    try {
      setBusyId(user._id);
      const token = await getToken();

      const response = await apiRequest(
        `/api/admin/users/${user._id}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load user details.'
        );
      }

      setSelectedUser(response.data.user);
    } catch (err) {
      showMessage(err.message || 'Unable to load user details.', 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const renderStatus = value => (
    <View style={[
      styles.statusBadge,
      { backgroundColor: `${statusColor(value)}18` },
    ]}>
      <Text style={[
        styles.statusText,
        { color: statusColor(value) },
      ]}>
        {(value || 'unknown').replace('_', ' ')}
      </Text>
    </View>
  );

  const renderUserCard = user => (
    <View key={user._id} style={styles.userCard}>
      <View style={styles.userTop}>
        <View style={styles.userAvatar}>
          <Ionicons
            name={role === 'doctor' ? 'medkit-outline' : 'person-outline'}
            size={23}
            color={COLORS.primary}
          />
        </View>

        <View style={styles.userMain}>
          <Text style={styles.userName}>{user.fullName || 'Unnamed User'}</Text>
          <Text style={styles.userEmail}>{user.email}</Text>
          {renderStatus(user.accountStatus)}
        </View>
      </View>

      <View style={styles.userInfoRow}>
        <Ionicons name="call-outline" size={15} color={COLORS.muted} />
        <Text style={styles.userInfo}>{user.phone || 'No phone number'}</Text>
      </View>

      <View style={styles.userInfoRow}>
        <Ionicons name="location-outline" size={15} color={COLORS.muted} />
        <Text style={styles.userInfo}>{user.city || 'City not provided'}</Text>
      </View>

      {role === 'doctor' && user.doctorProfile && (
        <View style={styles.doctorInfo}>
          <Text style={styles.doctorSpecialization}>
            {user.doctorProfile.specialization || 'Specialization not provided'}
          </Text>
          <Text style={styles.userInfo}>
            Verification: {user.doctorProfile.verificationStatus || 'pending'}
          </Text>
        </View>
      )}

      <Text style={styles.joinedText}>
        Registered: {formatDate(user.createdAt)}
      </Text>

      <View style={styles.cardActions}>
        <TouchableOpacity
          style={styles.detailsButton}
          onPress={() => openDetails(user)}
          disabled={busyId === user._id}
        >
          {busyId === user._id ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <Ionicons name="eye-outline" size={17} color={COLORS.primary} />
          )}
          <Text style={styles.detailsButtonText}>View Details</Text>
        </TouchableOpacity>

        {user.accountStatus !== 'active' && (
          <TouchableOpacity
            style={styles.activateButton}
            onPress={() => updateStatus(user, 'active')}
            disabled={busyId === user._id}
          >
            <Text style={styles.actionButtonText}>Activate</Text>
          </TouchableOpacity>
        )}

        {user.accountStatus !== 'suspended' && (
          <TouchableOpacity
            style={styles.suspendButton}
            onPress={() => updateStatus(user, 'suspended')}
            disabled={busyId === user._id}
          >
            <Text style={styles.actionButtonText}>Suspend</Text>
          </TouchableOpacity>
        )}

        {user.accountStatus !== 'deactivated' && (
          <TouchableOpacity
            style={styles.deactivateButton}
            onPress={() => updateStatus(user, 'deactivated')}
            disabled={busyId === user._id}
          >
            <Text style={styles.actionButtonText}>Deactivate</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  if (selectedUser) {
    const detailProfile = selectedUser.doctorProfile;

    return (
      <View style={styles.screen}>
        <View style={styles.detailHeader}>
          <TouchableOpacity
            onPress={() => setSelectedUser(null)}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={styles.detailTitle}>User Details</Text>
        </View>


        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.detailCard}>
            <View style={styles.detailAvatar}>
              <Ionicons
                name={role === 'doctor' ? 'medkit' : 'person'}
                size={32}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.detailName}>{selectedUser.fullName}</Text>
            <Text style={styles.detailEmail}>{selectedUser.email}</Text>
            {renderStatus(selectedUser.accountStatus)}

            <View style={styles.detailDivider} />

            {[
              ['Phone', selectedUser.phone],
              ['Role', selectedUser.role],
              ['City', selectedUser.city],
              ['Address', selectedUser.address],
              ['Gender', selectedUser.gender],
              ['Date of Birth', formatDate(selectedUser.dateOfBirth)],
              ['Registered', formatDate(selectedUser.createdAt)],
              ['Email Verified', selectedUser.isEmailVerified ? 'Yes' : 'No'],
            ].map(([label, value]) => (
              <View style={styles.detailRow} key={label}>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text style={styles.detailValue}>{value || 'Not provided'}</Text>
              </View>
            ))}

            {detailProfile && (
              <>
                <Text style={styles.profileHeading}>Doctor Profile</Text>
                {[
                  ['Specialization', detailProfile.specialization],
                  ['Degrees', detailProfile.degrees],
                  ['License Number', detailProfile.licenseNumber],
                  ['Experience', detailProfile.yearsOfExperience],
                  ['Consultation Fee', detailProfile.consultationFee],
                  ['Clinic Address', detailProfile.clinicAddress],
                  ['Clinic City', detailProfile.clinicCity],
                  ['Verification', detailProfile.verificationStatus],
                ].map(([label, value]) => (
                  <View style={styles.detailRow} key={label}>
                    <Text style={styles.detailLabel}>{label}</Text>
                    <Text style={styles.detailValue}>{value || 'Not provided'}</Text>
                  </View>
                ))}
              </>
            )}
        </View>

        </ScrollView>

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
  }

  return (
    <View style={styles.screen}>
      <View style={styles.pageHeader}>
        <View style={styles.headingRow}>
          {onBack && (
            <TouchableOpacity style={styles.backButton} onPress={onBack}>
              <Ionicons name="arrow-back" size={20} color={COLORS.primary} />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>{roleLabel} Management</Text>
            <Text style={styles.pageSubtitle}>
              Manage registered {roleLabel.toLowerCase()} accounts
            </Text>
          </View>
        </View>

        <View style={styles.totalBadge}>
          <Text style={styles.totalText}>
            Total: {pagination.totalUsers}
          </Text>
        </View>
      </View>

      <View style={styles.filters}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={19} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, email or phone..."
            placeholderTextColor={COLORS.muted}
            value={search}
            onChangeText={value => {
              setSearch(value);
              setPage(1);
            }}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {STATUS_OPTIONS.map(option => (
            <TouchableOpacity
              key={option.value || 'all'}
              style={[
                styles.filterChip,
                status === option.value && styles.activeFilterChip,
              ]}
              onPress={() => {
                setStatus(option.value);
                setPage(1);
              }}
            >
              <Text style={[
                styles.filterText,
                status === option.value && styles.activeFilterText,
              ]}>
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => loadUsers(true)}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading {roleLabel}...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {users.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={38} color={COLORS.primary} />
              <Text style={styles.emptyTitle}>No {roleLabel} Found</Text>
              <Text style={styles.emptyText}>
                Try changing your search or status filter.
              </Text>
            </View>
          ) : (
            users.map(renderUserCard)
          )}

          <View style={styles.pagination}>
            <TouchableOpacity
              style={[styles.pageButton, page <= 1 && styles.disabledButton]}
              disabled={page <= 1}
              onPress={() => setPage(current => current - 1)}
            >
              <Ionicons name="chevron-back" size={17} color={COLORS.primary} />
              <Text style={styles.pageButtonText}>Previous</Text>
            </TouchableOpacity>

            <Text style={styles.pageNumber}>
              Page {pagination.currentPage || page} of {pagination.totalPages || 1}
            </Text>

            <TouchableOpacity
              style={[
                styles.pageButton,
                page >= pagination.totalPages && styles.disabledButton,
              ]}
              disabled={page >= pagination.totalPages}
              onPress={() => setPage(current => current + 1)}
            >
              <Text style={styles.pageButtonText}>Next</Text>
              <Ionicons name="chevron-forward" size={17} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
        <Modal
        transparent
        visible={!!confirmDialog}
        animationType="fade"
        onRequestClose={() => setConfirmDialog(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <View style={styles.confirmIcon}>
              <Ionicons
                name="alert-circle-outline"
                size={32}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.confirmTitle}>
              Confirm Account Update
            </Text>

            <Text style={styles.confirmMessage}>
              {confirmDialog
                ? `Are you sure you want to ${confirmDialog.actionLabel} ${confirmDialog.user.fullName}'s account?`
                : ''}
            </Text>

            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setConfirmDialog(null)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmButton}
                onPress={confirmStatusUpdate}
              >
                <Text style={styles.confirmButtonText}>Confirm</Text>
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
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  pageHeader: {
    backgroundColor: COLORS.card,
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pageTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '900',
  },
  pageSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  totalBadge: {
    backgroundColor: COLORS.light,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
  },
  totalText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '900',
  },
  filters: {
    padding: 15,
    gap: 12,
  },
  searchBox: {
    minHeight: 45,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 12,
    outlineStyle: 'none',
  },
  filterChip: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginRight: 7,
  },
  activeFilterChip: {
    backgroundColor: COLORS.light,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '700',
  },
  activeFilterText: {
    color: COLORS.primary,
  },
  listContent: {
    padding: 15,
    paddingTop: 3,
    paddingBottom: 35,
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
  },
  userCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 12,
  },
  userTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  userAvatar: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userMain: {
    flex: 1,
    gap: 4,
  },
  userName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '900',
  },
  userEmail: {
    color: COLORS.muted,
    fontSize: 11,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 4,
  },
  statusText: {
    fontSize: 9,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  userInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  userInfo: {
    color: COLORS.muted,
    fontSize: 11,
  },
  doctorInfo: {
    backgroundColor: COLORS.light,
    borderRadius: 10,
    padding: 10,
    marginTop: 11,
  },
  doctorSpecialization: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '900',
    marginBottom: 4,
  },
  joinedText: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 12,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  detailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: COLORS.light,
    borderRadius: 9,
  },
  detailsButtonText: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '900',
  },
  activateButton: {
    backgroundColor: COLORS.green,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
  },
  suspendButton: {
    backgroundColor: COLORS.orange,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
  },
  deactivateButton: {
    backgroundColor: COLORS.red,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  detailHeader: {
    minHeight: 65,
    backgroundColor: COLORS.card,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '900',
  },
  content: {
    padding: 18,
    paddingBottom: 35,
    width: '100%',
    maxWidth: 850,
    alignSelf: 'center',
  },
  detailCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  detailAvatar: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  detailName: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  detailEmail: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 5,
    marginBottom: 9,
  },
  detailDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F0ECF2',
  },
  detailLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  detailValue: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
    flex: 1.2,
    textAlign: 'right',
  },
  profileHeading: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '900',
    marginTop: 20,
    marginBottom: 5,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 18,
  },
  pageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  disabledButton: {
    opacity: 0.35,
  },
  pageButtonText: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '800',
  },
  pageNumber: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '800',
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 10,
  },
  errorBox: {
    marginHorizontal: 15,
    backgroundColor: '#F8ECEB',
    padding: 13,
    borderRadius: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    color: COLORS.red,
    fontSize: 11,
    flex: 1,
  },
  retryText: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 11,
  },
  emptyState: {
    alignItems: 'center',
    backgroundColor: COLORS.card,
    padding: 35,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '900',
    marginTop: 12,
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 6,
  },
    modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 24, 38, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  confirmCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },

  confirmIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },

  confirmTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.text,
    textAlign: 'center',
  },

  confirmMessage: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 22,
  },

  confirmActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    padding: 13,
    borderRadius: 11,
    backgroundColor: COLORS.light,
    alignItems: 'center',
  },

  cancelButtonText: {
    color: COLORS.primary,
    fontWeight: '800',
  },

  confirmButton: {
    flex: 1,
    padding: 13,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },

  confirmButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});


export default AdminUserManagement;
