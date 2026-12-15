
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Modal,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { apiRequest } from '../../api/client';

// =============================================
// COLORS
// =============================================


const COLORS = {
  primary: '#8B72AD',
  secondary: '#A18ABD',
  background: '#F7F4EE',
  white: '#FFFFFF',
  text: '#59466F',
  muted: '#777080',
  border: '#E8E0ED',
  lightBlue: '#EAE2F3',
  lightTeal: '#F0EAF5',
  success: '#648B78',
  warning: '#C89555',
  danger: '#C96B70',
};

// =============================================
// PATIENT PROFILE SCREEN
// =============================================

const PatientProfile = ({ navigation }) => {
  const [user, setUser] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    address: '',
    city: '',
    age: '',
    gender: '',
  });

  // ===========================================
  // LOAD PROFILE
  // ===========================================

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert(
          'Session Expired',
          'Please login again.',
          [
            {
              text: 'OK',
              onPress: () => navigation.replace('Login'),
            },
          ]
        );
        return;
      }

      const response = await apiRequest(
        '/api/profile/me',
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data.success) {
        throw new Error(
          response.data.message || 'Unable to load profile.'
        );
      }

      const profile = response.data.user;

      setUser(profile);

      setForm({
        fullName: profile.fullName || '',
        phone: profile.phone || '',
        address: profile.address || '',
        city: profile.city || '',
        age: profile.age != null ? String(profile.age) : '',
        gender: profile.gender || '',
      });

      await AsyncStorage.setItem(
        'user',
        JSON.stringify(profile)
      );

    } catch (error) {
      console.error('Profile Load Error:', error);

      Alert.alert(
        'Error',
        error.message || 'Unable to load your profile.'
      );
    } finally {
      setLoading(false);
    }
  };

  // ===========================================
  // FORM HANDLER
  // ===========================================

  const handleChange = (field, value) => {
    setForm(previous => ({
      ...previous,
      [field]: value,
    }));
  };

  // ===========================================
  // OPEN EDIT MODAL
  // ===========================================

  const openEditModal = () => {
    setForm({
      fullName: user.fullName || '',
      phone: user.phone || '',
      address: user.address || '',
      city: user.city || '',
      age: user.age != null ? String(user.age) : '',
      gender: user.gender || '',
    });

    setEditModalVisible(true);
  };

  // ===========================================
  // UPDATE PROFILE
  // ===========================================

  const handleSaveProfile = async () => {
    if (!form.fullName.trim()) {
      Alert.alert('Required', 'Please enter your full name.');
      return;
    }

    if (!form.phone.trim()) {
      Alert.alert('Required', 'Please enter your phone number.');
      return;
    }

    if (!form.address.trim()) {
      Alert.alert('Required', 'Please enter your address.');
      return;
    }

    if (!form.city.trim()) {
      Alert.alert('Required', 'Please enter your city.');
      return;
    }

    if (form.age.trim()) {
      const age = Number(form.age);

      if (!Number.isInteger(age) || age < 1 || age > 120) {
        Alert.alert(
          'Invalid Age',
          'Please enter an age between 1 and 120.'
        );
        return;
      }
    }

    try {
      setSaving(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.');
        return;
      }

      const profileData = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        age: form.age.trim() ? Number(form.age) : null,
        gender: form.gender || null,
      };

      const response = await apiRequest(
        '/api/profile/update',
        'PUT',
        profileData,
        token
      );

      if (!response.ok || !response.data.success) {
        throw new Error(
          response.data.message || 'Unable to update profile.'
        );
      }

      const updatedUser = response.data.user;

      setUser(updatedUser);

      setForm({
        fullName: updatedUser.fullName || '',
        phone: updatedUser.phone || '',
        address: updatedUser.address || '',
        city: updatedUser.city || '',
        age: updatedUser.age != null ? String(updatedUser.age) : '',
        gender: updatedUser.gender || '',
      });

      await AsyncStorage.setItem(
        'user',
        JSON.stringify(updatedUser)
      );

      setEditModalVisible(false);

      Alert.alert(
        'Success',
        'Your profile has been updated successfully.'
      );

    } catch (error) {
      console.error('Profile Update Error:', error);

      Alert.alert(
        'Update Failed',
        error.message || 'Unable to update your profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  // ===========================================
  // NAVIGATION HANDLERS
  // ===========================================

  const navigateToScreen = (screenName) => {
    const state = navigation.getState();

    if (state?.routeNames?.includes(screenName)) {
      navigation.navigate(screenName);
    } else {
      console.error(
        `Screen "${screenName}" is not registered in the current navigator.`,
        state?.routeNames
      );

      Alert.alert(
        'Navigation Error',
        `${screenName} screen is not available in the current navigator.`
      );
    }
  };

  // ===========================================
  // GET INITIALS
  // ===========================================

  const getInitials = (name = '') => {
    return name
      .trim()
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0].toUpperCase())
      .join('');
  };

  // ===========================================
  // LOADING SCREEN
  // ===========================================

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={COLORS.secondary}
        />

        <Text style={styles.loadingText}>
          Loading patient profile...
        </Text>
      </SafeAreaView>
    );
  }

  // ===========================================
  // MAIN SCREEN
  // ===========================================

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}

        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons
              name="arrow-back"
              size={22}
              color={COLORS.primary}
            />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>My Profile</Text>

          <View style={{ width: 40 }} />
        </View>

        {/* PROFILE CARD */}

        <View style={styles.profileCard}>
          {user.avatarUrl || user.profileImage ? (
            <Image
              source={{
                uri: user.avatarUrl || user.profileImage,
              }}
              style={styles.avatar}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarText}>
                {getInitials(user.fullName || 'Patient')}
              </Text>
            </View>
          )}

          <Text style={styles.patientName}>
            {user.fullName || 'Patient'}
          </Text>

          <Text style={styles.patientEmail}>
            {user.email || 'Email not available'}
          </Text>

          <View style={styles.patientBadge}>
            <Ionicons
              name="person-outline"
              size={14}
              color={COLORS.secondary}
            />

            <Text style={styles.patientBadgeText}>
              Patient Account
            </Text>
          </View>

          <TouchableOpacity
            style={styles.editProfileButton}
            onPress={openEditModal}
          >
            <Ionicons
              name="create-outline"
              size={18}
              color={COLORS.white}
            />

            <Text style={styles.editProfileButtonText}>
              Edit Profile
            </Text>
          </TouchableOpacity>
        </View>

        {/* PERSONAL INFORMATION */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Personal Information
          </Text>

          <View style={styles.infoCard}>
            <ProfileInfo
              icon="person-outline"
              label="Full Name"
              value={user.fullName}
            />

            <ProfileInfo
              icon="mail-outline"
              label="Email Address"
              value={user.email}
            />

            <ProfileInfo
              icon="call-outline"
              label="Phone Number"
              value={user.phone}
            />

            <ProfileInfo
              icon="location-outline"
              label="Address"
              value={user.address}
            />

            <ProfileInfo
              icon="business-outline"
              label="City"
              value={user.city}
            />

            <ProfileInfo
              icon="calendar-outline"
              label="Age"
              value={user.age != null ? `${user.age} years` : ''}
            />

            <ProfileInfo
              icon="person-circle-outline"
              label="Gender"
              value={user.gender}
              last
            />
          </View>
        </View>

        {/* ACCOUNT INFORMATION */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Account Information
          </Text>

          <View style={styles.infoCard}>
            <ProfileInfo
              icon="shield-checkmark-outline"
              label="Account Role"
              value={user.role}
            />

            <ProfileInfo
              icon="checkmark-circle-outline"
              label="Account Status"
              value={user.accountStatus || 'active'}
              last
            />
          </View>
        </View>

        {/* SECURITY SETTINGS */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Security Settings
          </Text>

          <TouchableOpacity
            style={styles.securityCard}
            onPress={() => navigateToScreen('ChangePassword')}
          >
            <View style={styles.securityIcon}>
              <Ionicons
                name="lock-closed-outline"
                size={21}
                color={COLORS.secondary}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.securityTitle}>
                Change Password
              </Text>

              <Text style={styles.securityDescription}>
                Update your account password securely.
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={COLORS.muted}
            />
          </TouchableOpacity>
        </View>

        {/* MEDICAL INFORMATION */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Medical Information
          </Text>

          <TouchableOpacity
            style={styles.medicalCard}
            onPress={() => navigateToScreen('MedicalRecords')}
          >
            <Ionicons
              name="medkit-outline"
              size={28}
              color={COLORS.secondary}
            />

            <View style={{ flex: 1 }}>
              <Text style={styles.medicalTitle}>
                Your Medical History
              </Text>

              <Text style={styles.medicalDescription}>
                Manage your medical conditions, allergies,
                medications and health records.
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={COLORS.muted}
            />
          </TouchableOpacity>
        </View>

        {/* FOOTER */}

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>DPDRS</Text>

          <Text style={styles.footerText}>
            Your Health, Our Priority
          </Text>
        </View>
      </ScrollView>

      {/* EDIT PROFILE MODAL */}

      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Edit Profile
              </Text>

              <TouchableOpacity
                onPress={() => setEditModalVisible(false)}
              >
                <Ionicons
                  name="close"
                  size={25}
                  color={COLORS.text}
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* FULL NAME */}

              <Text style={styles.inputLabel}>Full Name</Text>

              <TextInput
                style={styles.input}
                value={form.fullName}
                onChangeText={value => handleChange('fullName', value)}
                placeholder="Enter your full name"
                placeholderTextColor={COLORS.muted}
              />

              {/* EMAIL */}

              <Text style={styles.inputLabel}>Email Address</Text>

              <View style={styles.readOnlyInput}>
                <Text style={styles.readOnlyText}>
                  {user.email || 'Email not available'}
                </Text>

                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color={COLORS.muted}
                />
              </View>

              <Text style={styles.helperText}>
                Email address cannot be changed here.
              </Text>

              {/* PHONE */}

              <Text style={styles.inputLabel}>Phone Number</Text>

              <TextInput
                style={styles.input}
                value={form.phone}
                onChangeText={value => handleChange('phone', value)}
                placeholder="Enter your phone number"
                keyboardType="phone-pad"
                placeholderTextColor={COLORS.muted}
              />

              {/* ADDRESS */}

              <Text style={styles.inputLabel}>Address</Text>

              <TextInput
                style={styles.input}
                value={form.address}
                onChangeText={value => handleChange('address', value)}
                placeholder="Enter your address"
                placeholderTextColor={COLORS.muted}
              />

              {/* CITY */}

              <Text style={styles.inputLabel}>City</Text>

              <TextInput
                style={styles.input}
                value={form.city}
                onChangeText={value => handleChange('city', value)}
                placeholder="Enter your city"
                placeholderTextColor={COLORS.muted}
              />

              {/* AGE */}

              <Text style={styles.inputLabel}>Age</Text>

              <TextInput
                style={styles.input}
                value={form.age}
                onChangeText={value => handleChange('age', value)}
                placeholder="Enter your age"
                keyboardType="number-pad"
                placeholderTextColor={COLORS.muted}
                maxLength={3}
              />

              {/* GENDER */}

              <Text style={styles.inputLabel}>Gender</Text>

              <View style={styles.genderContainer}>
                {['Male', 'Female', 'Other'].map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[
                      styles.genderOption,
                      form.gender === item && styles.genderOptionActive,
                    ]}
                    onPress={() => handleChange('gender', item)}
                  >
                    <Text
                      style={[
                        styles.genderText,
                        form.gender === item && styles.genderTextActive,
                      ]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* SAVE */}

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  saving && { opacity: 0.7 },
                ]}
                onPress={handleSaveProfile}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.saveButtonText}>
                    Save Changes
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setEditModalVisible(false)}
                disabled={saving}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// =============================================
