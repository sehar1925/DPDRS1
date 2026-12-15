
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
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

const getToken = async () => {
  for (const key of TOKEN_KEYS) {
    const value = await AsyncStorage.getItem(key);
    if (value) return value;
  }
  return null;
};

const formatDate = (date) => {
  if (!date) return 'Date unavailable';

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return String(date);

  return parsed.toLocaleString();
};

const displayValue = (value) => {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }

  return String(value);
};

const formatLabel = (value) => {
  if (!value) return 'Not available';

  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const AdminDiseasePredictions = () => {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    totalPredictions: 0,
    currentPage: 1,
    totalPages: 0,
    pageSize: 10,
  });

  const [selectedPrediction, setSelectedPrediction] = useState(null);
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

  const loadPredictions = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();

      if (!token) {
        throw new Error('Admin session expired. Please login again.');
      }

      const params = new URLSearchParams({
        search: search.trim(),
        page: String(page),
        limit: '10',
      });

      const response = await apiRequest(
        `/api/admin/predictions?${params.toString()}`,
        'GET',
        undefined,
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(
          response.data?.message || 'Unable to load disease predictions.'
        );
      }

      setPredictions(
        Array.isArray(response.data.predictions)
          ? response.data.predictions
          : []
      );

      setPagination(
        response.data.pagination || {
          totalPredictions: 0,
          currentPage: 1,
          totalPages: 0,
          pageSize: 10,
        }
      );
    } catch (error) {
      showMessage(
        error.message || 'Unable to retrieve disease predictions.',
        'Loading Failed'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, page]);

  useEffect(() => {
    loadPredictions(true);
  }, [loadPredictions]);

  const refreshPredictions = async () => {
    setRefreshing(true);
    await loadPredictions(false);
  };

  const changeSearch = (value) => {
    setSearch(value);
    setPage(1);
  };

  const getUrgencyStyle = (status) => {
    switch (String(status || '').toLowerCase()) {
      case 'emergency':
        return styles.emergencyBadge;
      case 'prompt_medical_review':
        return styles.promptBadge;
      case 'medical_review_recommended':
        return styles.reviewBadge;
      case 'routine_doctor_consultation':
        return styles.routineBadge;
      default:
        return styles.unknownBadge;
    }
  };

  const renderList = (items) => {
    if (!Array.isArray(items) || items.length === 0) {
      return <Text style={styles.mutedText}>None recorded</Text>;
    }

    return items.map((item, index) => (
      <View key={`${String(item)}-${index}`} style={styles.listItem}>
        <View style={styles.bullet} />
        <Text style={styles.listItemText}>{String(item)}</Text>
      </View>
    ));
  };

  const renderPredictionCard = (prediction) => {
    const patient = prediction.patient || {};
    const results = Array.isArray(prediction.results)
      ? prediction.results
      : [];
    const urgency = prediction.urgencyAssessment || {};

    return (
      <View key={prediction._id} style={styles.predictionCard}>
        <View style={styles.cardTop}>
          <View style={styles.avatar}>
            <Ionicons
              name="analytics-outline"
              size={23}
              color={COLORS.primary}
            />
          </View>

          <View style={styles.identity}>
            <Text style={styles.patientName}>
              {patient.fullName || 'Patient unavailable'}
            </Text>

            <Text style={styles.patientEmail}>
              {patient.email || 'Email unavailable'}
            </Text>

            <Text style={styles.patientPhone}>
              {patient.phone || 'Phone unavailable'}
            </Text>
          </View>

          <View style={styles.recordIcon}>
            <Ionicons
              name="document-text-outline"
              size={19}
              color={COLORS.primary}
            />
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.section}>
          <Text style={styles.infoLabel}>Reported Symptoms</Text>
          <View style={styles.chipContainer}>
            {(prediction.symptoms || []).length > 0 ? (
              prediction.symptoms.map((symptom, index) => (
                <View key={`${symptom}-${index}`} style={styles.symptomChip}>
                  <Text style={styles.symptomChipText}>
                    {formatLabel(symptom)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.mutedText}>No symptoms recorded</Text>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.infoLabel}>Predicted Diseases</Text>

          {results.length > 0 ? (
            results.slice(0, 3).map((result, index) => (
              <View key={`${result.disease}-${index}`} style={styles.resultRow}>
                <View style={styles.resultRank}>
                  <Text style={styles.resultRankText}>{index + 1}</Text>
                </View>

                <View style={styles.resultInfo}>
                  <Text style={styles.resultDisease}>
                    {formatLabel(result.disease)}
                  </Text>
                  <Text style={styles.resultScore}>
                    Relative model score: {displayValue(result.modelScore)}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.mutedText}>No results available</Text>
          )}
        </View>

        <View style={styles.urgencySection}>
          <View style={styles.urgencyHeading}>
            <Ionicons
              name="alert-circle-outline"
              size={17}
              color={COLORS.primary}
            />
            <Text style={styles.infoLabel}>Urgency Assessment</Text>
          </View>

          <View style={[
            styles.urgencyBadge,
            getUrgencyStyle(urgency.status),
          ]}>
            <Text style={styles.urgencyText}>
              {displayValue(urgency.level || formatLabel(urgency.status))}
            </Text>
          </View>
        </View>

        <Text style={styles.dateText}>
          Recorded: {formatDate(prediction.createdAt)}
        </Text>

        <TouchableOpacity
          style={styles.detailsButton}
          onPress={() => setSelectedPrediction(prediction)}
        >
          <Ionicons
            name="eye-outline"
            size={17}
            color="#FFFFFF"
          />
          <Text style={styles.detailsButtonText}>View Full Details</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderDetailModal = () => {
    if (!selectedPrediction) return null;

    const prediction = selectedPrediction;
    const patient = prediction.patient || {};
    const severity = prediction.severityDetails || {};
    const urgency = prediction.urgencyAssessment || {};
    const results = Array.isArray(prediction.results)
      ? prediction.results
      : [];

    return (
      <Modal
        visible={!!selectedPrediction}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPrediction(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeadingText}>
                <Text style={styles.modalTitle}>Prediction Details</Text>
                <Text style={styles.modalSubtitle}>
                  Complete saved patient prediction record
                </Text>
              </View>

              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setSelectedPrediction(null)}
              >
                <Ionicons
                  name="close"
                  size={22}
                  color={COLORS.text}
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalContent}
            >
              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>Patient Information</Text>

                <Text style={styles.detailLabel}>Name</Text>
                <Text style={styles.detailValue}>
                  {displayValue(patient.fullName)}
                </Text>

                <Text style={styles.detailLabel}>Email</Text>
                <Text style={styles.detailValue}>
                  {displayValue(patient.email)}
                </Text>

                <Text style={styles.detailLabel}>Phone</Text>
                <Text style={styles.detailValue}>
                  {displayValue(patient.phone)}
                </Text>

                <Text style={styles.detailLabel}>Prediction Date</Text>
                <Text style={styles.detailValue}>
                  {formatDate(prediction.createdAt)}
                </Text>
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>Symptoms</Text>

                <Text style={styles.detailLabel}>Present Symptoms</Text>
                {renderList(prediction.symptoms)}

                <Text style={styles.detailLabel}>Absent Symptoms</Text>
                {renderList(prediction.absentSymptoms)}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>Severity Details</Text>

                <Text style={styles.detailLabel}>Symptom Duration</Text>
                <Text style={styles.detailValue}>
                  {displayValue(severity.symptomDuration)}
                </Text>

                <Text style={styles.detailLabel}>Severity Level</Text>
                <Text style={styles.detailValue}>
                  {displayValue(severity.symptomSeverity)}
                </Text>

                <Text style={styles.detailLabel}>Symptoms Worsening</Text>
                <Text style={styles.detailValue}>
                  {displayValue(severity.symptomWorsening)}
                </Text>

                <Text style={styles.detailLabel}>Emergency Warning Status</Text>
                <Text style={styles.detailValue}>
                  {displayValue(severity.emergencyWarningStatus)}
                </Text>

                <Text style={styles.detailLabel}>Reported Warning Signs</Text>
                {renderList(severity.emergencyWarningSigns)}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>Urgency Assessment</Text>

                <View style={[
                  styles.urgencyBadge,
                  getUrgencyStyle(urgency.status),
                ]}>
                  <Text style={styles.urgencyText}>
                    {displayValue(urgency.level || formatLabel(urgency.status))}
                  </Text>
                </View>

                <Text style={styles.detailLabel}>Status</Text>
                <Text style={styles.detailValue}>
                  {formatLabel(urgency.status)}
                </Text>

                <Text style={styles.detailLabel}>Assessment Message</Text>
                <Text style={styles.descriptionText}>
                  {displayValue(urgency.message)}
                </Text>

                <Text style={styles.detailLabel}>Warning Signs</Text>
                {renderList(urgency.warningSigns)}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>
                  Predicted Diseases
                </Text>

                {results.length > 0 ? (
                  results.map((result, index) => (
                    <View key={`${result.disease}-${index}`} style={styles.diseaseDetail}>
                      <Text style={styles.resultDisease}>
                        {index + 1}. {formatLabel(result.disease)}
                      </Text>

                      <Text style={styles.resultScore}>
                        Relative model score: {displayValue(result.modelScore)}
                      </Text>

                      <Text style={styles.detailLabel}>Matched Symptoms</Text>
                      <Text style={styles.detailValue}>
                        {displayValue(result.matchedSymptoms)}
                      </Text>

                      {result.description ? (
                        <>
                          <Text style={styles.detailLabel}>Description</Text>
                          <Text style={styles.descriptionText}>
                            {result.description}
                          </Text>
                        </>
                      ) : null}

                      <Text style={styles.detailLabel}>Symptom Evidence</Text>

                      {Array.isArray(result.symptomEvidence) &&
                      result.symptomEvidence.length > 0 ? (
                        result.symptomEvidence.map((evidence, evidenceIndex) => (
                          <View
                            key={`${evidence.symptom}-${evidenceIndex}`}
                            style={styles.evidenceBox}
                          >
                            <Text style={styles.detailValue}>
                              {formatLabel(evidence.symptom)}
                            </Text>
                            <Text style={styles.infoSecondary}>
                              Status: {displayValue(evidence.patientStatus)}
                              {' | '}
                              Dataset support: {displayValue(evidence.datasetSupportPercent)}%
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text style={styles.mutedText}>No evidence available</Text>
                      )}

                      <Text style={styles.detailLabel}>Precautions</Text>
                      {renderList(result.precautions)}

                      <Text style={styles.detailLabel}>Diet Suggestions</Text>
                      {renderList(result.dietSuggestions)}

                      <Text style={styles.detailLabel}>Workout Suggestions</Text>
                      {renderList(result.workoutSuggestions)}
                    </View>
                  ))
                ) : (
                  <Text style={styles.mutedText}>No disease results available</Text>
                )}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>Prediction Information</Text>

                <Text style={styles.detailLabel}>Score Type</Text>
                <Text style={styles.detailValue}>
                  {formatLabel(prediction.scoreType)}
                </Text>

                <Text style={styles.detailLabel}>Clinically Validated</Text>
                <Text style={styles.detailValue}>
                  {prediction.clinicallyValidated ? 'Yes' : 'No'}
                </Text>

                <Text style={styles.detailLabel}>Doctor Confirmation Required</Text>
                <Text style={styles.detailValue}>
                  {prediction.requiresDoctorConfirmation ? 'Yes' : 'No'}
                </Text>

                <Text style={styles.detailLabel}>Disclaimer</Text>
                <Text style={styles.descriptionText}>
                  {displayValue(prediction.disclaimer)}
                </Text>
              </View>

              <View style={styles.readOnlyLabel}>
                <Ionicons
                  name="eye-outline"
                  size={16}
                  color={COLORS.muted}
                />
                <Text style={styles.readOnlyText}>Admin View Only</Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View style={styles.headingText}>
          <Text style={styles.heading}>Disease Predictions</Text>
          <Text style={styles.subtitle}>
            Monitor saved patient prediction records and urgency assessments.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={refreshPredictions}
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
        placeholder="Search patient name or email..."
        placeholderTextColor={COLORS.muted}
        value={search}
        onChangeText={changeSearch}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>
            Loading disease predictions...
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshPredictions}
              tintColor={COLORS.primary}
            />
          }
          contentContainerStyle={styles.listContent}
        >
          <View style={styles.resultHeader}>
            <Text style={styles.resultTitle}>Saved Predictions</Text>
            <Text style={styles.resultCount}>
              {pagination.totalPredictions || 0} records
            </Text>
          </View>

          {predictions.length > 0 ? (
            predictions.map(renderPredictionCard)
          ) : (
            <View style={styles.emptyState}>
              <Ionicons
                name="analytics-outline"
                size={45}
                color={COLORS.primary}
              />
              <Text style={styles.emptyTitle}>
                No Predictions Found
              </Text>
              <Text style={styles.emptyText}>
                No saved predictions match your search.
              </Text>
            </View>
          )}

          {pagination.totalPages > 1 && (
            <View style={styles.pagination}>
              <TouchableOpacity
                style={[
                  styles.pageButton,
                  page <= 1 && styles.disabledButton,
                ]}
                disabled={page <= 1}
                onPress={() => setPage((current) => current - 1)}
              >
                <Ionicons
                  name="chevron-back"
                  size={17}
                  color={page <= 1 ? COLORS.muted : COLORS.primary}
                />
                <Text style={styles.pageButtonText}>Previous</Text>
              </TouchableOpacity>

              <Text style={styles.pageText}>
                Page {pagination.currentPage} of {pagination.totalPages}
              </Text>

              <TouchableOpacity
                style={[
                  styles.pageButton,
                  page >= pagination.totalPages && styles.disabledButton,
                ]}
                disabled={page >= pagination.totalPages}
                onPress={() => setPage((current) => current + 1)}
              >
                <Text style={styles.pageButtonText}>Next</Text>
                <Ionicons
                  name="chevron-forward"
                  size={17}
                  color={
                    page >= pagination.totalPages
                      ? COLORS.muted
                      : COLORS.primary
                  }
                />
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.disclaimer}>
            Prediction scores are experimental relative model scores, not
            confirmed disease probabilities or clinical diagnoses.
          </Text>
        </ScrollView>
      )}

      {renderDetailModal()}

      <DPDRSMessage
        visible={!!messageDialog?.visible}
        type={messageDialog?.type || 'error'}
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
    marginBottom: 16,
  },
  listContent: {
    paddingBottom: 30,
  },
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
  predictionCard: {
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
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  identity: {
    flex: 1,
  },
  patientName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '900',
  },
  patientEmail: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  patientPhone: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },
  recordIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 15,
  },
  section: {
    marginBottom: 15,
  },
  infoLabel: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '800',
    marginBottom: 8,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  symptomChip: {
    backgroundColor: COLORS.light,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  symptomChipText: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: '800',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  resultRank: {
    width: 25,
    height: 25,
    borderRadius: 8,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  resultRankText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '900',
  },
  resultInfo: {
    flex: 1,
  },
  resultDisease: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '900',
  },
  resultScore: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },
  urgencySection: {
    backgroundColor: COLORS.background,
    borderRadius: 11,
    padding: 12,
    marginBottom: 12,
  },
  urgencyHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 9,
  },
  urgencyBadge: {
    alignSelf: 'flex-start',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  emergencyBadge: {
    backgroundColor: '#F8EAE8',
  },
  promptBadge: {
    backgroundColor: '#F6F0E3',
  },
  reviewBadge: {
    backgroundColor: '#EFE9F6',
  },
  routineBadge: {
    backgroundColor: '#E7F2EC',
  },
  unknownBadge: {
    backgroundColor: '#F0EDF2',
  },
  urgencyText: {
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '900',
  },
  dateText: {
    fontSize: 10,
    color: COLORS.muted,
    marginBottom: 13,
  },
  detailsButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  detailsButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  mutedText: {
    fontSize: 11,
    color: COLORS.muted,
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
  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingVertical: 12,
  },
  pageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.light,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  disabledButton: {
    opacity: 0.45,
  },
  pageButtonText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  pageText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '800',
  },
  disclaimer: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(35, 29, 42, 0.48)',
    justifyContent: 'center',
    padding: 14,
  },
  modalContainer: {
    backgroundColor: COLORS.background,
    borderRadius: 19,
    maxHeight: '94%',
    overflow: 'hidden',
  },
  modalHeader: {
    backgroundColor: COLORS.card,
    padding: 17,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalHeadingText: {
    flex: 1,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '900',
  },
  modalSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    padding: 14,
    paddingBottom: 25,
  },
  detailCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  detailSectionTitle: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '900',
    marginBottom: 13,
  },
  detailLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 11,
    marginBottom: 4,
  },
  detailValue: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  descriptionText: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 19,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 7,
    paddingRight: 4,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
    marginTop: 6,
    marginRight: 9,
  },
  listItemText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 11,
    lineHeight: 17,
  },
  diseaseDetail: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 13,
    marginTop: 10,
  },
  evidenceBox: {
    backgroundColor: COLORS.background,
    padding: 10,
    borderRadius: 9,
    marginTop: 6,
  },
  infoSecondary: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
    lineHeight: 16,
  },
  readOnlyLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  readOnlyText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
  },
});

export default AdminDiseasePredictions;
