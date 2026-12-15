
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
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
  blue: '#6486B5',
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

const STAT_CARDS = [
  {
    key: 'totalPatients',
    label: 'Total Patients',
    icon: 'people-outline',
    color: COLORS.primary,
  },
  {
    key: 'totalDoctors',
    label: 'Registered Doctors',
    icon: 'medkit-outline',
    color: COLORS.green,
  },
  {
    key: 'totalAppointments',
    label: 'Appointments',
    icon: 'calendar-outline',
    color: COLORS.blue,
  },
  {
    key: 'totalPredictions',
    label: 'Disease Predictions',
    icon: 'analytics-outline',
    color: COLORS.orange,
  },
];

const APPOINTMENT_STATUSES = [
  { key: 'pending', label: 'Pending', color: COLORS.orange },
  { key: 'confirmed', label: 'Confirmed', color: COLORS.blue },
  { key: 'completed', label: 'Completed', color: COLORS.green },
  { key: 'cancelled', label: 'Cancelled', color: COLORS.red },
  { key: 'rejected', label: 'Rejected', color: COLORS.muted },
];

const DOCTOR_STATUSES = [
  { key: 'verified', label: 'Verified', color: COLORS.green },
  { key: 'pending', label: 'Pending', color: COLORS.orange },
  { key: 'rejected', label: 'Rejected', color: COLORS.red },
  { key: 'suspended', label: 'Suspended', color: COLORS.muted },
];

