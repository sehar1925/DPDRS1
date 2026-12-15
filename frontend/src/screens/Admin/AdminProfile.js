import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  StatusBar,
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
};

const TOKEN_KEYS = ['token', 'userToken', 'authToken', 'accessToken'];

const AdminProfile = ({ navigation }) => {
  const [user, setUser] = useState(null);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    address: '',
    city: '',
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);

  const [message, setMessage] = useState({
    visible: false,
    type: 'info',
    title: '',
    text: '',
  });

  const showMessage = (type, title, text) => {
    setMessage({ visible: true, type, title, text });
  };

  const closeMessage = () => {
    setMessage((previous) => ({ ...previous, visible: false }));
  };

  const getToken = async () => {
    for (const key of TOKEN_KEYS) {
      const value = await AsyncStorage.getItem(key);
      if (value) return value;
    }
    return null;
  };

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
        return;
      }

      const response = await apiRequest(
        '/api/profile/me',
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load administrator profile.'
        );
      }

      const profile = response.data.user;

      if (!profile) {
        throw new Error('Profile information was not returned by the server.');
      }

      setUser(profile);
      setForm({
        fullName: profile.fullName || '',
        phone: profile.phone || '',
        address: profile.address || '',
        city: profile.city || '',
      });
    } catch (error) {
      showMessage('error', 'Profile Error', error.message);
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleChange = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };
  const handleCancelEdit = () => {
    setForm({
      fullName: user?.fullName || '',
      phone: user?.phone || '',
      address: user?.address || '',
      city: user?.city || '',
    });
    setIsEditing(false);
  };


  const handleSave = async () => {
    const fullName = form.fullName.trim();
    const phone = form.phone.trim();
    const address = form.address.trim();
    const city = form.city.trim();

    if (!fullName || !phone || !address || !city) {
      showMessage(
        'warning',
        'Required Information',
        'Please complete your name, phone number, address and city.'
      );
      return;
    }

    if (fullName.length < 3) {
      showMessage(
        'warning',
        'Invalid Name',
        'Full name must contain at least 3 characters.'
      );
      return;
    }

    try {
      setSaving(true);

      const token = await getToken();

      if (!token) {
        throw new Error('Your session has expired. Please log in again.');
      }

      const response = await apiRequest(
        '/api/profile/update',
        'PUT',
        { fullName, phone, address, city },
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Profile update failed.'
        );
      }

      showMessage(
        'success',
        'Profile Updated',
        response.data.message || 'Your administrator profile has been updated.'
      );

      setIsEditing(false);
      await loadProfile();
    } catch (error) {
      showMessage('error', 'Update Failed', error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.multiRemove([
        'token',
        'userToken',
        'authToken',
        'accessToken',
        'user',
        'isProfileComplete',
      ]);

      setLogoutVisible(false);

      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (error) {
      setLogoutVisible(false);
      showMessage('error', 'Logout Failed', error.message);
    }
  };

  const renderField = (label, field, placeholder, icon, multiline = false) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>{label}</Text>

      <View
        style={[
          styles.inputWrapper,
          multiline && styles.multilineWrapper,
        ]}
      >
        <Ionicons
          name={icon}
          size={19}
          color={COLORS.primary}
          style={styles.inputIcon}
        />

        <TextInput
          style={[
            styles.input,
            multiline && styles.multilineInput,
          ]}
          value={form[field]}
          editable={isEditing && !saving}
          onChangeText={(value) => handleChange(field, value)}
          placeholder={placeholder}
          placeholderTextColor="#A49BAE"
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
        />
      </View>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading administrator profile...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>

        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Administrator Profile</Text>
          <Text style={styles.headerSubtitle}>Manage your account information</Text>
        </View>

        <View style={styles.headerIcon}>
          <Ionicons name="person-circle-outline" size={27} color={COLORS.primary} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={38} color={COLORS.primary} />
          </View>

          <Text style={styles.profileName}>
            {user?.fullName || 'Administrator'}
          </Text>

          <Text style={styles.profileEmail}>
            {user?.email || 'Email not available'}
          </Text>

          <View style={styles.roleBadge}>
            <Ionicons name="shield-checkmark" size={14} color={COLORS.primary} />
            <Text style={styles.roleText}>Administrator</Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <View style={styles.sectionIcon}>
              <Ionicons name="person-outline" size={20} color={COLORS.primary} />
            </View>
            <View>
              <Text style={styles.sectionTitle}>Personal Information</Text>
              <Text style={styles.sectionSubtitle}>View and update your details</Text>
            </View>
          </View>

          {renderField('Full Name', 'fullName', 'Enter full name', 'person-outline')}
          {renderField('Phone Number', 'phone', 'Enter phone number', 'call-outline')}
          {renderField('Address', 'address', 'Enter address', 'location-outline', true)}
          {renderField('City', 'city', 'Enter city', 'business-outline')}

          {!isEditing ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => setIsEditing(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="create-outline" size={19} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Edit Profile</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.primaryButton, { flex: 1 }, saving && styles.disabledButton]}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.8}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="save-outline" size={19} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Save Changes</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryButton, { flex: 1, backgroundColor: '#81798A' }]}
                onPress={handleCancelEdit}
                disabled={saving}
                activeOpacity={0.8}
              >
                <Ionicons name="close-outline" size={19} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <View style={styles.sectionIcon}>
              <Ionicons name="lock-closed-outline" size={20} color={COLORS.primary} />
            </View>
            <View>
              <Text style={styles.sectionTitle}>Security & Password</Text>
              <Text style={styles.sectionSubtitle}>Protect your administrator account</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => navigation.navigate('ChangePassword')}
          >
            <View style={styles.actionIcon}>
              <Ionicons name="key-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>Change Password</Text>
              <Text style={styles.actionDescription}>Update your current password</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => navigation.navigate('ForgotPassword')}
          >
            <View style={styles.actionIcon}>
              <Ionicons name="mail-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>Forgot Password</Text>
              <Text style={styles.actionDescription}>Recover access using email or phone OTP</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <View style={styles.sectionIcon}>
              <Ionicons name="settings-outline" size={20} color={COLORS.primary} />
            </View>
            <View>
              <Text style={styles.sectionTitle}>Account Information</Text>
              <Text style={styles.sectionSubtitle}>Protected account details</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email Address</Text>
            <Text style={styles.infoValue}>{user?.email || 'Not available'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Account Role</Text>
            <Text style={styles.infoValue}>{user?.role || 'admin'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Account Status</Text>
            <Text style={styles.infoValue}>
              {user?.accountStatus || 'Not available'}
            </Text>
          </View>

          <View style={styles.protectedNote}>
            <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
            <Text style={styles.protectedNoteText}>
              Email, administrator role and account status are protected and cannot
              be changed from this profile.
            </Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <View style={[styles.sectionIcon, styles.logoutIcon]}>
              <Ionicons name="log-out-outline" size={20} color={COLORS.red} />
            </View>
            <View>
              <Text style={styles.sectionTitle}>Account Session</Text>
              <Text style={styles.sectionSubtitle}>Securely leave your account</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => setLogoutVisible(true)}
          >
            <Ionicons name="log-out-outline" size={19} color={COLORS.red} />
            <Text style={styles.logoutButtonText}>Logout</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footerText}>
          DPDRS | Secure Administrator Profile
        </Text>
      </ScrollView>

      <DPDRSMessage
        visible={message.visible}
        type={message.type}
        title={message.title}
        message={message.text}
        confirmText="OK"
        onConfirm={closeMessage}
      />

      <DPDRSMessage
        visible={logoutVisible}
        type="confirmation"
        title="Confirm Logout"
        message="Are you sure you want to log out of your administrator account?"
        confirmText="Logout"
        cancelText="Cancel"
        showCancel
        onCancel={() => setLogoutVisible(false)}
        onConfirm={handleLogout}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 13,
    color: COLORS.muted,
    fontSize: 13,
  },
  header: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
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
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 35,
    maxWidth: 850,
    width: '100%',
    alignSelf: 'center',
  },
  profileCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    padding: 23,
    marginBottom: 16,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 25,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  profileEmail: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 5,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.light,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 12,
  },
  roleText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    marginLeft: 6,
  },
  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    marginBottom: 15,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 19,
  },
  sectionIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  fieldContainer: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 7,
  },
  inputWrapper: {
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    backgroundColor: '#FFFEFC',
    paddingHorizontal: 12,
  },
  multilineWrapper: {
    minHeight: 85,
    alignItems: 'flex-start',
    paddingTop: 12,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: COLORS.text,
    fontSize: 13,
    paddingVertical: 10,
    outlineStyle: 'none',
  },
  multilineInput: {
    minHeight: 60,
  },
  primaryButton: {
    minHeight: 49,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
    paddingHorizontal: 15,
  },
  disabledButton: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 8,
  },
  actionRow: {
    minHeight: 65,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  actionTextContainer: {
    flex: 1,
  },
  actionTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },
  actionDescription: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  rowDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  infoRow: {
    minHeight: 43,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 9,
  },
  infoLabel: {
    color: COLORS.muted,
    fontSize: 12,
    flex: 1,
  },
  infoValue: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    flex: 1,
  },
  protectedNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.light,
    padding: 12,
    borderRadius: 10,
    marginTop: 14,
  },
  protectedNoteText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 11,
    lineHeight: 17,
    marginLeft: 8,
  },
  logoutIcon: {
    backgroundColor: '#F9ECEB',
  },
  logoutButton: {
    minHeight: 47,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E8C9C7',
    backgroundColor: '#FFF9F8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutButtonText: {
    color: COLORS.red,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 8,
  },
  footerText: {
    textAlign: 'center',
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
    marginBottom: 10,
  },
});

export default AdminProfile;