// REUSABLE PROFILE INFORMATION ROW
// =============================================

const ProfileInfo = ({ icon, label, value, last }) => {
  return (
    <View
      style={[
        styles.infoRow,
        !last && styles.infoRowBorder,
      ]}
    >
      <View style={styles.infoIcon}>
        <Ionicons
          name={icon}
          size={20}
          color={COLORS.secondary}
        />
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>

        <Text style={styles.infoValue}>
          {value !== undefined && value !== null && value !== ''
            ? String(value)
            : 'Not provided'}
        </Text>
      </View>
    </View>
  );
};

// =============================================
// STYLES
// =============================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },

  loadingText: {
    marginTop: 12,
    color: COLORS.muted,
    fontSize: 14,
  },

  header: {
    height: 65,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },

  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: COLORS.background,
  },

  headerTitle: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: '800',
  },

  profileCard: {
    backgroundColor: COLORS.white,
    margin: 20,
    marginBottom: 5,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 13,
  },

  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 13,
  },

  avatarText: {
    color: COLORS.primary,
    fontSize: 30,
    fontWeight: '800',
  },

  patientName: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.primary,
  },

  patientEmail: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 6,
  },

  patientBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.lightBlue,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 13,
  },

  patientBadgeText: {
    color: COLORS.secondary,
    fontSize: 11,
    fontWeight: '700',
  },

  editProfileButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 23,
    paddingVertical: 12,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },

  editProfileButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },

  section: {
    marginHorizontal: 20,
    marginTop: 25,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 13,
  },

  infoCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    gap: 12,
  },

  infoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: COLORS.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  infoLabel: {
    fontSize: 11,
    color: COLORS.muted,
  },

  infoValue: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '600',
    marginTop: 4,
  },

  securityCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  securityIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  securityTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },

  securityDescription: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 5,
  },

  medicalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  medicalTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },

  medicalDescription: {
    fontSize: 11,
    color: COLORS.muted,
    lineHeight: 18,
    marginTop: 6,
  },

  footer: {
    backgroundColor: COLORS.primary,
    marginTop: 35,
    padding: 25,
    alignItems: 'center',
  },

  footerTitle: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '800',
  },

  footerText: {
    color: '#D7E8EF',
    fontSize: 12,
    marginTop: 6,
  },

  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },

  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: COLORS.white,
    borderRadius: 17,
    padding: 20,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },

  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.primary,
  },

  inputLabel: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 7,
    marginTop: 12,
  },

  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    color: COLORS.text,
    fontSize: 13,
  },

  readOnlyInput: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    backgroundColor: '#F0F3F5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  readOnlyText: {
    color: COLORS.muted,
    fontSize: 13,
  },

  helperText: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 5,
  },

  genderContainer: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 2,
  },

  genderOption: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },

  genderOptionActive: {
    backgroundColor: COLORS.lightBlue,
    borderColor: COLORS.secondary,
  },

  genderText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },

  genderTextActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },

  saveButton: {
    backgroundColor: COLORS.primary,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },

  saveButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },

  cancelButton: {
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 5,
  },

  cancelButtonText: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '600',
  },
});

export default PatientProfile;
