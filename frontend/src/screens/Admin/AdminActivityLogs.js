import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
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

const formatDateTime = value => {
  if (!value) return 'Date unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
};

const formatAction = value => {
  if (!value) return 'Activity recorded';

  return String(value)
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, letter => letter.toUpperCase());
};

const getActionColor = action => {
  const value = String(action || '').toLowerCase();

  if (
    value.includes('delete') ||
    value.includes('reject') ||
    value.includes('suspend')
  ) {
    return COLORS.red;
  }

  if (
    value.includes('verify') ||
    value.includes('activate') ||
    value.includes('complete')
  ) {
    return COLORS.green;
  }

  if (
    value.includes('login') ||
    value.includes('logout')
  ) {
    return COLORS.blue;
  }

  return COLORS.primary;
};

const AdminActivityLogs = () => {
  const { width } = useWindowDimensions();
  const isWide = width >= 750;

  const [activityLogs, setActivityLogs] = useState([]);
  const [modules, setModules] = useState([]);
  const [totalActivities, setTotalActivities] = useState(0);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [selectedModule, setSelectedModule] = useState('all');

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

  const loadActivityLogs = useCallback(async (
    page = 1,
    showLoader = true
  ) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        throw new Error('Admin session expired. Please login again.');
      }

      const query = [
        `page=${page}`,
        'limit=10',
        `search=${encodeURIComponent(activeSearch)}`,
        `module=${encodeURIComponent(selectedModule)}`,
      ].join('&');

      const response = await apiRequest(
        `/api/admin/activity-logs?${query}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message ||
          'Unable to load Activity Logs.'
        );
      }

      setActivityLogs(
        Array.isArray(response.data.activityLogs)
          ? response.data.activityLogs
          : []
      );

      setModules(
        Array.isArray(response.data.modules)
          ? response.data.modules
          : []
      );

      setTotalActivities(
        response.data.statistics?.totalActivities ?? 0
      );

      setPagination(
        response.data.pagination || {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 0,
        }
      );
    } catch (error) {
      showMessage(
        error.message || 'Unable to retrieve activity records.',
        'Activity Logs Error'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeSearch, selectedModule]);

  useEffect(() => {
    loadActivityLogs(1, true);
  }, [loadActivityLogs]);

  const refreshLogs = async () => {
    setRefreshing(true);
    await loadActivityLogs(pagination.page, false);
  };

  const applySearch = () => {
    setActiveSearch(searchInput.trim());
  };

  const changeModule = value => {
    setSelectedModule(value);
  };

  const changePage = page => {
    if (
      page < 1 ||
      page > pagination.totalPages ||
      page === pagination.page
    ) {
      return;
    }

    loadActivityLogs(page, true);
  };

  const renderSummaryCard = (
    title,
    value,
    icon,
    color,
    background
  ) => (
    <View
      style={[
        styles.summaryCard,
        isWide && styles.summaryCardWide,
      ]}
    >
      <View style={styles.summaryTop}>
        <View style={[
          styles.summaryIcon,
          { backgroundColor: background },
        ]}>
          <Ionicons name={icon} size={21} color={color} />
        </View>
        <Ionicons
          name="shield-checkmark-outline"
          size={17}
          color={COLORS.muted}
        />
      </View>

      <Text style={styles.summaryValue}>
        {Number(value || 0).toLocaleString()}
      </Text>

      <Text style={styles.summaryLabel}>{title}</Text>
    </View>
  );

  const renderActivityCard = (item, index) => {
    const user = item.userId || {};
    const actionColor = getActionColor(item.action);

    return (
      <View
        key={item._id || `${item.timestamp}-${index}`}
        style={styles.activityCard}
      >
        <View style={styles.activityTop}>
          <View style={styles.activityIcon}>
            <Ionicons
              name="document-text-outline"
              size={19}
              color={COLORS.primary}
            />
          </View>

          <View style={styles.activityMain}>
            <Text style={styles.activityAction}>
              {formatAction(item.action)}
            </Text>

            <Text style={styles.activityModule}>
              {item.module || 'General'}
            </Text>
          </View>

          <View style={[
            styles.actionBadge,
            { backgroundColor: `${actionColor}18` },
          ]}>
            <View style={[
              styles.actionDot,
              { backgroundColor: actionColor },
            ]} />
            <Text style={[
              styles.actionBadgeText,
              { color: actionColor },
            ]}>
              Activity
            </Text>
          </View>
        </View>

        <View style={styles.activityDivider} />

        <View style={styles.detailRow}>
          <Ionicons
            name="person-outline"
            size={16}
            color={COLORS.muted}
          />
          <View style={styles.detailTextWrap}>
            <Text style={styles.detailLabel}>Performed by</Text>
            <Text style={styles.detailValue}>
              {user.fullName || 'User unavailable'}
            </Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Ionicons
            name="mail-outline"
            size={16}
            color={COLORS.muted}
          />
          <View style={styles.detailTextWrap}>
            <Text style={styles.detailLabel}>Email</Text>
            <Text style={styles.detailValue}>
              {user.email || 'Not available'}
            </Text>
          </View>
        </View>

        <View style={styles.activityFooter}>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>
              {user.role || 'Unknown role'}
            </Text>
          </View>

          <View style={styles.dateWrap}>
            <Ionicons
              name="time-outline"
              size={14}
              color={COLORS.muted}
            />
            <Text style={styles.dateText}>
              {formatDateTime(item.timestamp)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  if (loading && activityLogs.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>
          Loading Activity Logs...
        </Text>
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
            onRefresh={refreshLogs}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.heading}>
          <View style={styles.headingIcon}>
            <Ionicons
              name="document-text-outline"
              size={24}
              color={COLORS.primary}
            />
          </View>

          <View style={styles.headingText}>
            <Text style={styles.pageTitle}>Activity Logs</Text>
            <Text style={styles.pageSubtitle}>
              Review recorded activities across the DPDRS platform
            </Text>
          </View>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={refreshLogs}
          >
            <Ionicons
              name="refresh-outline"
              size={20}
              color={COLORS.primary}
            />
          </TouchableOpacity>
        </View>

        <View style={[
          styles.summaryGrid,
          isWide && styles.summaryGridWide,
        ]}>
          {renderSummaryCard(
            'Total Activities',
            totalActivities,
            'document-text-outline',
            COLORS.primary,
            COLORS.light
          )}

          {renderSummaryCard(
            'Available Modules',
            modules.length,
            'layers-outline',
            COLORS.green,
            '#E7F2EC'
          )}
        </View>

        <View style={styles.filterCard}>
          <Text style={styles.sectionTitle}>Search Activities</Text>
          <Text style={styles.sectionSubtitle}>
            Search by user name, email, action or module
          </Text>

          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <Ionicons
                name="search-outline"
                size={19}
                color={COLORS.muted}
              />

              <TextInput
                style={styles.searchInput}
                placeholder="Search activity records..."
                placeholderTextColor={COLORS.muted}
                value={searchInput}
                onChangeText={setSearchInput}
                onSubmitEditing={applySearch}
                returnKeyType="search"
              />

              {searchInput.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchInput('');
                    setActiveSearch('');
                  }}
                >
                  <Ionicons
                    name="close-circle"
                    size={19}
                    color={COLORS.muted}
                  />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={styles.searchButton}
              onPress={applySearch}
            >
              <Ionicons
                name="search"
                size={17}
                color="#FFFFFF"
              />
              <Text style={styles.searchButtonText}>Search</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.filterLabel}>Filter by module</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.moduleFilters}
          >
            {['all', ...modules].map(value => {
              const active = selectedModule === value;

              return (
                <TouchableOpacity
                  key={value}
                  style={[
                    styles.moduleChip,
                    active && styles.moduleChipActive,
                  ]}
                  onPress={() => changeModule(value)}
                >
                  <Text style={[
                    styles.moduleChipText,
                    active && styles.moduleChipTextActive,
                  ]}>
                    {value === 'all' ? 'All Modules' : value}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.listHeading}>
          <View>
            <Text style={styles.sectionTitle}>Recorded Activities</Text>
            <Text style={styles.sectionSubtitle}>
              Latest activity records appear first
            </Text>
          </View>

          <Text style={styles.recordCount}>
            {pagination.total} records
          </Text>
        </View>

        {loading ? (
          <View style={styles.inlineLoader}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.loadingText}>Updating records...</Text>
          </View>
        ) : activityLogs.length > 0 ? (
          activityLogs.map(renderActivityCard)
        ) : (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="file-tray-outline"
                size={31}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.emptyTitle}>No Activities Found</Text>
            <Text style={styles.emptyDescription}>
              No activity records match the selected search or module filter.
            </Text>

            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => {
                setSearchInput('');
                setActiveSearch('');
                setSelectedModule('all');
              }}
            >
              <Text style={styles.clearButtonText}>Clear Filters</Text>
            </TouchableOpacity>
          </View>
        )}

        {pagination.totalPages > 1 && (
          <View style={styles.pagination}>
            <TouchableOpacity
              style={[
                styles.pageButton,
                pagination.page <= 1 && styles.disabledButton,
              ]}
              disabled={pagination.page <= 1}
              onPress={() => changePage(pagination.page - 1)}
            >
              <Ionicons
                name="chevron-back"
                size={17}
                color={pagination.page <= 1 ? COLORS.muted : COLORS.primary}
              />
              <Text style={styles.pageButtonText}>Previous</Text>
            </TouchableOpacity>

            <Text style={styles.pageInfo}>
              Page {pagination.page} of {pagination.totalPages}
            </Text>

            <TouchableOpacity
              style={[
                styles.pageButton,
                pagination.page >= pagination.totalPages &&
                  styles.disabledButton,
              ]}
              disabled={pagination.page >= pagination.totalPages}
              onPress={() => changePage(pagination.page + 1)}
            >
              <Text style={styles.pageButtonText}>Next</Text>
              <Ionicons
                name="chevron-forward"
                size={17}
                color={
                  pagination.page >= pagination.totalPages
                    ? COLORS.muted
                    : COLORS.primary
                }
              />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.footerNote}>
          <Ionicons
            name="lock-closed-outline"
            size={15}
            color={COLORS.green}
          />
          <Text style={styles.footerNoteText}>
            Activity records are read-only and available to authorized administrators.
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
    paddingBottom: 35,
  },
  centerContainer: {
    flex: 1,
    minHeight: 300,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 10,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 21,
    gap: 12,
  },
  headingIcon: {
    width: 47,
    height: 47,
    borderRadius: 13,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headingText: {
    flex: 1,
  },
  pageTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.text,
  },
  pageSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
  refreshButton: {
    width: 41,
    height: 41,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 19,
  },
  summaryGridWide: {
    maxWidth: 650,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
  },
  summaryCardWide: {
    minWidth: 180,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryValue: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '800',
    marginTop: 15,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  filterCard: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 17,
    marginBottom: 23,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
    lineHeight: 17,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 17,
  },
  searchInputWrap: {
    flex: 1,
    minWidth: 0,
    height: 45,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FCFBFD',
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: COLORS.text,
    fontSize: 12,
    paddingVertical: 8,
  },
  searchButton: {
    minHeight: 45,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  filterLabel: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 19,
    marginBottom: 10,
  },
  moduleFilters: {
    gap: 8,
    paddingRight: 5,
  },
  moduleChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  moduleChipActive: {
    backgroundColor: COLORS.light,
    borderColor: COLORS.primary,
  },
  moduleChipText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  moduleChipTextActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  listHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 13,
    gap: 10,
  },
  recordCount: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  activityCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
  },
  activityTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  activityIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityMain: {
    flex: 1,
    minWidth: 0,
  },
  activityAction: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 19,
  },
  activityModule: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },
  actionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 20,
  },
  actionDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
  },
  actionBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  activityDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 13,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: 10,
  },
  detailTextWrap: {
    flex: 1,
  },
  detailLabel: {
    color: COLORS.muted,
    fontSize: 10,
  },
  detailValue: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  activityFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
    marginTop: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 9,
  },
  roleBadge: {
    backgroundColor: '#F1EFF4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  roleText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  dateWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dateText: {
    color: COLORS.muted,
    fontSize: 10,
  },
  inlineLoader: {
    alignItems: 'center',
    padding: 25,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 25,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 59,
    height: 59,
    borderRadius: 30,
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
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 7,
  },
  clearButton: {
    marginTop: 16,
    backgroundColor: COLORS.light,
    borderRadius: 9,
    paddingHorizontal: 17,
    paddingVertical: 10,
  },
  clearButtonText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 12,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
    gap: 8,
  },
  pageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  disabledButton: {
    opacity: 0.45,
  },
  pageButtonText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  pageInfo: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#EAF2EC',
    borderRadius: 11,
    padding: 13,
    marginTop: 7,
  },
  footerNoteText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 10,
    lineHeight: 16,
  },
});

export default AdminActivityLogs;
