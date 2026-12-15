
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { apiRequest } from '../../api/client';

const C = {
  primary: '#8B72AD',
  secondary: '#A18ABD',
  background: '#F7F4EE',
  white: '#FFFFFF',
  text: '#59466F',
  muted: '#777080',
  border: '#E8E0ED',
  light: '#F0EAF5',
  danger: '#C96B70',
};

const formatSymptom = (value = '') =>
  String(value).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function DiseasePredictionScreen({ navigation }) {
  const [token, setToken] = useState(null);
  const [symptoms, setSymptoms] = useState([]);
  const [present, setPresent] = useState([]);
  const [absent, setAbsent] = useState([]);
  const [searchPresent, setSearchPresent] = useState('');
  const [searchAbsent, setSearchAbsent] = useState('');
  const [openPresent, setOpenPresent] = useState(false);
  const [openAbsent, setOpenAbsent] = useState(false);
 const [loading, setLoading] = useState(true);
const [predicting, setPredicting] = useState(false);
const [accepted, setAccepted] = useState(false);
const [step, setStep] = useState('symptoms');
  
// General information for urgency assessment
    const [symptomDuration, setSymptomDuration] = useState('');
    const [symptomSeverity, setSymptomSeverity] = useState('');
    const [symptomWorsening, setSymptomWorsening] = useState('');
    const [emergencyWarningStatus, setEmergencyWarningStatus] = useState('');
    const [emergencyWarningSigns, setEmergencyWarningSigns] = useState([]);

  const emergencySigns = [
  'Severe difficulty breathing',
  'Chest pain or pressure',
  'Unconsciousness or not responding',
  'Sudden face drooping, one-sided weakness, or speech difficulty',
  'Severe or uncontrolled bleeding',
  'Severe allergic reaction with tongue/throat swelling or breathing difficulty',
  'Seizure that does not stop or normal waking does not happen',
];
  const [error, setError] = useState('');

  useEffect(() => {
    loadSymptoms();
  }, []);

  const loadSymptoms = async () => {
    try {
      setLoading(true);
      setError('');

      const savedToken = await AsyncStorage.getItem('token');

      if (!savedToken) {
        setError('Your session has expired. Please log in again.');
        return;
      }

      setToken(savedToken);

      const response = await apiRequest(
        '/api/disease-prediction/symptoms',
        'GET',
        undefined,
        savedToken
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(response.data?.message || 'Unable to load symptoms.');
      }

      setSymptoms(response.data.symptoms || []);
    } catch (err) {
      setError(err.message || 'Unable to load symptoms.');
    } finally {
      setLoading(false);
    }
  };

  const addSymptom = (symptom, type) => {
    const current = type === 'present' ? present : absent;

    if (current.includes(symptom)) return;

    if (current.length >= 20) {
      setError('You can select up to 20 symptoms in each section.');
      return;
    }

    if (type === 'present') {
      setPresent(prev => [...prev, symptom]);
      setAbsent(prev => prev.filter(item => item !== symptom));
      setSearchPresent('');
      setOpenPresent(false);
    } else {
      setAbsent(prev => [...prev, symptom]);
      setPresent(prev => prev.filter(item => item !== symptom));
      setSearchAbsent('');
      setOpenAbsent(false);
    }

    setError('');
  };

  const removeSymptom = (symptom, type) => {
    if (type === 'present') {
      setPresent(prev => prev.filter(item => item !== symptom));
    } else {
      setAbsent(prev => prev.filter(item => item !== symptom));
    }
  };

  const filteredSymptoms = (query, selected, otherSelected) => {
    const search = query.trim().toLowerCase();

    return symptoms
      .filter(item => !selected.includes(item) && !otherSelected.includes(item))
      .filter(item =>
        !search ||
        formatSymptom(item).toLowerCase().includes(search) ||
        item.toLowerCase().includes(search)
      )
      .slice(0, 12);
  };

  const continueToNotice = () => {
    setError('');

    if (present.length === 0) {
      setError('Please select at least one symptom you have.');
      return;
    }
    if (!emergencyWarningStatus) {
  setError('Please answer the emergency warning signs question.');
  return;
}

if (
  emergencyWarningStatus === 'Yes' &&
  emergencyWarningSigns.length === 0
) {
  setError('Please select at least one emergency warning sign.');
  return;
}

    setStep('notice');
  };

  const checkPrediction = async () => {
    if (!accepted) {
      setError('Please accept the medical notice to continue.');
      return;
    }

    if (!token) {
      setError('Your session is missing. Please log in again.');
      return;
    }

    try {
      setPredicting(true);
      setError('');

      const response = await apiRequest(
        '/api/disease-prediction/predict',
        'POST',
        {
            symptoms: present,
            absentSymptoms: absent,

            severityDetails: {
                symptomDuration: symptomDuration.trim(),
                symptomSeverity: symptomSeverity.trim()
                ? Number(symptomSeverity)
                : null,
                symptomWorsening: symptomWorsening,
                emergencyWarningStatus,
                emergencyWarningSigns,
            },

            disclaimerAccepted: true,
            },
        token
      );

      if (!response.ok || !response.data?.success) {
        throw new Error(response.data?.message || 'Unable to check your results.');
      }

      // Open the separate result screen.
      navigation.navigate('PredictionResult', {
        prediction: response.data,
        selectedSymptoms: present,
      });
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setPredicting(false);
    }
  };

  const renderPicker = ({
    title,
    subtitle,
    type,
    selected,
    otherSelected,
    search,
    setSearch,
    expanded,
    setExpanded,
  }) => {
    const filtered = filteredSymptoms(search, selected, otherSelected);

    return (
      <View style={styles.section}>
        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <Text style={styles.count}>{selected.length}/20</Text>
        </View>

        <Text style={styles.helper}>{subtitle}</Text>

        <TouchableOpacity
          style={styles.searchToggle}
          onPress={() => setExpanded(!expanded)}
          activeOpacity={0.8}
        >
          <Ionicons name="search-outline" size={20} color={C.primary} />
          <Text style={styles.searchToggleText}>Search symptoms</Text>
          <View style={{ flex: 1 }} />
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={C.primary}
          />
        </TouchableOpacity>

        {expanded && (
          <View style={styles.dropdown}>
            <TextInput
              style={styles.input}
              placeholder="Type a symptom..."
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />

            <ScrollView
              style={styles.options}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {filtered.length ? filtered.map(item => (
                <TouchableOpacity
                  key={item}
                  style={styles.option}
                  onPress={() => addSymptom(item, type)}
                >
                  <Text style={styles.optionText}>{formatSymptom(item)}</Text>
                  <Ionicons name="add-circle-outline" size={21} color={C.primary} />
                </TouchableOpacity>
              )) : (
                <Text style={styles.emptyText}>No matching symptoms found.</Text>
              )}
            </ScrollView>
          </View>
        )}

        <Text style={styles.selectedLabel}>Selected symptoms</Text>

        <View style={styles.chips}>
          {selected.length ? selected.map(item => (
            <View key={item} style={styles.chip}>
              <Text style={styles.chipText}>{formatSymptom(item)}</Text>
              <TouchableOpacity onPress={() => removeSymptom(item, type)}>
                <Ionicons name="close-circle" size={18} color={C.primary} />
              </TouchableOpacity>
            </View>
          )) : (
            <Text style={styles.emptyText}>No symptoms selected yet.</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Ionicons name="arrow-back" size={23} color={C.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Disease Prediction</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.intro}>
            <View style={styles.iconCircle}>
              <Ionicons name="heart-half-outline" size={30} color={C.primary} />
            </View>
            <Text style={styles.title}>
              {step === 'symptoms' ? 'How are you feeling?' : 'Before we continue'}
            </Text>
            <Text style={styles.helperCenter}>
              {step === 'symptoms'
                ? 'Select the symptoms you are experiencing.'
                : 'Please read the medical notice before viewing your results.'}
            </Text>
          </View>

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={20} color={C.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={C.primary} />
              <Text style={styles.helper}>Loading symptoms...</Text>
            </View>
          ) : step === 'symptoms' ? (
            <>
              {renderPicker({
                title: 'Symptoms You Have',
                subtitle: 'Select the symptoms you are experiencing now. At least one is required.',
                type: 'present',
                selected: present,
                otherSelected: absent,
                search: searchPresent,
                setSearch: setSearchPresent,
                expanded: openPresent,
                setExpanded: setOpenPresent,
              })}

              {renderPicker({
                title: "Symptoms You Don't Have",
                subtitle: 'Optional. Select symptoms you are sure you do not have.',
                type: 'absent',
                selected: absent,
                otherSelected: present,
                search: searchAbsent,
                setSearch: setSearchAbsent,
                expanded: openAbsent,
                setExpanded: setOpenAbsent,
              })}<View style={styles.section}>
                    <Text style={styles.sectionTitle}>Additional Health Information</Text>

                    <Text style={styles.helper}>
                        Please provide some details about your current symptoms.
                    </Text>

                    <Text style={styles.selectedLabel}>
                        How long have you been experiencing these symptoms?
                    </Text>

                    <TextInput
                        style={styles.input}
                        placeholder="Enter duration (e.g. 2 days)"
                        placeholderTextColor={C.muted}
                        value={symptomDuration}
                        onChangeText={setSymptomDuration}
                    />

                    <Text style={styles.selectedLabel}>
                        How severe are your symptoms overall? (1–10)
                    </Text>

                    <TextInput
                        style={styles.input}
                        placeholder="Enter a number from 1 to 10"
                        placeholderTextColor={C.muted}
                        keyboardType="numeric"
                        value={symptomSeverity}
                        onChangeText={setSymptomSeverity}
                        maxLength={2}
                    />

                    <Text style={styles.selectedLabel}>
                        Are your symptoms getting worse?
                    </Text>

                    <View style={styles.chips}>
                        {['Yes', 'No', 'Not Sure'].map(option => (
                        <TouchableOpacity
                            key={option}
                            style={[
                            styles.chip,
                            symptomWorsening === option && {
                                backgroundColor: C.primary,
                            },
                            ]}
                            onPress={() => setSymptomWorsening(option)}
                        >
                            <Text
                            style={[
                                styles.chipText,
                                symptomWorsening === option && {
                                color: C.white,
                                },
                            ]}
                            >
                            {option}
                            </Text>
                        </TouchableOpacity>
                        ))}
                    </View>
                    <Text style={styles.selectedLabel}>
  Are you experiencing any of these emergency warning signs right now?
</Text>

<Text style={styles.helper}>
  Select Yes if you are experiencing at least one sign. If unsure, select Not Sure.
</Text>

<View style={styles.chips}>
  {['Yes', 'No', 'Not Sure'].map(option => (
    <TouchableOpacity
      key={option}
      style={[
        styles.chip,
        emergencyWarningStatus === option && {
          backgroundColor: C.primary,
        },
      ]}
      onPress={() => {
        setEmergencyWarningStatus(option);

        if (option !== 'Yes') {
          setEmergencyWarningSigns([]);
        }
      }}
    >
      <Text
        style={[
          styles.chipText,
          emergencyWarningStatus === option && {
            color: C.white,
          },
        ]}
      >
        {option}
      </Text>
    </TouchableOpacity>
  ))}
</View>

{emergencyWarningStatus === 'Yes' && (
  <View style={{ marginTop: 12 }}>
    <Text style={styles.selectedLabel}>
      Select the warning sign(s) you are experiencing:
    </Text>

        {emergencySigns.map(sign => {
          const selected = emergencyWarningSigns.includes(sign);

          return (
            <TouchableOpacity
              key={sign}
              style={[
                styles.option,
                {
                  backgroundColor: selected ? C.light : C.white,
                  borderRadius: 9,
                  paddingHorizontal: 10,
                  marginBottom: 6,
                },
              ]}
              onPress={() => {
                setEmergencyWarningSigns(prev =>
                  selected
                    ? prev.filter(item => item !== sign)
                    : [...prev, sign]
                );
              }}
            >
              <Text style={[styles.optionText, { flex: 1, paddingRight: 10 }]}>
                {sign}
              </Text>

              <Ionicons
                name={selected ? 'checkbox' : 'square-outline'}
                size={22}
                color={C.primary}
              />
            </TouchableOpacity>
          );
        })}

        <Text style={[styles.helper, { color: C.danger, marginTop: 8 }]}>
          If you are experiencing any of these warning signs, seek emergency medical help now. Do not wait for a DPDRS prediction.
        </Text>
      </View>
    )}
                    </View>

              <TouchableOpacity
                style={[styles.button, !present.length && styles.disabled]}
                onPress={continueToNotice}
                disabled={!present.length}
              >
                <Text style={styles.buttonText}>Continue</Text>
                <Ionicons name="arrow-forward" size={19} color={C.white} />
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.section}>
              <View style={styles.noticeCard}>
                <Ionicons name="information-circle" size={30} color={C.primary} />
                <Text style={styles.noticeTitle}>Medical Notice</Text>
                <Text style={styles.noticeText}>
                  DPDRS uses an experimental computer model to show possible
                  health conditions based on your selected symptoms.
                  {'\n\n'}
                  These results are not a medical diagnosis. The model has not
                  been clinically validated, and its results may be incorrect.
                  {'\n\n'}
                  The displayed scores are not the actual chance of having a disease.
                  {'\n\n'}
                  Please consult a qualified doctor and undergo a medical
                  examination to confirm any health concern.
                  {'\n\n'}
                  Do not start, stop, or change any medicine based on these results.
                </Text>
              </View>

              <TouchableOpacity
                style={styles.acceptRow}
                onPress={() => setAccepted(prev => !prev)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={accepted ? 'checkbox' : 'square-outline'}
                  size={25}
                  color={C.primary}
                />
                <Text style={styles.acceptText}>
                  I have read and understand this medical notice.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, (!accepted || predicting) && styles.disabled]}
                onPress={checkPrediction}
                disabled={!accepted || predicting}
              >
                {predicting ? (
                  <ActivityIndicator color={C.white} />
                ) : (
                  <>
                    <Text style={styles.buttonText}>Check My Results</Text>
                    <Ionicons name="arrow-forward" size={19} color={C.white} />
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.backLink}
                onPress={() => {
                  setStep('symptoms');
                  setError('');
                }}
                disabled={predicting}
              >
                <Text style={styles.backLinkText}>Go back and edit symptoms</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  back: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: 'bold', color: C.text },
  container: { padding: 18, paddingBottom: 40 },
  intro: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
    marginBottom: 22,
    borderWidth: 1,
    borderColor: C.border,
  },
  iconCircle: {
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: C.light, alignItems: 'center', justifyContent: 'center',
  },
  title: { color: C.text, fontSize: 23, fontWeight: 'bold', marginTop: 12, textAlign: 'center' },
  helperCenter: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 7 },
  helper: { color: C.muted, fontSize: 13, lineHeight: 20, marginBottom: 10 },
  section: { marginBottom: 24 },
  sectionHeadingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: C.text, marginBottom: 7 },
  count: { color: C.primary, fontSize: 13, fontWeight: '600' },
  searchToggle: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: C.white, borderWidth: 1, borderColor: C.border,
    borderRadius: 12, padding: 15, marginTop: 7,
  },
  searchToggleText: { color: C.text, fontSize: 14, fontWeight: '600' },
  dropdown: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.border,
    borderRadius: 12, padding: 10, marginTop: 7,
  },
  input: {
    height: 44, borderWidth: 1, borderColor: C.border,
    borderRadius: 9, paddingHorizontal: 12, color: C.text,
    backgroundColor: C.background, marginBottom: 8,
  },
  options: { maxHeight: 220 },
  option: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  optionText: { color: C.text, fontSize: 14 },
  selectedLabel: { color: C.text, fontSize: 13, fontWeight: '600', marginTop: 15, marginBottom: 9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: C.light, borderWidth: 1, borderColor: C.border,
    borderRadius: 22, paddingVertical: 8, paddingHorizontal: 11,
  },
  chipText: { color: C.text, fontSize: 13 },
  emptyText: { color: C.muted, fontSize: 13, paddingVertical: 8 },
  button: {
    minHeight: 52, backgroundColor: C.primary, borderRadius: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, paddingHorizontal: 20, marginTop: 14,
  },
  buttonText: { color: C.white, fontSize: 15, fontWeight: 'bold' },
  disabled: { opacity: 0.45 },
  loading: { alignItems: 'center', padding: 35, gap: 12 },
  errorBox: {
    backgroundColor: '#FCEBED', borderRadius: 10, padding: 13,
    flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 15,
  },
  errorText: { color: C.danger, flex: 1, fontSize: 13 },
  noticeCard: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.border,
    borderRadius: 15, padding: 18, gap: 10,
  },
  noticeTitle: { color: C.text, fontSize: 18, fontWeight: 'bold' },
  noticeText: { color: C.text, fontSize: 14, lineHeight: 23 },
  acceptRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18 },
  acceptText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
  backLink: { alignItems: 'center', padding: 16 },
  backLinkText: { color: C.primary, fontWeight: '600' },
});
