
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import AdminUserManagement from './AdminUserManagement';
import AdminDoctorApprovals from './AdminDoctorApprovals';
import AdminDoctorDirectory from './AdminDoctorDirectory';
import AdminAppointments from './AdminAppointments';
import AdminDiseasePredictions from './AdminDiseasePredictions';
import AdminAnalytics from './AdminAnalytics';
import AdminActivityLogs from './AdminActivityLogs';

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

const MENU_ITEMS = [
  { label: 'Overview', icon: 'grid-outline' },
  { label: 'Patients', icon: 'people-outline' },
  { label: 'Doctors', icon: 'medkit-outline' },
  { label: 'Doctor Approvals', icon: 'shield-checkmark-outline' },
  { label: 'Doctor Directory', icon: 'list-outline' },
  { label: 'Appointments', icon: 'calendar-outline' },
  { label: 'Disease Predictions', icon: 'analytics-outline' },
  { label: 'Analytics & Reports', icon: 'bar-chart-outline' },
  { label: 'Activity Logs', icon: 'document-text-outline' },
];

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const value = await AsyncStorage.getItem(key);
    if (value) return value;
  }
  return null;
};

const formatDate = value => {
  if (!value) return 'Date unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleString();
};

const AdminDashboard = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statistics, setStatistics] = useState(null);
  const [recentActivities, setRecentActivities] = useState([]);
  const [activeSection, setActiveSection] = useState('Overview');

  const loadOverview = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);

      setError('');

      const token = await getToken();

      if (!token) {
        navigation.replace('Login');
        return;
      }

      const response = await apiRequest(
        '/api/admin/overview',
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message ||
          'Unable to load Admin Dashboard.'
        );
      }

      setStatistics(response.data.statistics || null);

      setRecentActivities(
        Array.isArray(response.data.recentActivities)
          ? response.data.recentActivities
          : []
      );
    } catch (err) {
      console.error('Admin Overview Error:', err);

      setError(
        err.message || 'Unable to connect to Admin Dashboard.'
      );
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [navigation]);

  useEffect(() => {
    loadOverview(true);
  }, [loadOverview]);

  const refreshDashboard = useCallback(async () => {
    setRefreshing(true);

    try {
      await loadOverview(false);
    } finally {
      setRefreshing(false);
    }
  }, [loadOverview]);

  const users = statistics?.users || {};
  const doctors = statistics?.doctors || {};
  const appointments = statistics?.appointments || {};

  const statCards = [
    {
      title: 'Total Patients',
      section: 'Patients',
      value: users.totalPatients ?? 0,
      icon: 'people-outline',
      color: COLORS.primary,
      background: COLORS.light,
    },
    {
      title: 'Total Doctors',
      section: 'Doctors',
      value: doctors.total ?? 0,
      icon: 'medkit-outline',
      color: COLORS.green,
      background: '#E7F2EC',
    },
    {
      title: 'Pending Approvals',
      section: 'Doctor Approvals',
      value: doctors.pending ?? 0,
      icon: 'time-outline',
      color: COLORS.orange,
      background: '#F6F0E3',
    },
    {
      title: 'Appointments',
      section: 'Appointments',
      value: appointments.total ?? 0,
      icon: 'calendar-outline',
      color: '#657CA9',
      background: '#E9EDF7',
    },
  ];

  const renderSectionTitle = (title, subtitle) => (
    <View style={styles.sectionHeading}>
      <View>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>
          Preparing Admin Dashboard...
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.card}
      />

      <View style={styles.mainLayout}>
        {isDesktop && (
          <View style={styles.sidebar}>
            <View style={styles.brand}>
              <View style={styles.brandIcon}>
                <Ionicons
                  name="medkit"
                  size={25}
                  color="#FFFFFF"
                />
              </View>

              <View>
                <Text style={styles.brandTitle}>DPDRS</Text>
                <Text style={styles.brandSubtitle}>
                  ADMIN PORTAL
                </Text>
              </View>
            </View>

            <Text style={styles.menuHeading}>MAIN MENU</Text>

            {MENU_ITEMS.map((item) => {
  const isActive = activeSection === item.label;
 const isAvailable = [
  'Overview',
  'Patients',
  'Doctors',
  'Doctor Approvals',
  'Doctor Directory',
  'Appointments',
  'Disease Predictions',
  'Analytics & Reports',
  'Activity Logs',
].includes(item.label);

  return (
    <TouchableOpacity
      key={item.label}
      disabled={!isAvailable}
      onPress={() => setActiveSection(item.label)}
      style={[
        styles.menuItem,
        isActive && styles.activeMenuItem,
        !isAvailable && { opacity: 0.45 },
      ]}
    >
      <Ionicons
        name={item.icon}
        size={19}
        color={isActive ? COLORS.primary : COLORS.muted}
      />

      <Text
        style={[
          styles.menuText,
          isActive && styles.activeMenuText,
        ]}
      >
        {item.label}
      </Text>
    </TouchableOpacity>
  );
})}

            <View style={styles.sidebarFooter}>
              <Ionicons
                name="shield-checkmark-outline"
                size={17}
                color={COLORS.green}
              />
              <Text style={styles.sidebarFooterText}>
                Secure Admin Access
              </Text>
            </View>
          </View>
        )}

        <View style={styles.contentArea}>
          <View style={styles.header}>
            <View>
              <Text style={styles.headerSmall}>
                DPDRS ADMIN PORTAL
              </Text>
              <Text style={styles.headerTitle}>
            {activeSection === 'Overview'
                ? 'Dashboard Overview'
                : `${activeSection} Management`}
            </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={refreshDashboard}
                accessibilityLabel="Refresh dashboard"
              >
                <Ionicons
                  name="refresh-outline"
                  size={21}
                  color={COLORS.primary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.adminAvatar}
                onPress={() => navigation.navigate('AdminProfile')}
                accessibilityLabel="Open administrator profile"
                accessibilityRole="button"
                activeOpacity={0.8}
              >
                <Ionicons
                  name="person"
                  size={21}
                  color={COLORS.primary}
                />
              </TouchableOpacity>
            </View>
          </View>

          {!isDesktop && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.mobileMenu}
              contentContainerStyle={styles.mobileMenuContent}
            >
                {MENU_ITEMS.map((item) => {
  const isActive = activeSection === item.label;
      const isAvailable = [
  'Overview',
  'Patients',
  'Doctors',
  'Doctor Approvals',
  'Doctor Directory',
  'Appointments',
  'Disease Predictions',
  'Analytics & Reports',
  'Activity Logs',
].includes(item.label);
  return (
    <TouchableOpacity
      key={item.label}
      disabled={!isAvailable}
      onPress={() => setActiveSection(item.label)}
      style={[
        styles.mobileMenuItem,
        isActive && styles.activeMobileMenuItem,
        !isAvailable && { opacity: 0.45 },
      ]}
    >
      <Text
        style={[
          styles.mobileMenuText,
          isActive && styles.activeMenuText,
        ]}
      >
        {item.label}
      </Text>
    </TouchableOpacity>
  );
})}
            </ScrollView>
          )}
          {activeSection === 'Doctor Approvals' ? (
            <AdminDoctorApprovals
              onBack={() => setActiveSection('Overview')}
            />
          ) : activeSection === 'Doctor Directory' ? (
            <AdminDoctorDirectory
              onBack={() => setActiveSection('Overview')}
            />
          ) : activeSection === 'Appointments' ? (
            <AdminAppointments />
          ) : activeSection === 'Disease Predictions' ? (
            <AdminDiseasePredictions />
          ) : activeSection === 'Analytics & Reports' ? (
            <AdminAnalytics />
          ) : activeSection === 'Activity Logs' ? (
            <AdminActivityLogs />
          ) : activeSection === 'Patients' || activeSection === 'Doctors' ? (
            <AdminUserManagement
              role={activeSection === 'Doctors' ? 'doctor' : 'patient'}
              onBack={() => setActiveSection('Overview')}
            />
          ) :
            activeSection === 'Patients' || activeSection === 'Doctors' ? (
  
            <AdminUserManagement
                role={activeSection === 'Doctors' ? 'doctor' : 'patient'}
                onBack={() => setActiveSection('Overview')}
            />
            ) : (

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
            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color={COLORS.red}
                />
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity onPress={refreshDashboard}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.welcomeCard}>
              <View style={styles.welcomeText}>
                <Text style={styles.welcomeEyebrow}>
                  ADMINISTRATION
                </Text>
                <Text style={styles.welcomeTitle}>
                  Welcome, Administrator
                </Text>
                <Text style={styles.welcomeDescription}>
                  Monitor users, doctor verification and appointment
                  activity across DPDRS.
                </Text>
              </View>

              <View style={styles.welcomeIcon}>
                <Ionicons
                  name="shield-checkmark"
                  size={38}
                  color={COLORS.primary}
                />
              </View>
            </View>

            {renderSectionTitle(
              'System Overview',
              'Live statistics from the DPDRS database'
            )}

            <View style={styles.statsGrid}>
              {statCards.map(card => (
                <TouchableOpacity
                  key={card.title}
                  style={styles.statCard}
                  onPress={() => setActiveSection(card.section)}
                  activeOpacity={0.78}
                >
                  <View style={styles.statTop}>
                    <View
                      style={[
                        styles.statIcon,
                        { backgroundColor: card.background },
                      ]}
                    >
                      <Ionicons
                        name={card.icon}
                        size={21}
                        color={card.color}
                      />
                    </View>
                  </View>

                  <Text style={styles.statNumber}>
                    {card.value}
                  </Text>

                  <Text style={styles.statLabel}>
                    {card.title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {renderSectionTitle(
              'Account Summary',
              'Current account status breakdown'
            )}

            <View style={styles.panel}>
              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Patients')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>
                  Active Accounts
                </Text>
                <Text style={styles.summaryValue}>
                  {users.activeAccounts ?? 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Patients')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>
                  Pending Review Accounts
                </Text>
                <Text style={styles.summaryValue}>
                  {users.pendingReviewAccounts ?? 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Patients')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>
                  Suspended Accounts
                </Text>
                <Text style={[styles.summaryValue, { color: COLORS.red }]}>
                  {users.suspendedAccounts ?? 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Patients')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>
                  Deactivated Accounts
                </Text>
                <Text style={styles.summaryValue}>
                  {users.deactivatedAccounts ?? 0}
                </Text>
              </TouchableOpacity>
            </View>

            {renderSectionTitle(
              'Doctor Verification',
              'Verification status from registered doctor profiles'
            )}

            <View style={styles.panel}>
              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Doctor Approvals')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>Pending</Text>
                <Text style={[styles.summaryValue, { color: COLORS.orange }]}>
                  {doctors.pending ?? 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Doctor Approvals')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>Verified</Text>
                <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                  {doctors.verified ?? 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Doctor Approvals')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>Rejected</Text>
                <Text style={styles.summaryValue}>
                  {doctors.rejected ?? 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.summaryRow}
                onPress={() => setActiveSection('Doctor Approvals')}
                activeOpacity={0.75}
              >
                <Text style={styles.summaryLabel}>Suspended</Text>
                <Text style={[styles.summaryValue, { color: COLORS.red }]}>
                  {doctors.suspended ?? 0}
                </Text>
              </TouchableOpacity>

            </View>

            {renderSectionTitle(
              'Appointment Summary',
              'Current appointment status breakdown'
            )}

            <View style={styles.panel}>
              {[
                ['Pending', appointments.pending, COLORS.orange],
                ['Confirmed', appointments.confirmed, COLORS.green],
                ['Completed', appointments.completed, COLORS.primary],
                ['Cancelled', appointments.cancelled, COLORS.red],
                ['Rejected', appointments.rejected, COLORS.muted],
              ].map(([label, value, color]) => (
              <TouchableOpacity
                key={`appointment-${label}`}
                style={styles.summaryRow}
                onPress={() => setActiveSection('Appointments')}
                activeOpacity={0.75}
                >
                  <Text style={styles.summaryLabel}>{label}</Text>
                  <Text style={[styles.summaryValue, { color }]}>
                    {value ?? 0}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {renderSectionTitle(
              'Recent Activity',
              'Latest recorded system activities'
            )}

            <View style={styles.panel}>
              {recentActivities.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons
                    name="document-text-outline"
                    size={30}
                    color={COLORS.primary}
                  />
                  <Text style={styles.emptyTitle}>
                    No Recent Activity
                  </Text>
                  <Text style={styles.emptyDescription}>
                    Activity records will appear here when actions
                    are recorded in the system.
                  </Text>
                </View>
              ) : (
                recentActivities.map((activity, index) => {
                  const actor =
                    activity.userId?.fullName ||
                    activity.userId?.email ||
                    'System';

                  return (
                    <TouchableOpacity
                      key={activity._id || `${activity.timestamp}-${index}`}
                      style={styles.activityRow}
                      onPress={() => setActiveSection('Activity Logs')}
                      activeOpacity={0.75}
                    >
                      <View style={styles.activityIcon}>
                        <Ionicons
                          name="time-outline"
                          size={18}
                          color={COLORS.primary}
                        />
                      </View>

                      <View style={styles.activityInfo}>
                        <Text style={styles.activityTitle}>
                          {activity.action || 'Activity recorded'}
                        </Text>

                        <Text style={styles.activityMeta}>
                          {actor}
                          {activity.module
                            ? ` â€¢ ${activity.module}`
                            : ''}
                        </Text>

                        <Text style={styles.activityDate}>
                          {formatDate(activity.timestamp)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            <Text style={styles.footerText}>
              DPDRS Admin Portal | Secure System Management
            </Text>
          </ScrollView>
         
        )}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  mainLayout: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 245,
    backgroundColor: COLORS.card,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 25,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 38,
    paddingHorizontal: 5,
  },
  brandIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '900',
  },
  brandSubtitle: {
    color: COLORS.muted,
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 3,
    fontWeight: '800',
  },
  menuHeading: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 12,
    marginLeft: 9,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 11,
    borderRadius: 12,
    marginBottom: 5,
  },
  activeMenuItem: {
    backgroundColor: COLORS.light,
  },
  menuText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  activeMenuText: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  sidebarFooter: {
    marginTop: 'auto',
    marginBottom: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  sidebarFooterText: {
    color: COLORS.muted,
    fontSize: 10,
  },
  contentArea: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    minHeight: 76,
    backgroundColor: COLORS.card,
    paddingHorizontal: 22,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerSmall: {
    color: COLORS.primary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  headerTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '900',
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminAvatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#EDE5F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileMenu: {
    flexGrow: 0,
    backgroundColor: COLORS.card,
  },
  mobileMenuContent: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 7,
  },
  mobileMenuItem: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.background,
  },
  activeMobileMenuItem: {
    backgroundColor: COLORS.light,
  },
  mobileMenuText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
  },
  loader: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 12,
    fontSize: 12,
  },
  errorBanner: {
    backgroundColor: '#F8ECEB',
    padding: 13,
    borderRadius: 12,
    marginBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  errorText: {
    flex: 1,
    color: COLORS.red,
    fontSize: 12,
  },
  retryText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 12,
  },
  welcomeCard: {
    backgroundColor: '#EDE5F4',
    borderRadius: 22,
    padding: 22,
    marginBottom: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  welcomeText: {
    flex: 1,
    paddingRight: 12,
  },
  welcomeEyebrow: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  welcomeTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '900',
    marginTop: 8,
  },
  welcomeDescription: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
    maxWidth: 550,
  },
  welcomeIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {
    marginTop: 9,
    marginBottom: 13,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '900',
  },
  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  statCard: {
    width: '48.5%',
    backgroundColor: COLORS.card,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 12,
  },
  statTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statNumber: {
    color: COLORS.text,
    fontSize: 27,
    fontWeight: '900',
    marginTop: 13,
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  panel: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 17,
    padding: 16,
    marginBottom: 22,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F0ECF2',
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  summaryValue: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '900',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.light,
    borderRadius: 11,
    padding: 11,
    marginTop: 14,
  },
  noticeText: {
    flex: 1,
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 22,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 10,
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 6,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0ECF2',
  },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityInfo: {
    flex: 1,
  },
  activityTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '800',
  },
  activityMeta: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },
  activityDate: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 4,
  },
  footerText: {
    color: COLORS.muted,
    textAlign: 'center',
    fontSize: 10,
    marginTop: 10,
  },
});

export default AdminDashboard;