const AdminAnalytics = () => {
  const { width } = useWindowDimensions();
  const isWide = width >= 750;

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  const loadAnalytics = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        throw new Error('Admin session expired. Please login again.');
      }

      const response = await apiRequest(
        '/api/admin/analytics',
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load analytics.'
        );
      }

      setAnalytics(response.data);
    } catch (error) {
      showMessage(
        error.message || 'Unable to retrieve analytics.',
        'Loading Failed'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(true);
  }, [loadAnalytics]);

  const refreshAnalytics = async () => {
    setRefreshing(true);
    await loadAnalytics(false);
  };

  const getPercentage = (value, total) => {
    if (!total || total <= 0) return 0;
    return Math.min(100, (value / total) * 100);
  };

  const renderStatCard = (item) => {
    const value = analytics?.overview?.[item.key] ?? 0;

    return (
      <View
        key={item.key}
        style={[
          styles.statCard,
          isWide && styles.statCardWide,
        ]}
      >
        <View style={styles.statCardTop}>
          <View
            style={[
              styles.statIcon,
              { backgroundColor: `${item.color}18` },
            ]}
          >
            <Ionicons
              name={item.icon}
              size={22}
              color={item.color}
            />
          </View>
          <Ionicons
            name="trending-up-outline"
            size={18}
            color={COLORS.muted}
          />
        </View>

        <Text style={styles.statValue}>
          {Number(value).toLocaleString()}
        </Text>

        <Text style={styles.statLabel}>{item.label}</Text>
      </View>
    );
  };

  const renderBreakdown = (title, items, data) => {
    const total = items.reduce(
      (sum, item) => sum + Number(data?.[item.key] || 0),
      0
    );

    return (
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>{title}</Text>

        {items.map((item) => {
          const value = Number(data?.[item.key] || 0);
          const percentage = getPercentage(value, total);

          return (
            <View key={item.key} style={styles.breakdownItem}>
              <View style={styles.breakdownHeader}>
                <View style={styles.breakdownLabelWrap}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: item.color },
                    ]}
                  />
                  <Text style={styles.breakdownLabel}>
                    {item.label}
                  </Text>
                </View>

                <Text style={styles.breakdownValue}>
                  {value.toLocaleString()}
                </Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${percentage}%`,
                      backgroundColor: item.color,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}

        <View style={styles.breakdownFooter}>
          <Text style={styles.footerLabel}>Total</Text>
          <Text style={styles.footerValue}>
            {total.toLocaleString()}
          </Text>
        </View>
      </View>
    );
  };

  const renderMonthlyTrends = () => {
    const trends = analytics?.monthlyTrends || [];

    const series = [
      {
        key: 'patients',
        label: 'Patients',
        color: COLORS.primary,
      },
      {
        key: 'appointments',
        label: 'Appointments',
        color: COLORS.blue,
      },
      {
        key: 'predictions',
        label: 'Predictions',
        color: COLORS.green,
      },
    ];

    const maximum = Math.max(
      1,
      ...trends.flatMap((month) =>
        series.map((item) => Number(month[item.key] || 0))
      )
    );

    return (
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>
          Monthly Activity Trends
        </Text>
        <Text style={styles.sectionSubtitle}>
          Last six months
        </Text>

        <View style={styles.chartLegend}>
          {series.map((item) => (
            <View key={item.key} style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: item.color },
                ]}
              />
              <Text style={styles.legendText}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>

        {trends.length === 0 ? (
          <Text style={styles.emptyText}>
            No monthly trend data available.
          </Text>
        ) : (
          trends.map((month, index) => (
            <View
              key={`${month.year}-${month.month}-${index}`}
              style={styles.monthRow}
            >
              <Text style={styles.monthLabel}>
                {month.month} {month.year}
              </Text>

              <View style={styles.monthBars}>
                {series.map((item) => {
                  const value = Number(month[item.key] || 0);
                  const barWidth = (value / maximum) * 100;

                  return (
                    <View
                      key={item.key}
                      style={styles.monthSeriesRow}
                    >
                      <View style={styles.monthBarTrack}>
                        <View
                          style={[
                            styles.monthBarFill,
                            {
                              width: `${barWidth}%`,
                              backgroundColor: item.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.monthBarValue}>
                        {value}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        )}

        <Text style={styles.smallNote}>
          Bar lengths use a shared scale across the three categories.
        </Text>
      </View>
    );
  };

  if (loading && !analytics) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator
          size="large"
          color={COLORS.primary}
        />
        <Text style={styles.loadingText}>
          Loading analytics...
        </Text>
      </View>
    );
  }

  if (!analytics) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons
          name="analytics-outline"
          size={42}
          color={COLORS.muted}
        />
        <Text style={styles.errorTitle}>
          Analytics unavailable
        </Text>
        <Text style={styles.errorText}>
          Unable to retrieve analytics from the server.
        </Text>

        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => loadAnalytics(true)}
        >
          <Text style={styles.retryButtonText}>
            Try Again
          </Text>
        </TouchableOpacity>

        {messageDialog && (
          <DPDRSMessage
            visible={messageDialog.visible}
            title={messageDialog.title}
            message={messageDialog.message}
            type={messageDialog.type}
            onClose={() => setMessageDialog(null)}
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshAnalytics}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.pageHeader}>
          <View>
            <Text style={styles.pageTitle}>
              Analytics & Reports
            </Text>
            <Text style={styles.pageSubtitle}>
              Real-time overview of DPDRS system activity
            </Text>
          </View>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={refreshAnalytics}
            disabled={refreshing}
          >
            <Ionicons
              name="refresh-outline"
              size={19}
              color={COLORS.primary}
            />
            <Text style={styles.refreshText}>Refresh</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.groupTitle}>
          System Overview
        </Text>

        <View style={styles.statsGrid}>
          {STAT_CARDS.map(renderStatCard)}
        </View>

        <Text style={styles.groupTitle}>
          Appointment Reports
        </Text>

        <View style={styles.sectionGrid}>
          {renderBreakdown(
            'Appointment Status',
            APPOINTMENT_STATUSES,
            analytics.appointments
          )}

        </View>

        <Text style={styles.groupTitle}>
          Doctor Reports
        </Text>

        <View style={styles.sectionGrid}>
          {renderBreakdown(
            'Doctor Verification Status',
            DOCTOR_STATUSES,
            analytics.doctors
          )}
        </View>

        <Text style={styles.groupTitle}>
          Monthly Reports
        </Text>

        {renderMonthlyTrends()}

        <View style={styles.disclaimerCard}>
          <Ionicons
            name="information-circle-outline"
            size={19}
            color={COLORS.primary}
          />
          <Text style={styles.disclaimerText}>
            Reports are generated from records currently stored in
            the DPDRS database. Disease prediction counts represent
            recorded experimental predictions, not confirmed diagnoses.
          </Text>
        </View>
      </ScrollView>

      {messageDialog && (
        <DPDRSMessage
          visible={messageDialog.visible}
          title={messageDialog.title}
          message={messageDialog.message}
          type={messageDialog.type}
          onClose={() => setMessageDialog(null)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    minHeight: 350,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: 24,
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 12,
    fontSize: 14,
  },
  errorTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '700',
    marginTop: 12,
  },
  errorText: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 7,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 18,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 25,
  },
  pageTitle: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800',
  },
  pageSubtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.light,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  refreshText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  groupTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 13,
    marginTop: 7,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 135,
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 2,
  },
  statCardWide: {
    width: '23%',
    minWidth: 145,
  },
  statCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 17,
  },
  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statValue: {
    color: COLORS.text,
    fontSize: 27,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
  },
  sectionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 15,
    marginBottom: 22,
  },
  sectionCard: {
    flex: 1,
    minWidth: 260,
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    marginBottom: 20,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 7,
  },
  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginBottom: 17,
  },
  breakdownItem: {
    marginTop: 17,
  },
  breakdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  breakdownLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  breakdownLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
  },
  breakdownValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },
  progressTrack: {
    height: 9,
    width: '100%',
    backgroundColor: COLORS.light,
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: 5,
  },
  progressFill: {
    height: '100%',
    borderRadius: 10,
  },
  breakdownFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 19,
    paddingTop: 13,
  },
  footerLabel: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  footerValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  smallNote: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 12,
  },
  chartLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 12,
    marginBottom: 22,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  legendText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  monthRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 14,
  },
  monthLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 10,
  },
  monthBars: {
    gap: 8,
  },
  monthSeriesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  monthBarTrack: {
    flex: 1,
    height: 9,
    backgroundColor: COLORS.light,
    borderRadius: 8,
    overflow: 'hidden',
  },
  monthBarFill: {
    height: '100%',
    borderRadius: 8,
  },
  monthBarValue: {
    width: 34,
    textAlign: 'right',
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    paddingVertical: 20,
  },
  disclaimerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.light,
    borderRadius: 12,
    padding: 14,
    marginTop: 3,
  },
  disclaimerText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 11,
    lineHeight: 17,
  },
});

export default AdminAnalytics;
