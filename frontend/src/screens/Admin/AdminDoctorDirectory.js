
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
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiRequest } from '../../api/client';
import DPDRSMessage from '../../components/DPDRSMessage';

const COLORS = {
  background: '#F7F4EE',
  card: '#FFFFFF',
  primary: '#8B72AD',
  light: '#EFE9F6',
  text: '#302B38',
  muted: '#81798A',
  green: '#39866B',
  red: '#B65F59',
  orange: '#B58B42',
  border: '#E8E1ED',
};

const EMPTY_FORM = {
  fullName: '',
  designation: '',
  specialization: '',
  clinicAddress: '',
  clinicCity: '',
  consultationFee: '',
  verificationStatus: 'unverified',
};

const AdminDoctorDirectory = ({ onBack }) => {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [status, setStatus] = useState('all');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [formVisible, setFormVisible] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [messageDialog, setMessageDialog] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);

  const getToken = async () => {
    const keys = ['token', 'userToken', 'authToken', 'accessToken'];

    for (const key of keys) {
      const value = await AsyncStorage.getItem(key);
      if (value) return value;
    }

    return null;
  };

  const showMessage = (type, title, message) => {
    setMessageDialog({
      type,
      title,
      message,
    });
  };

  const loadDoctors = useCallback(async () => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        showMessage(
          'error',
          'Login Required',
          'Admin session not found. Please login again.'
        );
        return;
      }

      const params = new URLSearchParams({
        search: activeSearch,
        status,
        page: String(page),
        limit: '10',
      });

      const response = await apiRequest(
        `/api/admin/doctor-directory?${params.toString()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message || 'Unable to load doctor directory.'
        );
      }

      setDoctors(response.data.doctors || []);
      setTotal(response.data.total || 0);
      setTotalPages(Math.max(1, response.data.totalPages || 1));
    } catch (error) {
      showMessage(
        'error',
        'Loading Failed',
        error.message || 'Unable to load doctor directory.'
      );
    } finally {
      setLoading(false);
    }
  }, [activeSearch, status, page]);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  const updateField = (key, value) => {
    setForm(previous => ({
      ...previous,
      [key]: value,
    }));
  };

  const openAddForm = () => {
    setEditingDoctor(null);
    setForm(EMPTY_FORM);
    setFormVisible(true);
  };

  const openEditForm = doctor => {
    setEditingDoctor(doctor);

    setForm({
      fullName: doctor.fullName || '',
      designation: doctor.designation || '',
      specialization: doctor.specialization || '',
      clinicAddress: doctor.clinicAddress || '',
      clinicCity: doctor.clinicCity || '',
      consultationFee:
        doctor.consultationFee === null ||
        doctor.consultationFee === undefined
          ? ''
          : String(doctor.consultationFee),
      verificationStatus: doctor.verificationStatus || 'unverified',
    });

    setFormVisible(true);
  };

  const saveDoctor = async () => {
    if (!form.fullName.trim()) {
      showMessage('warning', 'Required Field', 'Doctor name is required.');
      return;
    }

    if (!form.specialization.trim()) {
      showMessage(
        'warning',
        'Required Field',
        'Doctor specialization is required.'
      );
      return;
    }

    if (
      form.consultationFee.trim() !== '' &&
      (
        !Number.isFinite(Number(form.consultationFee)) ||
        Number(form.consultationFee) < 0
      )
    ) {
      showMessage(
        'warning',
        'Invalid Fee',
        'Please enter a valid non-negative consultation fee.'
      );
      return;
    }

    try {
      setSaving(true);

      const token = await getToken();

      const payload = {
        fullName: form.fullName.trim(),
        designation: form.designation.trim(),
        specialization: form.specialization.trim(),
        clinicAddress: form.clinicAddress.trim(),
        clinicCity: form.clinicCity.trim(),
        consultationFee:
          form.consultationFee.trim() === ''
            ? null
            : Number(form.consultationFee),
        verificationStatus: form.verificationStatus,
      };

      const response = editingDoctor
        ? await apiRequest(
            `/api/admin/doctor-directory/${editingDoctor._id}`,
            'PUT',
            payload,
            token
          )
        : await apiRequest(
            '/api/admin/doctor-directory',
            'POST',
            payload,
            token
          );

      if (!response.ok) {
        throw new Error(
          response.data?.message || 'Unable to save doctor record.'
        );
      }

      setFormVisible(false);
      setEditingDoctor(null);
      setForm(EMPTY_FORM);

      showMessage(
        'success',
        'Success',
        editingDoctor
          ? 'Doctor directory record updated successfully.'
          : 'Doctor added to the directory successfully.'
      );

      await loadDoctors();
    } catch (error) {
      showMessage(
        'error',
        'Save Failed',
        error.message || 'Unable to save doctor record.'
      );
    } finally {
      setSaving(false);
    }
  };

  const changeDoctorStatus = async doctor => {
    try {
      const token = await getToken();
      const newStatus = !doctor.isActive;

      const response = await apiRequest(
        `/api/admin/doctor-directory/${doctor._id}/status`,
        'PATCH',
        { isActive: newStatus },
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message || 'Unable to update doctor status.'
        );
      }

      setPendingAction(null);

      showMessage(
        'success',
        'Status Updated',
        newStatus
          ? 'Doctor directory record activated successfully.'
          : 'Doctor directory record deactivated successfully.'
      );

      await loadDoctors();
    } catch (error) {
      setPendingAction(null);
      showMessage('error', 'Update Failed', error.message);
    }
  };

  const deleteDoctor = async doctor => {
    try {
      const token = await getToken();

      const response = await apiRequest(
        `/api/admin/doctor-directory/${doctor._id}`,
        'DELETE',
        undefined,
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message || 'Unable to delete doctor record.'
        );
      }

      setPendingAction(null);

      if (doctors.length === 1 && page > 1) {
        setPage(previous => previous - 1);
      } else {
        showMessage(
          'success',
          'Deleted',
          'Doctor directory record deleted successfully.'
        );
        await loadDoctors();
      }
    } catch (error) {
      setPendingAction(null);
      showMessage('error', 'Delete Failed', error.message);
    }
  };

  const confirmStatusChange = doctor => {
    setPendingAction({
      type: 'status',
      doctor,
    });
  };

  const confirmDelete = doctor => {
    setPendingAction({
      type: 'delete',
      doctor,
    });
  };

  const submitSearch = () => {
    setPage(1);
    setActiveSearch(search.trim());
  };

  const renderInput = (label, key, placeholder, keyboardType = 'default') => (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={form[key]}
        onChangeText={value => updateField(key, value)}
        placeholder={placeholder}
        placeholderTextColor={COLORS.muted}
        keyboardType={keyboardType}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Ionicons name="arrow-back" size={21} color={COLORS.primary} />
        </TouchableOpacity>

        <View style={styles.headerText}>
          <Text style={styles.heading}>Doctor Directory</Text>
          <Text style={styles.subtitle}>
            Manage external doctor records
          </Text>
        </View>

        <TouchableOpacity
          style={styles.addButton}
          onPress={openAddForm}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.addButtonText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryIcon}>
          <Ionicons name="people" size={25} color={COLORS.primary} />
        </View>
        <View>
          <Text style={styles.summaryNumber}>{total}</Text>
          <Text style={styles.summaryLabel}>Directory Records</Text>
        </View>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={19} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search name, city or specialization"
            placeholderTextColor={COLORS.muted}
            onSubmitEditing={submitSearch}
            returnKeyType="search"
          />
        </View>

        <TouchableOpacity
          style={styles.searchButton}
          onPress={submitSearch}
        >
          <Ionicons name="search" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {['all', 'active', 'inactive'].map(item => (
          <TouchableOpacity
            key={item}
            style={[
              styles.filterButton,
              status === item && styles.filterButtonActive,
            ]}
            onPress={() => {
              setStatus(item);
              setPage(1);
            }}
          >
            <Text
              style={[
                styles.filterText,
                status === item && styles.filterTextActive,
              ]}
            >
              {item.charAt(0).toUpperCase() + item.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading doctor directory...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {doctors.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="people-outline"
                size={42}
                color={COLORS.muted}
              />
              <Text style={styles.emptyTitle}>No Doctors Found</Text>
              <Text style={styles.emptyText}>
                No directory records match your search or filter.
              </Text>
            </View>
          ) : (
            doctors.map(doctor => (
              <View key={doctor._id} style={styles.doctorCard}>
                <View style={styles.doctorTop}>
                  <View style={styles.doctorAvatar}>
                    <Ionicons
                      name="person"
                      size={23}
                      color={COLORS.primary}
                    />
                  </View>

                  <View style={styles.doctorInfo}>
                    <Text style={styles.doctorName}>
                      {doctor.fullName}
                    </Text>
                    <Text style={styles.specialization}>
                      {doctor.specialization}
                    </Text>
                    {!!doctor.designation && (
                      <Text style={styles.designation}>
                        {doctor.designation}
                      </Text>
                    )}
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      doctor.isActive
                        ? styles.activeBadge
                        : styles.inactiveBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: doctor.isActive
                            ? COLORS.green
                            : COLORS.red,
                        },
                      ]}
                    >
                      {doctor.isActive ? 'Active' : 'Inactive'}
                    </Text>
                  </View>
                </View>

                <View style={styles.details}>
                  {!!doctor.clinicCity && (
                    <View style={styles.detailRow}>
                      <Ionicons
                        name="location-outline"
                        size={16}
                        color={COLORS.muted}
                      />
                      <Text style={styles.detailText}>
                        {doctor.clinicCity}
                      </Text>
                    </View>
                  )}

                  {!!doctor.clinicAddress && (
                    <View style={styles.detailRow}>
                      <Ionicons
                        name="business-outline"
                        size={16}
                        color={COLORS.muted}
                      />
                      <Text style={styles.detailText}>
                        {doctor.clinicAddress}
                      </Text>
                    </View>
                  )}

                  <View style={styles.detailRow}>
                    <Ionicons
                      name="cash-outline"
                      size={16}
                      color={COLORS.muted}
                    />
                    <Text style={styles.detailText}>
                      {doctor.consultationFee !== null &&
                      doctor.consultationFee !== undefined
                        ? `Rs. ${doctor.consultationFee}`
                        : 'Fee not specified'}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={16}
                      color={COLORS.muted}
                    />
                    <Text style={styles.detailText}>
                      {doctor.verificationStatus || 'unverified'}
                    </Text>
                  </View>
                </View>

                <View style={styles.actions}>
                  <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => openEditForm(doctor)}
                  >
                    <Ionicons
                      name="create-outline"
                      size={17}
                      color={COLORS.primary}
                    />
                    <Text style={styles.editText}>Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.statusAction,
                      doctor.isActive
                        ? styles.deactivateButton
                        : styles.activateButton,
                    ]}
                    onPress={() => confirmStatusChange(doctor)}
                  >
                    <Ionicons
                      name={doctor.isActive ? 'pause-circle-outline' : 'play-circle-outline'}
                      size={17}
                      color={doctor.isActive ? COLORS.orange : COLORS.green}
                    />
                    <Text
                      style={{
                        color: doctor.isActive ? COLORS.orange : COLORS.green,
                        fontWeight: '800',
                        fontSize: 12,
                      }}
                    >
                      {doctor.isActive ? 'Deactivate' : 'Activate'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => confirmDelete(doctor)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={17}
                      color={COLORS.red}
                    />
                    <Text style={styles.deleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          <View style={styles.pagination}>
            <TouchableOpacity
              style={[
                styles.pageButton,
                page <= 1 && styles.disabledButton,
              ]}
              disabled={page <= 1}
              onPress={() => setPage(previous => previous - 1)}
            >
              <Ionicons name="chevron-back" size={18} color={COLORS.primary} />
              <Text style={styles.pageButtonText}>Previous</Text>
            </TouchableOpacity>

            <Text style={styles.pageText}>
              Page {page} of {totalPages}
            </Text>

            <TouchableOpacity
              style={[
                styles.pageButton,
                page >= totalPages && styles.disabledButton,
              ]}
              disabled={page >= totalPages}
              onPress={() => setPage(previous => previous + 1)}
            >
              <Text style={styles.pageButtonText}>Next</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* ADD / EDIT MODAL */}
      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.formModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingDoctor ? 'Edit Doctor' : 'Add Doctor'}
              </Text>

              <TouchableOpacity
                onPress={() => setFormVisible(false)}
              >
                <Ionicons name="close" size={25} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {renderInput('Doctor Name *', 'fullName', 'Enter full name')}
              {renderInput('Designation', 'designation', 'e.g. Senior Consultant')}
              {renderInput('Specialization *', 'specialization', 'e.g. Cardiologist')}
              {renderInput('Clinic Address', 'clinicAddress', 'Enter clinic address')}
              {renderInput('City', 'clinicCity', 'Enter city')}
              {renderInput('Consultation Fee', 'consultationFee', 'Enter fee in PKR', 'numeric')}

              <Text style={styles.fieldLabel}>Verification Status</Text>
              <View style={styles.verificationRow}>
                {['unverified', 'verified'].map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[
                      styles.verificationButton,
                      form.verificationStatus === item &&
                        styles.verificationButtonActive,
                    ]}
                    onPress={() => updateField('verificationStatus', item)}
                  >
                    <Text
                      style={[
                        styles.verificationText,
                        form.verificationStatus === item &&
                          styles.verificationTextActive,
                      ]}
                    >
                      {item === 'verified' ? 'Verified' : 'Unverified'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  saving && styles.disabledButton,
                ]}
                disabled={saving}
                onPress={saveDoctor}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveButtonText}>
                    {editingDoctor ? 'Update Doctor' : 'Add Doctor'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* CONFIRMATION */}
      <DPDRSMessage
        visible={!!pendingAction}
        type="confirmation"
        title={
          pendingAction?.type === 'delete'
            ? 'Delete Doctor?'
            : 'Change Doctor Status?'
        }
        message={
          pendingAction?.type === 'delete'
            ? `Are you sure you want to permanently delete ${pendingAction?.doctor?.fullName}?`
            : `Are you sure you want to ${
                pendingAction?.doctor?.isActive ? 'deactivate' : 'activate'
              } ${pendingAction?.doctor?.fullName}?`
        }
        confirmText="Confirm"
        cancelText="Cancel"
        showCancel
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (!pendingAction) return;

          if (pendingAction.type === 'delete') {
            deleteDoctor(pendingAction.doctor);
          } else {
            changeDoctorStatus(pendingAction.doctor);
          }
        }}
      />

      {/* SUCCESS / ERROR / INFO */}
      <DPDRSMessage
        visible={!!messageDialog}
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
    backgroundColor: COLORS.background,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    marginLeft: 12,
  },
  heading: {
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 3,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 11,
    gap: 5,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 13,
  },
  summaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryNumber: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.text,
  },
  summaryLabel: {
    fontSize: 12,
    color: COLORS.muted,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    color: COLORS.text,
    fontSize: 13,
    outlineStyle: 'none',
  },
  searchButton: {
    width: 45,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterButton: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 25,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 10,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 30,
    alignItems: 'center',
    marginTop: 15,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 12,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 6,
  },
  doctorCard: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 12,
  },
  doctorTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  doctorAvatar: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorInfo: {
    flex: 1,
    marginLeft: 11,
  },
  doctorName: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.text,
  },
  specialization: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 3,
  },
  designation: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  activeBadge: {
    backgroundColor: '#E8F4EF',
  },
  inactiveBadge: {
    backgroundColor: '#F9EDEC',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '900',
  },
  details: {
    marginTop: 13,
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    flex: 1,
    color: COLORS.muted,
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
    marginTop: 14,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.light,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    gap: 5,
  },
  editText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  statusAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    gap: 5,
  },
  deactivateButton: {
    backgroundColor: '#FBF4E8',
  },
  activateButton: {
    backgroundColor: '#E8F4EF',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9EDEC',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 9,
    gap: 5,
  },
  deleteText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '800',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 15,
  },
  pageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 9,
    backgroundColor: COLORS.card,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pageButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pageText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30,24,38,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 15,
  },
  formModal: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.text,
  },
  field: {
    marginBottom: 13,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 7,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: COLORS.text,
    backgroundColor: '#FFFEFC',
    fontSize: 13,
  },
  verificationRow: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 9,
    marginBottom: 17,
  },
  verificationButton: {
    flex: 1,
    padding: 11,
    borderRadius: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  verificationButtonActive: {
    backgroundColor: COLORS.light,
    borderColor: COLORS.primary,
  },
  verificationText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  verificationTextActive: {
    color: COLORS.primary,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    padding: 14,
    borderRadius: 11,
    alignItems: 'center',
    marginBottom: 12,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
  },
});

export default AdminDoctorDirectory;
