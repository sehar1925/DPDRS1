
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
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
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

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const value = await AsyncStorage.getItem(key);
    if (value) return value;
  }
  return null;
};

const getTodayPKT = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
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

const formatStatus = status => {
  if (!status) return 'Pending';

  return status.charAt(0).toUpperCase() + status.slice(1);
};

const getDoctorDisplayName = (user = {}, doctor = {}) => {
  const possibleNames = [
    user.fullName,
    user.name,
    user.profile?.fullName,
    user.profile?.name,
    doctor.fullName,
    doctor.name,
    doctor.user?.fullName,
    doctor.user?.name,
    doctor.userId?.fullName,
    doctor.userId?.name,
    doctor.user?.profile?.fullName,
  ];

  const foundName = possibleNames.find(
    value =>
      typeof value === 'string' &&
      value.trim().length > 0
  );

  if (!foundName) return '';

  return foundName.trim().replace(/^Dr\.?\s*/i, '').trim();
};

const getPatientName = appointment => {
  const patient = appointment?.patient;

  if (typeof patient === 'string') {
    return 'Patient';
  }

  return (
    patient?.fullName ||
    patient?.name ||
    'Patient'
  );
};

const getUniquePatientCount = appointments => {
  const patientIds = new Set();

  appointments.forEach(item => {
    const patient = item?.patient;

    const patientId =
      typeof patient === 'object' && patient !== null
        ? patient._id || patient.id
        : patient;

    if (patientId) {
      patientIds.add(String(patientId));
    }
  });

  return patientIds.size;
};

