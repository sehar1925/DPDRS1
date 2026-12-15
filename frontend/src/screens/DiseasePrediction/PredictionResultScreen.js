
import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

const C = {
  primary: '#8065A5',
  deep: '#59466F',
  secondary: '#A18ABD',
  pink: '#E9B9D0',
  blush: '#FBEFF5',
  lavender: '#F1EBF8',
  background: '#FAF7FB',
  white: '#FFFFFF',
  text: '#51465D',
  muted: '#898092',
  border: '#EBE3EF',
  warning: '#FFF5E8',
  warningText: '#80613A',
  green: '#6F9A83',
};

const readable = (value = '') =>
  String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());

const asList = value => {
  if (Array.isArray(value)) {
    return value.filter(item => item && String(item).trim());
  }

  if (typeof value === 'string' && value.trim()) {
    return [value.trim()];
  }

  return [];
};

const simpleDescriptions = {
  'acute sinusitis':
    'Acute sinusitis happens when the spaces around your nose become swollen or blocked. It may cause facial pressure, headache or a blocked nose.',

  'otitis externa':
    'Otitis externa is an infection or irritation of the outer ear canal. It may cause ear pain, itching or fluid from the ear.',

  'sepsis':
    'Sepsis is a serious reaction to an infection that can affect the whole body. It needs immediate medical attention.',
};

const getDescription = item => {
  const key = String(item?.disease || '').toLowerCase();

  return (
    simpleDescriptions[key] ||
    item?.patientFriendlyDescription ||
    item?.simpleDescription ||
    item?.description ||
    'A simple description is not available in the dataset. Please ask a qualified doctor for more information.'
  );
};

const getSafeCareTips = values =>
  asList(values).filter(value => {
    const text = String(value).toLowerCase();

    return !(
      text.includes('antibiotic') ||
      text.includes('medication') ||
      text.includes('medicine') ||
      text.includes('drug regimen')
    );
  });

const getScore = item => {
  const score = Number(item?.modelScore ?? item?.score);
  return Number.isFinite(score) ? score.toFixed(2) : 'N/A';
};

function InfoSection({ icon, title, values, note }) {
  const list = asList(values);

  if (!list.length) return null;

  return (
    <View style={styles.infoSection}>
      <View style={styles.infoHeadingRow}>
        <View style={styles.smallIcon}>
          <Ionicons name={icon} size={16} color={C.primary} />
        </View>
        <Text style={styles.infoHeading}>{title}</Text>
      </View>

      {list.map((value, index) => (
        <View key={`${title}-${index}`} style={styles.infoItem}>
          <View style={styles.bullet} />
          <Text style={styles.infoText}>{String(value)}</Text>
        </View>
      ))}

      {!!note && <Text style={styles.infoNote}>{note}</Text>}
    </View>
  );
}