const formatAppointmentDate = date => {
  if (!date) return 'Date unavailable';

  const parts = String(date).split('-');

  if (parts.length !== 3) return String(date);

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const getStatusColors = status => {
  if (status === 'confirmed' || status === 'completed') {
    return {
      background: '#E7F2EC',
      text: COLORS.green,
    };
  }

  if (
    status === 'rejected' ||
    status === 'cancelled' ||
    status === 'expired'
  ) {
    return {
      background: '#F8ECEB',
      text: COLORS.red,
    };
  }

  return {
    background: '#F6F0E3',
    text: COLORS.orange,
  };
};

const DoctorDashboard = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [doctor, setDoctor] = useState({});
  const [user, setUser] = useState({});
  const [appointments, setAppointments] = useState([]);
  const [followUps, setFollowUps] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [modalVisible, setModalVisible] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  // Profile navigation - existing routes preserved
  const openProfile = useCallback((section = 'profile') => {
    navigation.navigate('DoctorProfile', {
      initialSection: section,
    });
  }, [navigation]);

  // Load doctor profile
  const loadDashboard = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        navigation.replace('Login');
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
          response.data?.message ||
          'Unable to load doctor profile.'
        );
      }

      setUser(response.data.user || {});
      setDoctor(response.data.doctorProfile || {});
    } catch (error) {
      console.error('Doctor Profile Error:', error.message);

      setDashboardError(
        error.message || 'Unable to load your profile.'
      );
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [navigation]);

  // Load complete doctor appointment history
  const loadDoctorAppointments = useCallback(async () => {
    try {
      const token = await getToken();

      if (!token) return;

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

      const appointmentList = response.data.appointments;

      setAppointments(
        Array.isArray(appointmentList)
          ? appointmentList
          : []
      );
    } catch (error) {
      console.error(
        'DOCTOR APPOINTMENTS ERROR:',
        error
      );

      setDashboardError(
        error.message || 'Unable to load appointments.'
      );
    }
  }, []);

  // Load doctor follow-ups
  const loadDoctorFollowUps = useCallback(async () => {
    try {
      const token = await getToken();

      if (!token) return;

      const response = await apiRequest(
        '/api/follow-ups/doctor',
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load follow-ups.'
        );
      }

      setFollowUps(
        Array.isArray(response.data.followUps)
          ? response.data.followUps
          : []
      );
    } catch (error) {
      console.error('DOCTOR FOLLOW-UPS ERROR:', error.message);
    }
  }, []);
  // Load unread notifications
  const loadUnreadNotifications = useCallback(async () => {
    try {
      const token = await getToken();

      if (!token) return;

      const response = await apiRequest(
        '/api/notifications',
        'GET',
        undefined,
        token
      );

      if (!response.ok) return;

      const result = response.data || {};

      const list =
        result.notifications ||
        result.data?.notifications ||
        result.data ||
        [];

      const unread = Array.isArray(list)
        ? list.filter(
            item =>
              item.isRead === false ||
              item.isRead == null
          ).length
        : 0;

      setUnreadNotifications(unread);
    } catch (error) {
      console.error(
        'Doctor Notifications Error:',
        error.message
      );
    }
  }, []);

  // Initial load and reload whenever dashboard gets focus
  useFocusEffect(
    useCallback(() => {
      loadDashboard(true);
      loadDoctorAppointments();
      loadDoctorFollowUps();
      loadUnreadNotifications();
    }, [
      loadDashboard,
      loadDoctorAppointments,
      loadDoctorFollowUps,
      loadUnreadNotifications,
    ])
  );

  // Pull-to-refresh
  const refreshDashboard = useCallback(async () => {
    setRefreshing(true);
    setDashboardError('');

    try {
      await Promise.all([
        loadDashboard(false),
        loadDoctorAppointments(),
        loadDoctorFollowUps(),
        loadUnreadNotifications(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [
    loadDashboard,
    loadDoctorAppointments,
    loadDoctorFollowUps,
    loadUnreadNotifications,
  ]);

  // Notifications navigation
  const openNotifications = () => {
    navigation.navigate('Notifications');
  };

  // Logout confirmation
  const logout = () => {
    setModalVisible(true);
  };

  const closeConfirmation = () => {
    if (actionLoading) return;

    setModalVisible(false);
  };

  // Confirm logout
  const confirmLogout = async () => {
    try {
      setActionLoading(true);

      await AsyncStorage.multiRemove(TOKEN_KEYS);

      setModalVisible(false);

      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (error) {
      setDashboardError(
        error.message || 'Unable to logout.'
      );
    } finally {
      setActionLoading(false);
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
          Preparing your dashboard...
        </Text>
      </View>
    );
  }

  const doctorName = getDoctorDisplayName(user, doctor);

  const specialization =
    doctor.specialization || 'Specialization not added';

  const verificationStatus =
    doctor.verificationStatus || 'pending';

  // Real appointment statistics
  const today = getTodayPKT();

  const todayAppointments = appointments.filter(
    item =>
      String(item.appointmentDate || '').slice(0, 10) === today
  );

  const pendingAppointments = appointments.filter(
    item => item.status === 'pending'
  );

  const confirmedAppointments = appointments.filter(
    item => item.status === 'confirmed'
  );

  const completedAppointments = appointments.filter(
    item => item.status === 'completed'
  );

  // Unique patients, not total bookings
  const totalPatients = getUniquePatientCount(appointments);

  // Follow-up statistics (Pakistan Standard Time)
  const todayFollowUpDate = getTodayPKT();

  const scheduledFollowUps = followUps.filter(
    item => item.status === 'scheduled'
  );

  const upcomingFollowUps = scheduledFollowUps.filter(
    item => item.scheduledDate > todayFollowUpDate
  );

  const dueTodayFollowUps = scheduledFollowUps.filter(
    item => item.scheduledDate === todayFollowUpDate
  );

  const overdueFollowUps = scheduledFollowUps.filter(
    item => item.scheduledDate < todayFollowUpDate
  );

  // Recent activity from actual appointment records
  const recentActivities = [...appointments]
    .sort((a, b) => {
      const first =
        `${a.appointmentDate || ''} ${a.startTime || ''}`;

      const second =
        `${b.appointmentDate || ''} ${b.startTime || ''}`;

      return second.localeCompare(first);
    })
    .slice(0, 4);

  const renderStatCard = (
    label,
    value,
    icon,
    iconColor,
    iconBackground,
    caption
  ) => (
    <View style={styles.statCard}>
      <View style={styles.statTop}>
        <View
          style={[
            styles.statIcon,
            { backgroundColor: iconBackground },
          ]}
        >
          <Ionicons
            name={icon}
            size={21}
            color={iconColor}
          />
        </View>

        <Text style={styles.statSmallLabel}>
          {caption}
        </Text>
      </View>

      <Text style={styles.statNumber}>
        {value}
      </Text>

      <Text style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSmall}>
            DPDRS DOCTOR PORTAL
          </Text>

          <Text style={styles.headerTitle}>
            Dashboard
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={openNotifications}
            accessibilityLabel="Notifications"
          >
            <Ionicons
              name="notifications-outline"
              size={23}
              color={COLORS.text}
            />

            {unreadNotifications > 0 && (
              <View style={styles.notificationBadge}>
                <Text style={styles.notificationBadgeText}>
                  {unreadNotifications > 99
                    ? '99+'
                    : unreadNotifications}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconButton}
            onPress={logout}
            accessibilityLabel="Logout"
          >
            <Ionicons
              name="log-out-outline"
              size={23}
              color={COLORS.text}
            />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshDashboard}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Error message */}
        {dashboardError ? (
          <View style={styles.errorBanner}>
            <Ionicons
              name="alert-circle-outline"
              size={19}
              color={COLORS.red}
            />

            <Text style={styles.errorBannerText}>
              {dashboardError}
            </Text>

            <TouchableOpacity
              onPress={() => setDashboardError('')}
            >
              <Ionicons
                name="close"
                size={19}
                color={COLORS.red}
              />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Welcome and Profile Card */}
        <View style={styles.welcomeCard}>
          <View style={styles.welcomeTop}>
            <View style={styles.welcomeTextContainer}>
              <Text style={styles.welcomeLabel}>
                WELCOME BACK
              </Text>

              <Text style={styles.welcomeName}>
                {doctorName
                  ? `Dr. ${doctorName}`
                  : 'Welcome, Doctor'}
              </Text>

              <Text style={styles.welcomeSpecialization}>
                {specialization}
              </Text>
            </View>

            <View style={styles.welcomeAvatar}>
              <Ionicons
                name="person"
                size={34}
                color={COLORS.primary}
              />
            </View>
          </View>

          <View style={styles.welcomeDivider} />

          <View style={styles.welcomeBottom}>
            <View>
              <Text style={styles.statusCaption}>
                Verification Status
              </Text>

              <Text style={styles.statusValue}>
                {formatStatus(verificationStatus)}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.profileButton}
              onPress={() => openProfile('profile')}
              activeOpacity={0.8}
            >
              <Text style={styles.profileButtonText}>
                My Profile
              </Text>

              <Ionicons
                name="arrow-forward"
                size={16}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>
              Quick Actions
            </Text>

            <Text style={styles.sectionSubtitle}>
              Manage your professional information
            </Text>
          </View>

          <View style={styles.overviewIcon}>
            <Ionicons
              name="grid-outline"
              size={21}
              color={COLORS.primary}
            />
          </View>
        </View>

        <View style={styles.quickActionsCard}>
          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => openProfile('availability')}
            activeOpacity={0.8}
          >
            <View style={styles.quickActionIcon}>
              <Ionicons
                name="calendar-outline"
                size={23}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.quickActionTitle}>
              Availability
            </Text>

            <Text style={styles.quickActionSubtitle}>
              Working hours
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => openProfile('clinic')}
            activeOpacity={0.8}
          >
            <View style={styles.quickActionIcon}>
              <Ionicons
                name="location-outline"
                size={23}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.quickActionTitle}>
              Clinic Details
            </Text>

            <Text style={styles.quickActionSubtitle}>
              Location and address
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => openProfile('consultation')}
            activeOpacity={0.8}
          >
            <View style={styles.quickActionIcon}>
              <Ionicons
                name="videocam-outline"
                size={23}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.quickActionTitle}>
              Consultation
            </Text>

            <Text style={styles.quickActionSubtitle}>
              Consultation settings
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => openProfile('profile')}
            activeOpacity={0.8}
          >
            <View style={styles.quickActionIcon}>
              <Ionicons
                name="person-outline"
                size={23}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.quickActionTitle}>
              My Profile
            </Text>

            <Text style={styles.quickActionSubtitle}>
              Personal information
            </Text>
          </TouchableOpacity>
        </View>

        {/* Today's Overview */}
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>
              Today's Overview
            </Text>

            <Text style={styles.sectionSubtitle}>
              Your practice at a glance
            </Text>
          </View>

          <View style={styles.overviewIcon}>
            <Ionicons
              name="analytics-outline"
              size={21}
              color={COLORS.primary}
            />
          </View>
        </View>

        <View style={styles.statsGrid}>
          {renderStatCard(
            "Today's Appointments",
            todayAppointments.length,
            'calendar-outline',
            COLORS.primary,
            COLORS.light,
            'TODAY'
          )}

          {renderStatCard(
            'Pending Requests',
            pendingAppointments.length,
            'time-outline',
            COLORS.orange,
            '#F6F0E3',
            'NEEDS ACTION'
          )}

          {renderStatCard(
            'Total Patients',
            totalPatients,
            'people-outline',
            '#657CA9',
            '#E9EDF7',
            'UNIQUE PATIENTS'
          )}

          {renderStatCard(
            'Completed Consultations',
            completedAppointments.length,
            'checkmark-done-outline',
            COLORS.green,
            '#E7F2EC',
            'COMPLETED'
          )}
        </View>

        {/* Appointment Overview - Existing section preserved */}
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>
              Appointments
            </Text>

            <Text style={styles.sectionSubtitle}>
              Your patient booking overview
            </Text>
          </View>

          <TouchableOpacity
            onPress={loadDoctorAppointments}
            accessibilityLabel="Refresh appointments"
            style={styles.refreshButton}
          >
            <Ionicons
              name="refresh-outline"
              size={21}
              color={COLORS.primary}
            />
          </TouchableOpacity>
        </View>

        <View
          style={{
            backgroundColor: COLORS.card,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: COLORS.border,
            padding: 18,
            marginBottom: 20,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 18,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View
                style={{
                  width: 43,
                  height: 43,
                  borderRadius: 13,
                  backgroundColor: COLORS.light,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                }}
              >
                <Ionicons
                  name="calendar-outline"
                  size={23}
                  color={COLORS.primary}
                />
              </View>

              <View>
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '800',
                    color: COLORS.text,
                  }}
                >
                  Appointment Management
                </Text>

                <Text
                  style={{
                    fontSize: 12,
                    color: COLORS.muted,
                    marginTop: 3,
                  }}
                >
                  View and manage your bookings
                </Text>
              </View>
            </View>

            <Text
              style={{
                fontSize: 22,
                fontWeight: '800',
                color: COLORS.primary,
              }}
            >
              {appointments.length}
            </Text>
          </View>

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginBottom: 18,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 21, fontWeight: '800', color: COLORS.orange }}>
                {pendingAppointments.length}
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                Pending
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 21, fontWeight: '800', color: COLORS.primary }}>
                {confirmedAppointments.length}
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                Confirmed
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 21, fontWeight: '800', color: COLORS.green }}>
                {completedAppointments.length}
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                Completed
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => navigation.navigate('DoctorAppointments')}
            activeOpacity={0.85}
            style={{
              backgroundColor: COLORS.primary,
              borderRadius: 12,
              paddingVertical: 14,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 14,
                fontWeight: '800',
                marginRight: 9,
              }}
            >
              View All Appointments
            </Text>

            <Ionicons
              name="arrow-forward"
              size={18}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>

        {/* Recent Patient Activity */}
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>
              Recent Patient Activity
            </Text>

            <Text style={styles.sectionSubtitle}>
              Latest updates from your appointments
            </Text>
          </View>

          <View style={styles.overviewIcon}>
            <Ionicons
              name="pulse-outline"
              size={21}
              color={COLORS.primary}
            />
          </View>
        </View>

        <View style={styles.activityCard}>
          {recentActivities.length > 0 ? (
            recentActivities.map((item, index) => {
              const statusColors = getStatusColors(item.status);

              return (
                <View
                  key={item._id || item.id || index}
                  style={[
                    styles.activityItem,
                    index === recentActivities.length - 1 &&
                      styles.activityItemLast,
                  ]}
                >
                  <View style={styles.activityIcon}>
                    <Ionicons
                      name="person-outline"
                      size={19}
                      color={COLORS.primary}
                    />
                  </View>

                  <View style={styles.activityInfo}>
                    <Text style={styles.activityPatient}>
                      {getPatientName(item)}
                    </Text>

                    <Text style={styles.activityDescription}>
                      Appointment update
                    </Text>

                    <Text style={styles.activityDate}>
                      {formatAppointmentDate(item.appointmentDate)}
                      {item.startTime ? `  •  ${item.startTime}` : ''}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.activityStatus,
                      { backgroundColor: statusColors.background },
                    ]}
                  >
                    <Text
                      style={[
                        styles.activityStatusText,
                        { color: statusColors.text },
                      ]}
                    >
                      {formatStatus(item.status)}
                    </Text>
                  </View>
                </View>
              );
            })
          ) : (
            <View style={styles.emptyActivity}>
              <Ionicons
                name="file-tray-outline"
                size={32}
                color={COLORS.muted}
              />

              <Text style={styles.emptyActivityTitle}>
                No Patient Activity Yet
              </Text>

              <Text style={styles.emptyActivityText}>
                Your recent appointment updates will appear here.
              </Text>
            </View>
          )}

          {recentActivities.length > 0 && (
            <TouchableOpacity
              style={styles.activityFooter}
              onPress={() => navigation.navigate('DoctorAppointments')}
            >
              <Text style={styles.activityFooterText}>
                View All Appointments
              </Text>

              <Ionicons
                name="arrow-forward"
                size={16}
                color={COLORS.primary}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Patient Follow-up */}
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>
              Patient Follow-up
            </Text>

            <Text style={styles.sectionSubtitle}>
              Continue patient care after consultations
            </Text>
          </View>

          <View style={styles.overviewIcon}>
            <Ionicons
              name="heart-outline"
              size={21}
              color={COLORS.primary}
            />
          </View>
        </View>

        <View style={styles.followUpCard}>
          <View style={styles.followUpIcon}>
            <Ionicons
              name="clipboard-outline"
              size={27}
              color={COLORS.primary}
            />
          </View>

          <View style={styles.followUpInfo}>
            <Text style={styles.followUpTitle}>
              Follow-up Management
            </Text>

            <Text style={styles.followUpDescription}>
              Monitor patient follow-ups scheduled after completed consultations.
            </Text>

            <View style={styles.followUpStatsRow}>
              <View style={styles.followUpStatItem}>
                <Text style={styles.followUpStatNumber}>
                  {upcomingFollowUps.length}
                </Text>
                <Text style={styles.followUpStatLabel}>Upcoming</Text>
              </View>

              <View style={styles.followUpStatItem}>
                <Text style={[styles.followUpStatNumber, { color: COLORS.orange }]}>
                  {dueTodayFollowUps.length}
                </Text>
                <Text style={styles.followUpStatLabel}>Due Today</Text>
              </View>

              <View style={styles.followUpStatItem}>
                <Text style={[styles.followUpStatNumber, { color: COLORS.red }]}>
                  {overdueFollowUps.length}
                </Text>
                <Text style={styles.followUpStatLabel}>Overdue</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.followUpManageButton}
              onPress={() => navigation.navigate('DoctorFollowUps')}
              activeOpacity={0.85}
            >
              <Text style={styles.followUpManageText}>
                Manage Follow-ups
              </Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            <Text style={styles.followUpNote}>
              Follow-ups are managed separately from new appointments.
            </Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.footerBrand}>
            <View style={styles.footerLogo}>
              <Ionicons
                name="medkit"
                size={21}
                color="#FFFFFF"
              />
            </View>

            <View>
              <Text style={styles.footerTitle}>
                DPDRS
              </Text>

              <Text style={styles.footerSubtitle}>
                Doctor Portal
              </Text>
            </View>
          </View>

          <Text style={styles.footerDescription}>
            Supporting better healthcare through intelligent
            disease prediction and doctor recommendations.
          </Text>

          <View style={styles.footerLinks}>
            <TouchableOpacity
              onPress={() => openProfile('profile')}
            >
              <Text style={styles.footerLink}>
                My Profile
              </Text>
            </TouchableOpacity>

            <View style={styles.footerDot} />

            <TouchableOpacity
              onPress={() => navigation.navigate('DoctorAppointments')}
            >
              <Text style={styles.footerLink}>
                Appointments
              </Text>
            </TouchableOpacity>

            <View style={styles.footerDot} />

            <TouchableOpacity onPress={openNotifications}>
              <Text style={styles.footerLink}>
                Notifications
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footerDivider} />

          <Text style={styles.footerCopyright}>
            © DPDRS 2026. All rights reserved.
          </Text>

          <Text style={styles.footerTagline}>
            Your Health, Our Priority
          </Text>
        </View>
      </ScrollView>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="none"
        onRequestClose={closeConfirmation}
      >
        <Pressable
          style={styles.confirmOverlay}
          onPress={closeConfirmation}
        >
          <Pressable
            style={styles.confirmCard}
            onPress={() => {}}
          >
            <View style={styles.confirmIcon}>
              <Ionicons
                name="log-out-outline"
                size={29}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.confirmTitle}>
              Logout
            </Text>

            <Text style={styles.confirmMessage}>
              Are you sure you want to logout from your doctor account?
            </Text>

            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmCancel}
                onPress={closeConfirmation}
                disabled={actionLoading}
              >
                <Text style={styles.confirmCancelText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmButton}
                onPress={confirmLogout}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator
                    color="#FFFFFF"
                    size="small"
                  />
                ) : (
                  <Text style={styles.confirmButtonText}>
                    Logout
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

  header: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 20,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  headerSmall: {
    fontSize: 10,
    letterSpacing: 1.5,
    color: COLORS.primary,
    fontWeight: '800',
  },

  headerTitle: {
    fontSize: 23,
    color: COLORS.text,
    fontWeight: '800',
    marginTop: 3,
  },

  headerActions: {
    flexDirection: 'row',
    gap: 9,
  },

  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  notificationBadge: {
    position: 'absolute',
    top: -7,
    right: -9,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#C65B5B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },

  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },

  content: {
    padding: 17,
    paddingBottom: 30,
  },

  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },

  loadingText: {
    marginTop: 12,
    color: COLORS.muted,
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

  errorBannerText: {
    flex: 1,
    color: COLORS.red,
    fontSize: 12,
  },

  welcomeCard: {
    backgroundColor: '#EDE5F4',
    borderRadius: 22,
    padding: 20,
    marginBottom: 22,
  },

  welcomeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  welcomeTextContainer: {
    flex: 1,
    paddingRight: 10,
  },

  welcomeLabel: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },

  welcomeName: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '800',
    marginTop: 7,
  },

  welcomeSpecialization: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
  },

  welcomeAvatar: {
    height: 65,
    width: 65,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  welcomeDivider: {
    height: 1,
    backgroundColor: '#DCD0E7',
    marginVertical: 17,
  },

  welcomeBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  statusCaption: {
    color: COLORS.muted,
    fontSize: 11,
  },

  statusValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
    textTransform: 'capitalize',
  },

  profileButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  profileButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },

  // Section headings
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
    marginTop: 7,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },

  sectionSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },

  overviewIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Quick actions
  quickActionsCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  quickAction: {
    width: '48%',
    minHeight: 130,
    backgroundColor: '#FBF9FC',
    borderRadius: 14,
    padding: 13,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
  },

  quickActionIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  quickActionTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '800',
  },

  quickActionSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 5,
    lineHeight: 15,
  },

  // Statistics
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 19,
  },

  statCard: {
    width: '48.2%',
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 14,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#51445D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 7,
    elevation: 2,
  },

  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  statIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  statSmallLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.muted,
    letterSpacing: 0.3,
  },

  statNumber: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '900',
    marginTop: 12,
  },

  statLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },

  refreshButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Recent activity
  activityCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
    paddingTop: 7,
    marginBottom: 21,
  },

  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },

  activityItemLast: {
    borderBottomWidth: 0,
  },

  activityIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  activityInfo: {
    flex: 1,
  },

  activityPatient: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '800',
  },

  activityDescription: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },

  activityDate: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 4,
  },

  activityStatus: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },

  activityStatusText: {
    fontSize: 9,
    fontWeight: '800',
  },

  emptyActivity: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 15,
  },

  emptyActivityTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 10,
  },

  emptyActivityText: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 6,
  },

  activityFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 13,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },

  activityFooterText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
  },

  // Follow-up
  followUpCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 15,
  },

  followUpIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  followUpInfo: {
    flex: 1,
    marginLeft: 13,
  },

  followUpTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },

  followUpDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 6,
  },

  followUpNote: {
    color: COLORS.primary,
    fontSize: 10,
    lineHeight: 15,
    fontWeight: '700',
    marginTop: 8,
  },

  followUpStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 15,
    marginBottom: 13,
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: '#FAF8FC',
    borderRadius: 12,
  },

  followUpStatItem: {
    flex: 1,
    alignItems: 'center',
  },

  followUpStatNumber: {
    color: COLORS.primary,
    fontSize: 19,
    fontWeight: '800',
  },

  followUpStatLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '600',
    marginTop: 3,
    textAlign: 'center',
  },

  followUpManageButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    minHeight: 42,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  followUpManageText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  // Footer
  footer: {
    backgroundColor: '#EDE5F4',
    borderRadius: 18,
    padding: 18,
    marginTop: 7,
    marginBottom: 8,
  },

  footerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  footerLogo: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  footerTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '900',
  },

  footerSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 2,
  },

  footerDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 13,
  },

  footerLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 9,
    marginTop: 15,
  },

  footerLink: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '800',
  },

  footerDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.muted,
  },

  footerDivider: {
    height: 1,
    backgroundColor: '#DCD0E7',
    marginVertical: 13,
  },

  footerCopyright: {
    color: COLORS.muted,
    fontSize: 9,
    textAlign: 'center',
  },

  footerTagline: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 5,
  },

  // Logout modal
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(35, 27, 43, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },

  confirmCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
  },

  confirmIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  confirmTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
  },

  confirmMessage: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 9,
    marginBottom: 22,
  },

  confirmActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },

  confirmCancel: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: COLORS.background,
    borderRadius: 11,
    alignItems: 'center',
  },

  confirmCancelText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 12,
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
    fontWeight: '800',
    fontSize: 12,
  },
});

export default DoctorDashboard;