export default function PredictionResultScreen({ navigation, route }) {
  const prediction = route?.params?.prediction;
  const selectedSymptoms = route?.params?.selectedSymptoms || [];
  const urgency = prediction?.urgencyAssessment || {
  status: 'not_assessed',
  level: 'Not Assessed',
  message:
    'There is not enough information to provide urgency guidance. Please consult a qualified doctor.',
};

const urgencyWarningSigns = asList(urgency.warningSigns);
  const results = Array.isArray(prediction?.results)
    ? prediction.results.slice(0, 3)
    : [];

  const [expanded, setExpanded] = useState([0]);

  const toggleDetails = index => {
    setExpanded(previous =>
      previous.includes(index)
        ? previous.filter(item => item !== index)
        : [...previous, index]
    );
  };

  const openDoctorRecommendation = () => {
    const diseases = results
      .map(item => item.disease)
      .filter(Boolean);

    if (!diseases.length) {
      Alert.alert(
        'No Prediction Results',
        'Please complete a symptom check before finding doctors.'
      );
      return;
    }

    navigation.navigate('DoctorRecommendation', { diseases });
  };

  const renderCondition = (item, index) => {
    const isOpen = expanded.includes(index);
    const careTips = getSafeCareTips(item.precautions);

    return (
      <View key={`${item.disease}-${index}`} style={styles.conditionCard}>
        <View style={styles.conditionTop}>
          <View style={styles.conditionNumber}>
            <Text style={styles.conditionNumberText}>0{index + 1}</Text>
          </View>

          <View style={styles.conditionTitleArea}>
            <Text style={styles.conditionLabel}>POSSIBLE MATCH</Text>
            <Text style={styles.diseaseName}>
              {readable(item.disease)}
            </Text>
          </View>

          {index === 0 && (
            <View style={styles.topMatchBadge}>
              <Ionicons name="star" size={11} color="#B17B3E" />
              <Text style={styles.topMatchText}>Top Match</Text>
            </View>
          )}
        </View>

        <View style={styles.scorePanel}>
          <View>
            <Text style={styles.scoreLabel}>Relative ML Score</Text>
            <Text style={styles.scoreHint}>Experimental model score</Text>
          </View>

          <Text style={styles.scoreValue}>
            {getScore(item)}{getScore(item) === 'N/A' ? '' : '%'}
          </Text>
        </View>

        <Text style={styles.matchDescription}>
          {index === 0
            ? 'This condition had the closest match in this prediction.'
            : 'This is another condition matched by the model.'}
        </Text>

        <TouchableOpacity
          style={styles.learnButton}
          onPress={() => toggleDetails(index)}
          activeOpacity={0.75}
        >
          <View style={styles.learnButtonLeft}>
            <Ionicons
              name="book-outline"
              size={17}
              color={C.primary}
            />
            <Text style={styles.learnButtonText}>
              {isOpen ? 'Hide Details' : 'Explore This Condition'}
            </Text>
          </View>

          <Ionicons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={19}
            color={C.primary}
          />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.expandedContent}>
            <View style={styles.descriptionBox}>
              <Text style={styles.descriptionHeading}>
                About This Condition
              </Text>
              <Text style={styles.descriptionText}>
                {getDescription(item)}
              </Text>
            </View>

            <InfoSection
              icon="help-circle-outline"
              title="Possible Causes"
              values={item.causes}
            />

            <InfoSection
              icon="shield-checkmark-outline"
              title="Risk Factors"
              values={item.riskFactors}
            />

            <InfoSection
              icon="heart-outline"
              title="Precautions"
              values={careTips}
              note="These are general suggestions, not a treatment plan."
            />

            <InfoSection
              icon="nutrition-outline"
              title="Food & Nutrition"
              values={item.dietSuggestions}
              note="Choose food according to your personal health needs."
            />

            <InfoSection
              icon="fitness-outline"
              title="Exercise & Activity"
              values={item.workoutSuggestions}
              note="Choose activities that are suitable for your health."
            />

            <View style={styles.medicineNote}>
              <Ionicons
                name="information-circle-outline"
                size={19}
                color={C.warningText}
              />
              <Text style={styles.medicineNoteText}>
                Do not start, stop or change any medicine without advice
                from a qualified doctor.
              </Text>
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar
        backgroundColor={C.background}
        barStyle="dark-content"
      />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={22} color={C.deep} />
        </TouchableOpacity>

        <View style={styles.headerTitleArea}>
          <Text style={styles.headerTitle}>Prediction Results</Text>
          <Text style={styles.headerSubtitle}>Your health overview</Text>
        </View>

        <View style={styles.headerIcon}>
          <Ionicons name="flower-outline" size={21} color={C.primary} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroDecorationOne} />
          <View style={styles.heroDecorationTwo} />

          <View style={styles.heroIcon}>
            <Ionicons
              name="checkmark-circle"
              size={34}
              color={C.primary}
            />
          </View>

          <Text style={styles.heroTitle}>Your Results Are Ready!</Text>

          <Text style={styles.heroText}>
            Your symptom check is complete. Here are the possible
            matches identified by our experimental model.
          </Text>

          <View style={styles.heroTag}>
            <Ionicons name="analytics-outline" size={14} color={C.primary} />
            <Text style={styles.heroTagText}>Experimental ML Results</Text>
          </View>
        </View>

        {/* Selected Symptoms */}
        <View style={styles.sectionHeadingRow}>
          <View>
            <Text style={styles.sectionTitle}>Your Symptoms</Text>
            <Text style={styles.sectionSubtitle}>
              Symptoms selected for this check
            </Text>
          </View>
          <View style={styles.headingIcon}>
            <Ionicons name="clipboard-outline" size={19} color={C.primary} />
          </View>
        </View>

        <View style={styles.symptomCard}>
          {selectedSymptoms.length > 0 ? (
            <View style={styles.symptomChips}>
              {selectedSymptoms.map((symptom, index) => (
                <View key={`${symptom}-${index}`} style={styles.symptomChip}>
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={C.primary}
                  />
                  <Text style={styles.symptomText}>
                    {readable(symptom)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.mutedText}>
              No symptom details available.
            </Text>
          )}
        </View>

        {/* Important Note */}
        <View style={styles.disclaimerCard}>
          <View style={styles.disclaimerIcon}>
            <Ionicons
              name="information-circle"
              size={23}
              color={C.primary}
            />
          </View>

          <View style={styles.disclaimerContent}>
            <Text style={styles.disclaimerTitle}>A Note About Your Results</Text>
            <Text style={styles.disclaimerText}>
              These scores show how closely your symptoms match the
              model's data. They are not the actual chances of having
              a disease and cannot confirm any condition.
            </Text>
          </View>
        </View>

        {/* Possible Conditions */}
        <View style={styles.sectionHeadingRow}>
          <View>
            <Text style={styles.sectionTitle}>Possible Conditions</Text>
            <Text style={styles.sectionSubtitle}>
              Conditions matched by the model
            </Text>
          </View>

          <View style={styles.countBadge}>
            <Text style={styles.countText}>{results.length} found</Text>
          </View>
        </View>

        {results.length > 0 ? (
          results.map(renderCondition)
        ) : (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="document-text-outline"
                size={30}
                color={C.secondary}
              />
            </View>
            <Text style={styles.emptyTitle}>No Results Available</Text>
            <Text style={styles.emptyText}>
              No possible matches were found for the selected symptoms.
              You can try again or consult a doctor.
            </Text>
          </View>
        )}

        
{/* Urgency Assessment */}
<View style={styles.urgencyCard}>
  <View style={styles.urgencyTop}>
    <View style={styles.urgencyIcon}>
      <Ionicons
        name={
          urgency.status === 'emergency'
            ? 'alert-circle'
            : 'heart-circle-outline'
        }
        size={24}
        color={
          urgency.status === 'emergency'
            ? C.danger
            : C.warningText
        }
      />
    </View>

    <View style={{ flex: 1 }}>
      <Text style={styles.urgencyTitle}>Health Urgency</Text>
      <Text
        style={[
          styles.urgencyStatus,
          urgency.status === 'emergency' && { color: C.danger },
        ]}
      >
        {urgency.level || 'Not Assessed'}
      </Text>
    </View>
  </View>

  <Text style={styles.urgencyText}>
    {urgency.message ||
      'Urgency guidance is currently unavailable. Please consult a qualified doctor.'}
  </Text>

  {urgencyWarningSigns.length > 0 && (
    <View style={{ marginTop: 12 }}>
      <Text style={[styles.urgencyTitle, { marginBottom: 8 }]}>
        Reported Emergency Warning Signs
      </Text>

      {urgencyWarningSigns.map((sign, index) => (
        <View
          key={`warning-${index}`}
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            marginBottom: 7,
            gap: 8,
          }}
        >
          <Ionicons
            name="alert-circle"
            size={16}
            color={C.danger}
          />
          <Text style={styles.urgencyText}>
            {sign}
          </Text>
        </View>
      ))}
    </View>
  )}

        <Text style={styles.urgencyDisclaimer}>
          This is experimental, rule-based guidance, not a medical diagnosis
          or clinically validated triage assessment. It does not replace
          professional medical care.
        </Text>
      </View>


        {/* Doctor Recommendation */}
        <View style={styles.doctorCard}>
          <View style={styles.doctorDecoration} />

          <View style={styles.doctorIcon}>
            <Ionicons name="medical-outline" size={29} color={C.primary} />
          </View>

          <Text style={styles.doctorTitle}>Your Health Comes First</Text>

          <Text style={styles.doctorText}>
            A qualified doctor can examine your symptoms and help you
            understand your health.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={openDoctorRecommendation}
            activeOpacity={0.85}
          >
            <Ionicons name="location-outline" size={19} color={C.white} />
            <Text style={styles.primaryButtonText}>Find Recommended Doctors</Text>
            <Ionicons name="arrow-forward" size={17} color={C.white} />
          </TouchableOpacity>
        </View>

        {/* Actions */}
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => navigation.replace('DiseasePrediction')}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh-outline" size={19} color={C.primary} />
          <Text style={styles.secondaryButtonText}>Check Symptoms Again</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.homeButton}
          onPress={() => navigation.navigate('PatientDashboard')}
          activeOpacity={0.8}
        >
          <Ionicons name="home-outline" size={17} color={C.primary} />
          <Text style={styles.homeButtonText}>Back to Dashboard</Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>
          DPDRS · Your health information deserves care
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.background,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    paddingVertical: 11,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleArea: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    color: C.deep,
    fontSize: 17,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: C.muted,
    fontSize: 10,
    marginTop: 3,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },

  container: {
    padding: 17,
    paddingBottom: 35,
  },

  hero: {
    backgroundColor: '#F0E9F7',
    borderRadius: 23,
    padding: 22,
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 23,
    borderWidth: 1,
    borderColor: '#E6D9F0',
  },
  heroDecorationOne: {
    position: 'absolute',
    width: 125,
    height: 125,
    borderRadius: 63,
    backgroundColor: '#E6D9F0',
    top: -65,
    right: -30,
  },
  heroDecorationTwo: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#F8E6F0',
    bottom: -48,
    left: -28,
  },
  heroIcon: {
    width: 68,
    height: 68,
    borderRadius: 23,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  heroTitle: {
    color: C.deep,
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
  },
  heroText: {
    color: C.text,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 290,
  },
  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 15,
  },
  heroTagText: {
    color: C.primary,
    fontSize: 10,
    fontWeight: '800',
  },

  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
    marginTop: 2,
  },
  sectionTitle: {
    color: C.deep,
    fontSize: 17,
    fontWeight: '900',
  },
  sectionSubtitle: {
    color: C.muted,
    fontSize: 10,
    marginTop: 3,
  },
  headingIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: C.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },

  symptomCard: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 14,
    marginBottom: 18,
  },
  symptomChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  symptomChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.lavender,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E8DDF0',
  },
  symptomText: {
    color: C.deep,
    fontSize: 11,
    fontWeight: '600',
  },
  mutedText: {
    color: C.muted,
    fontSize: 12,
  },

  disclaimerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F9F1F8',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEDDEB',
    padding: 14,
    marginBottom: 23,
    gap: 10,
  },
  disclaimerIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimerContent: {
    flex: 1,
  },
  disclaimerTitle: {
    color: C.deep,
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 5,
  },
  disclaimerText: {
    color: C.text,
    fontSize: 11,
    lineHeight: 18,
  },

  countBadge: {
    backgroundColor: C.blush,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  countText: {
    color: C.primary,
    fontSize: 10,
    fontWeight: '800',
  },

  conditionCard: {
    backgroundColor: C.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
    marginBottom: 13,
    shadowColor: '#8065A5',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  conditionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  conditionNumber: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conditionNumberText: {
    color: C.primary,
    fontSize: 15,
    fontWeight: '900',
  },
  conditionTitleArea: {
    flex: 1,
  },
  conditionLabel: {
    color: C.secondary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  diseaseName: {
    color: C.deep,
    fontSize: 16,
    fontWeight: '900',
    marginTop: 3,
  },
  topMatchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF3E4',
    borderRadius: 15,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  topMatchText: {
    color: '#946D3F',
    fontSize: 9,
    fontWeight: '800',
  },

  scorePanel: {
    backgroundColor: C.lavender,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scoreLabel: {
    color: C.deep,
    fontSize: 12,
    fontWeight: '800',
  },
  scoreHint: {
    color: C.muted,
    fontSize: 9,
    marginTop: 3,
  },
  scoreValue: {
    color: C.primary,
    fontSize: 20,
    fontWeight: '900',
  },
  matchDescription: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 10,
  },
  learnButton: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 13,
    paddingTop: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  learnButtonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  learnButtonText: {
    color: C.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  expandedContent: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 13,
    paddingTop: 5,
  },
  descriptionBox: {
    backgroundColor: '#FAF7FC',
    borderRadius: 13,
    padding: 13,
    marginTop: 9,
  },
  descriptionHeading: {
    color: C.deep,
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 6,
  },
  descriptionText: {
    color: C.text,
    fontSize: 11,
    lineHeight: 18,
  },

  infoSection: {
    marginTop: 17,
  },
  infoHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 9,
  },
  smallIcon: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: C.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoHeading: {
    color: C.deep,
    fontSize: 12,
    fontWeight: '900',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: 7,
    paddingLeft: 3,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.pink,
    marginTop: 6,
  },
  infoText: {
    flex: 1,
    color: C.text,
    fontSize: 11,
    lineHeight: 18,
  },
  infoNote: {
    color: C.muted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 2,
  },
  medicineNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: C.warning,
    borderRadius: 12,
    padding: 11,
    marginTop: 17,
  },
  medicineNoteText: {
    flex: 1,
    color: C.warningText,
    fontSize: 10,
    lineHeight: 16,
  },

  emptyCard: {
    backgroundColor: C.white,
    borderRadius: 17,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: C.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: C.deep,
    fontSize: 15,
    fontWeight: '900',
    marginTop: 12,
  },
  emptyText: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
  },

  urgencyCard: {
  backgroundColor: C.white,
  borderRadius: 19,
  borderWidth: 1,
  borderColor: '#E6DCEF',
  padding: 17,
  marginTop: 12,
  shadowColor: '#8065A5',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.05,
  shadowRadius: 8,
  elevation: 2,
},
  urgencyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  urgencyIcon: {
  width: 45,
  height: 45,
  borderRadius: 15,
  backgroundColor: C.lavender,
  alignItems: 'center',
  justifyContent: 'center',
},
  urgencyTitle: {
  color: C.deep,
  fontSize: 14,
  fontWeight: '900',
},
  urgencyStatus: {
  color: C.primary,
  fontSize: 12,
  fontWeight: '900',
  marginTop: 4,
},
  urgencyText: {
  color: C.text,
  fontSize: 12,
  lineHeight: 20,
  marginTop: 12,
},
  urgencyDisclaimer: {
  color: C.muted,
  fontSize: 10,
  lineHeight: 16,
  marginTop: 12,
},

  doctorCard: {
    backgroundColor: '#F0EAF7',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: '#E5D9F0',
    padding: 19,
    alignItems: 'center',
    marginTop: 20,
    overflow: 'hidden',
  },
  doctorDecoration: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E7DDF1',
    right: -55,
    top: -60,
  },
  doctorIcon: {
    width: 59,
    height: 59,
    borderRadius: 20,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorTitle: {
    color: C.deep,
    fontSize: 17,
    fontWeight: '900',
    marginTop: 12,
  },
  doctorText: {
    color: C.text,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 6,
  },
  primaryButton: {
    width: '100%',
    minHeight: 49,
    borderRadius: 13,
    backgroundColor: C.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
    marginTop: 16,
  },
  primaryButtonText: {
    color: C.white,
    fontSize: 12,
    fontWeight: '900',
  },

  secondaryButton: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: '#D9CBE6',
    borderRadius: 13,
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 19,
  },
  secondaryButtonText: {
    color: C.primary,
    fontSize: 12,
    fontWeight: '900',
  },
  homeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: 15,
  },
  homeButtonText: {
    color: C.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  footerText: {
    color: '#A69BAD',
    fontSize: 9,
    textAlign: 'center',
    marginTop: 5,
  },
});
