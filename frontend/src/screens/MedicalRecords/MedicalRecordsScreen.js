import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  SafeAreaView,
  StatusBar,
  Linking,
  Platform,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';

import { apiRequest } from '../../api/client';

// ==========================================
// COLORS
// ==========================================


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

// ==========================================
// RECORD CATEGORIES
// ==========================================

const RECORD_TYPES = [
  {
    value: 'condition',
    label: 'Health Conditions',
    shortLabel: 'Conditions',
    icon: 'fitness-outline',
  },
  {
    value: 'allergy',
    label: 'Allergies',
    shortLabel: 'Allergies',
    icon: 'alert-circle-outline',
  },
  {
    value: 'medication',
    label: 'Current Medicines',
    shortLabel: 'Medicines',
    icon: 'medkit-outline',
  },
  {
    value: 'vital',
    label: 'Vitals',
    shortLabel: 'Vitals',
    icon: 'heart-outline',
  },
  {
    value: 'report',
    label: 'Medical Reports',
    shortLabel: 'Reports',
    icon: 'document-text-outline',
  },
  {
    value: 'care_note',
    label: 'Care Notes',
    shortLabel: 'Care Notes',
    icon: 'clipboard-outline',
  },
];

// Dropdown choices. Select Other to enter a custom value.
const CONDITION_OPTIONS = [
  'None',
  'Diabetes',
  'Hypertension',
  'Asthma',
  'Heart Disease',
  'Thyroid Disorder',
  'Arthritis',
  'Other',
];

const ALLERGY_OPTIONS = [
  'None',
  'Dust',
  'Pollen',
  'Food',
  'Medicine',
  'Latex',
  'Other',
];

// ==========================================
// INITIAL FORM
// ==========================================

const INITIAL_FORM = {
  recordType: 'condition',
  condition: 'None',
  conditionOther: '',
  allergy: 'None',
  allergyOther: '',
  careNote: '',

  medication: {
    name: '',
    dosage: '',
    frequency: '',
  },

  vitals: {
    systolic: '',
    diastolic: '',
    sugarLevel: '',
    weightKg: '',
    heightCm: '',
    temperature: '',
    temperatureUnit: 'C',
  },

  report: {
    fileName: '',
    fileUri: '',
    fileType: '',
  },
};

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const formatDate = (dateValue) => {
  if (!dateValue) return 'Date not available';

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return 'Date not available';
  }

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getRecordInfo = (type) =>
  RECORD_TYPES.find((item) => item.value === type);

const getRecordLabel = (type) => {
  if (type === 'health_profile') return 'Health Profile';

  return getRecordInfo(type)?.label || 'Medical Record';
};

const getRecordIcon = (type) => {
  if (type === 'health_profile') {
    return 'person-circle-outline';
  }

  return getRecordInfo(type)?.icon || 'document-outline';
};

const getRecordColor = (type) => {
  switch (type) {
    case 'allergy':
      return COLORS.lightPink;
    case 'medication':
      return COLORS.lightTeal;
    case 'vital':
      return COLORS.lightYellow;
    case 'report':
      return COLORS.lightBlue;
    case 'care_note':
      return COLORS.lightGreen;
    default:
      return COLORS.lightBlue;
  }
};

const cleanList = (items) => {
  if (!Array.isArray(items)) return [];

  return items.filter((item) => {
    if (item === null || item === undefined) return false;

    const value = String(item).trim();

    return value !== '' && value.toLowerCase() !== 'none';
  });
};

const isMeaningfulValue = (value) => {
  if (value === null || value === undefined) return false;

  return (
    String(value).trim() !== '' &&
    String(value).trim().toLowerCase() !== 'none'
  );
};

const formatList = (items) => {
  const cleaned = cleanList(items);

  return cleaned.length ? cleaned.join(', ') : 'Not provided';
};

const getHealthProfileDescription = (record) => {
  const profile = record.healthProfile || {};

  return {
    conditions: cleanList(profile.existingConditions),
    allergies: cleanList(profile.allergies),
    medicines: cleanList(profile.currentMedications),
    notes: isMeaningfulValue(profile.additionalNotes)
      ? String(profile.additionalNotes).trim()
      : '',
  };
};

// ==========================================
// MAIN COMPONENT
// ==========================================

const MedicalRecordsScreen = ({ navigation }) => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [token, setToken] = useState(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(false);

  // Custom delete confirmation modal
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState(null);

  const [editingRecord, setEditingRecord] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const [selectedFilter, setSelectedFilter] = useState('all');
  const [showAllRecords, setShowAllRecords] = useState(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});

  // ========================================
  // LOAD MEDICAL RECORDS
  // ========================================

  const loadMedicalRecords = useCallback(async () => {
    try {
      setLoading(true);

      const savedToken = await AsyncStorage.getItem('token');

      if (!savedToken) {
        Alert.alert(
          'Login Required',
          'Your session has expired. Please login again.'
        );

        navigation.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });

        return;
      }

      setToken(savedToken);

      const response = await apiRequest(
        '/api/medical-records',
        'GET',
        undefined,
        savedToken
      );

      if (!response.ok || !response.data?.success) {
        if (response.status === 401) {
          Alert.alert(
            'Session Expired',
            'Please login again to access your medical records.'
          );

          await AsyncStorage.removeItem('token');

          navigation.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });

          return;
        }

        Alert.alert(
          'Unable to Load Records',
          response.data?.message || 'Please try again.'
        );

        return;
      }

      const fetchedRecords = Array.isArray(response.data.records)
        ? response.data.records
        : [];

      fetchedRecords.sort((a, b) => {
        const dateA = new Date(a.recordDate || a.createdAt || 0);
        const dateB = new Date(b.recordDate || b.createdAt || 0);

        return dateB - dateA;
      });

      setRecords(fetchedRecords);
    } catch (error) {
      console.error('Load Medical Records Error:', error);

      Alert.alert(
        'Connection Problem',
        'Unable to connect to the server. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  useEffect(() => {
    loadMedicalRecords();
  }, [loadMedicalRecords]);

  // ========================================
  // FILTER RECORDS
  // ========================================

  const recordMatchesFilter = (record, filter) => {
    if (filter === 'all') return true;

    if (record.recordType === 'health_profile') {
      const profile = record.healthProfile || {};

      if (filter === 'condition') {
        return cleanList(profile.existingConditions).length > 0;
      }

      if (filter === 'allergy') {
        return cleanList(profile.allergies).length > 0;
      }

      if (filter === 'medication') {
        return cleanList(profile.currentMedications).length > 0;
      }

      if (filter === 'vital') {
        const vitals = record.vitals || {};

        return (
          vitals.systolic != null ||
          vitals.diastolic != null ||
          vitals.temperature != null ||
          vitals.sugarLevel != null ||
          record.weightKg != null ||
          record.heightCm != null ||
          isMeaningfulValue(record.bloodGroup)
        );
      }

      return false;
    }

    return record.recordType === filter;
  };

  const filteredRecords = useMemo(
    () =>
      records.filter((record) =>
        recordMatchesFilter(record, selectedFilter)
      ),
    [records, selectedFilter]
  );

  const visibleRecords = useMemo(
    () =>
      showAllRecords
        ? filteredRecords
        : filteredRecords.slice(0, 6),
    [filteredRecords, showAllRecords]
  );

  // ========================================
  // FORM HELPERS
  // ========================================

  const resetForm = () => {
    setForm({
      ...INITIAL_FORM,
      medication: { ...INITIAL_FORM.medication },
      vitals: { ...INITIAL_FORM.vitals },
      report: { ...INITIAL_FORM.report },
    });

    setErrors({});
  };

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [field]: '',
      vitals: '',
    }));
  };

  const updateNestedField = (section, field, value) => {
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        [field]: value,
      },
    }));

    setErrors((previous) => ({
      ...previous,
      [`${section}.${field}`]: '',
      vitals: '',
    }));
  };

  const getInputStyle = (errorKey) => [
    styles.input,
    errors[errorKey] ? styles.inputError : null,
  ];

  const renderError = (errorKey) => {
    if (!errors[errorKey]) return null;

    return (
      <Text style={styles.errorText}>
        {errors[errorKey]}
      </Text>
    );
  };

  // ========================================
  // OPEN ADD FORM
  // ========================================

  const openAddModal = (recordType = 'condition') => {
    setEditingRecord(null);
    setErrors({});

    setForm({
      ...INITIAL_FORM,
      medication: { ...INITIAL_FORM.medication },
      vitals: { ...INITIAL_FORM.vitals },
      report: { ...INITIAL_FORM.report },
      recordType,
    });

    setModalVisible(true);
  };

  // ========================================
  // OPEN EDIT FORM
  // ========================================

  const openEditModal = (record) => {
    if (record.recordType === 'health_profile') {
      Alert.alert(
        'Health Profile',
        'Please update your initial health profile through your profile settings.'
      );

      return;
    }

    setSelectedRecord(null);
    setDetailsVisible(false);

    setEditingRecord(record);
    setErrors({});

    const profile = record.healthProfile || {};

    setForm({
      ...INITIAL_FORM,

      recordType: record.recordType || 'condition',

      condition: CONDITION_OPTIONS.includes(profile.existingConditions?.[0] || record.title || '')
        ? (profile.existingConditions?.[0] || record.title || '')
        : 'Other',
      conditionOther: CONDITION_OPTIONS.includes(profile.existingConditions?.[0] || record.title || '')
        ? '' : (profile.existingConditions?.[0] || record.title || ''),

      allergy: ALLERGY_OPTIONS.includes(profile.allergies?.[0] || record.title || '')
        ? (profile.allergies?.[0] || record.title || '')
        : 'Other',
      allergyOther: ALLERGY_OPTIONS.includes(profile.allergies?.[0] || record.title || '')
        ? '' : (profile.allergies?.[0] || record.title || ''),

      careNote: record.description || '',

      medication: {
        name: record.medication?.name || '',
        dosage: record.medication?.dosage || '',
        frequency: record.medication?.frequency || '',
      },

      vitals: {
        systolic: record.vitals?.systolic?.toString() || '',
        diastolic: record.vitals?.diastolic?.toString() || '',
        sugarLevel: record.vitals?.sugarLevel?.toString() || '',
        weightKg: record.weightKg?.toString() || '',
        heightCm: record.heightCm?.toString() || '',
        temperature: record.vitals?.temperature?.toString() || '',
        temperatureUnit: record.vitals?.temperatureUnit || 'C',
      },

      report: {
        fileName: record.report?.fileName || '',
        fileUri: '',
        fileType: '',
      },
    });

    setModalVisible(true);
  };

  // ========================================
  // PICK MEDICAL REPORT
  // ========================================

  const pickReportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) return;

      const selectedFile = result.assets?.[0];

      if (!selectedFile) {
        Alert.alert(
          'File Not Selected',
          'Please choose a PDF or image file.'
        );

        return;
      }

      const fileName = selectedFile.name || '';
      const lowerName = fileName.toLowerCase();

      const extensionMimeTypes = {
        '.pdf': 'application/pdf',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
      };

      const extension = Object.keys(extensionMimeTypes).find((ext) =>
        lowerName.endsWith(ext)
      );

      const detectedMimeType =
        extensionMimeTypes[extension] || selectedFile.mimeType;

      const validExtension = Boolean(extension);

      const validMimeType = [
        'application/pdf',
        'image/jpeg',
        'image/png',
      ].includes(detectedMimeType);

      if (
        !validExtension ||
        !validMimeType ||
        extensionMimeTypes[extension] !== detectedMimeType
      ) {
        Alert.alert(
          'Unsupported File',
          'Please select a PDF, JPG, JPEG or PNG file.'
        );

        return;
      }

      if (
        selectedFile.size &&
        selectedFile.size > 10 * 1024 * 1024
      ) {
        Alert.alert(
          'File Too Large',
          'Please select a file smaller than 10 MB.'
        );

        return;
      }

      setForm((previous) => ({
        ...previous,
        report: {
          fileName: selectedFile.name,
          fileUri: selectedFile.uri,
          fileType: detectedMimeType,
        },
      }));

      setErrors((previous) => ({
        ...previous,
        'report.fileName': '',
      }));
    } catch (error) {
      console.error('Document Picker Error:', error);

      Alert.alert(
        'Unable to Select File',
        'Please try selecting your report again.'
      );
    }
  };

  // ========================================
  // VALIDATE FORM
  // ========================================

  const validateForm = () => {
    const newErrors = {};

    const isInvalidText = (value) => {
      const text = String(value ?? '').trim();

      return (
        !text ||
        text.toLowerCase() === 'none' ||
        text === '\\'
      );
    };

    // Condition and allergy can be None. Other requires a custom value.
    if (
      form.recordType === 'condition' &&
      form.condition === 'Other' &&
      isInvalidText(form.conditionOther)
    ) {
      newErrors.conditionOther =
        'Please enter the health condition.';
    }

    if (
      form.recordType === 'allergy' &&
      form.allergy === 'Other' &&
      isInvalidText(form.allergyOther)
    ) {
      newErrors.allergyOther =
        'Please enter the allergy.';
    }

    // Medication validation
    if (
      form.recordType === 'medication' &&
      isInvalidText(form.medication.name)
    ) {
      newErrors['medication.name'] =
        'Please enter a valid medicine name.';
    }

    // Care note validation
    if (
      form.recordType === 'care_note' &&
      isInvalidText(form.careNote)
    ) {
      newErrors.careNote =
        'Please enter a valid health note.';
    }

    // Report validation
    if (form.recordType === 'report') {
      if (!form.report.fileName.trim()) {
        newErrors['report.fileName'] =
          'Please select a medical report.';
      } else if (
        !editingRecord &&
        !form.report.fileUri
      ) {
        newErrors['report.fileName'] =
          'Please select the actual report file.';
      }
    }

    // Vitals validation
    if (form.recordType === 'vital') {
      const {
        systolic,
        diastolic,
        sugarLevel,
        weightKg,
        heightCm,
        temperature,
      } = form.vitals;

      const values = [
        systolic,
        diastolic,
        sugarLevel,
        weightKg,
        heightCm,
        temperature,
      ];

      const hasAnyValue = values.some(
        (value) => String(value).trim() !== ''
      );

      if (!hasAnyValue) {
        newErrors.vitals =
          'Please enter at least one health measurement.';
      }

      // Blood pressure must have both values
      if (
        (systolic.trim() === '') !==
        (diastolic.trim() === '')
      ) {
        newErrors['vitals.systolic'] =
          'Enter both blood pressure values.';

        newErrors['vitals.diastolic'] =
          'Both upper and lower values are required.';
      }

      // Keep sensible numeric validation for blood pressure only.
      const bloodPressureFields = [
        { key: 'systolic', value: systolic, min: 1, max: 300 },
        { key: 'diastolic', value: diastolic, min: 1, max: 200 },
      ];

      bloodPressureFields.forEach((field) => {
        if (field.value.trim() === '') return;

        const number = Number(field.value);

        if (
          !Number.isFinite(number) ||
          number < field.min ||
          number > field.max
        ) {
          newErrors[`vitals.${field.key}`] =
            `Enter a value between ${field.min} and ${field.max}.`;
        }
      });

      // Sugar, weight, height and temperature have no min/max range restriction.
      ['sugarLevel', 'weightKg', 'heightCm', 'temperature'].forEach((key) => {
        const value = form.vitals[key];

        if (
          String(value).trim() !== '' &&
          !Number.isFinite(Number(value))
        ) {
          newErrors[`vitals.${key}`] =
            'Please enter a valid number.';
        }
      });
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // ==========================================
  // BUILD REQUEST PAYLOAD
  // ==========================================

  const buildPayload = () => {
    const payload = {
      recordType: form.recordType,
      recordDate: editingRecord?.recordDate || new Date(),
    };

    if (form.recordType === 'condition') {
      const conditionValue =
        form.condition === 'Other'
          ? form.conditionOther.trim()
          : form.condition;

      payload.title = conditionValue;

      payload.description =
        conditionValue === 'None'
          ? 'No known health conditions reported.'
          : `Health condition: ${conditionValue}`;

      payload.healthProfile = {
        existingConditions:
          conditionValue === 'None' ? [] : [conditionValue],
      };
    }

    if (form.recordType === 'allergy') {
      const allergyValue =
        form.allergy === 'Other'
          ? form.allergyOther.trim()
          : form.allergy;

      payload.title = allergyValue;

      payload.description =
        allergyValue === 'None'
          ? 'No known allergies reported.'
          : `Allergy: ${allergyValue}`;

      payload.healthProfile = {
        allergies:
          allergyValue === 'None' ? [] : [allergyValue],
      };
    }

    if (form.recordType === 'medication') {
      payload.title = form.medication.name.trim();
      payload.description = 'Current medicine information';

      payload.medication = {
        name: form.medication.name.trim(),
        dosage: form.medication.dosage.trim(),
        frequency: form.medication.frequency.trim(),
      };

      payload.healthProfile = {
        currentMedications: [form.medication.name.trim()],
      };
    }

    if (form.recordType === 'vital') {
      payload.title = 'Health Measurements';
      payload.description = 'Personal health measurements';

      if (form.vitals.weightKg !== '') {
        payload.weightKg = Number(form.vitals.weightKg);
      }

      if (form.vitals.heightCm !== '') {
        payload.heightCm = Number(form.vitals.heightCm);
      }

      payload.vitals = {
        ...(form.vitals.systolic !== '' && {
          systolic: Number(form.vitals.systolic),
        }),

        ...(form.vitals.diastolic !== '' && {
          diastolic: Number(form.vitals.diastolic),
        }),

        ...(form.vitals.sugarLevel !== '' && {
          sugarLevel: Number(form.vitals.sugarLevel),
        }),

        ...(form.vitals.temperature !== '' && {
          temperature: Number(form.vitals.temperature),
        }),

        temperatureUnit: form.vitals.temperatureUnit,
      };
    }

    if (form.recordType === 'report') {
      payload.title = form.report.fileName;
      payload.description = 'Medical report uploaded by patient';

      payload.report = {
        fileName: form.report.fileName,
      };
    }

    if (form.recordType === 'care_note') {
      payload.title = 'Care & Health Note';
      payload.description = form.careNote.trim();
    }

    return payload;
  };

  // ==========================================
  // BUILD REPORT FORMDATA
  // ==========================================

  const buildReportFormData = async (payload) => {
    const formData = new FormData();

    formData.append('recordData', JSON.stringify(payload));

    const fileUri = form.report.fileUri;
    const fileName = form.report.fileName;

    if (!fileUri) {
      throw new Error('Please select a report file.');
    }

    let fileType = form.report.fileType;

    if (!fileType) {
      const lowerName = fileName.toLowerCase();

      if (lowerName.endsWith('.pdf')) {
        fileType = 'application/pdf';
      } else if (lowerName.endsWith('.png')) {
        fileType = 'image/png';
      } else {
        fileType = 'image/jpeg';
      }
    }
          if (Platform.OS === 'web') {
        const fileResponse = await fetch(fileUri);

        if (!fileResponse.ok) {
          throw new Error('Unable to read the selected report file.');
        }

        const fileBlob = await fileResponse.blob();

        formData.append('reportFile', fileBlob, fileName);
      } else {
        formData.append('reportFile', {
          uri: fileUri,
          name: fileName,
          type: fileType,
        });
      }

      return formData;
    };

    // ========================================
    // SAVE / UPDATE RECORD
    // ========================================

    const handleSaveRecord = async () => {
      if (saving) return;

      if (!validateForm()) return;

      try {
        setSaving(true);

        const savedToken =
          token || (await AsyncStorage.getItem('token'));

        if (!savedToken) {
          Alert.alert('Login Required', 'Please login again.');
          return;
        }

        const payload = buildPayload();

        let requestBody = payload;

        if (
          form.recordType === 'report' &&
          form.report.fileUri
        ) {
          requestBody = await buildReportFormData(payload);
        }

        const response = editingRecord
          ? await apiRequest(
              `/api/medical-records/${editingRecord._id}`,
              'PUT',
              requestBody,
              savedToken
            )
          : await apiRequest(
              '/api/medical-records',
              'POST',
              requestBody,
              savedToken
            );

        if (!response.ok || !response.data?.success) {
          Alert.alert(
            'Unable to Save',
            response.data?.message ||
              `Request failed. Status: ${response.status}`
          );

          return;
        }

        const wasEditing = Boolean(editingRecord);

        setModalVisible(false);
        setEditingRecord(null);
        resetForm();

        await loadMedicalRecords();

        Alert.alert(
          'Saved Successfully',
          wasEditing
            ? 'Your health record has been updated.'
            : 'Your health record has been saved successfully.'
        );
      } catch (error) {
        console.error('Save Medical Record Error:', error);

        Alert.alert(
          'Unable to Save',
          error.message || 'Something went wrong. Please try again.'
        );
      } finally {
        setSaving(false);
      }
    };

    // ========================================
    // OPEN MEDICAL REPORT
    // ========================================

    const openMedicalReport = async (record) => {
      try {
        const fileUrl = record?.report?.fileUrl;

        if (!fileUrl) {
          Alert.alert(
            'Report Not Available',
            'No uploaded report file is available for this record.'
          );

          return;
        }

        await Linking.openURL(fileUrl);
      } catch (error) {
        console.error('Open Medical Report Error:', error);

        Alert.alert(
          'Unable to Open Report',
          'The report could not be opened. Please check your connection and try again.'
        );
      }
    };

    // ========================================
    // OPEN DELETE CONFIRMATION MODAL
    // ========================================

    const handleDeleteRecord = (record) => {
      if (!record?._id) {
        Alert.alert('Error', 'Medical record ID is missing.');
        return;
      }

      if (record.recordType === 'health_profile') {
        Alert.alert(
          'Health Profile',
          'Your initial health profile cannot be deleted from this screen.'
        );

        return;
      }

      if (deleting) return;

      setRecordToDelete(record);

      // Close details modal before opening confirmation modal
      setDetailsVisible(false);

      setDeleteModalVisible(true);
    };

    // ========================================
    // CANCEL DELETE
    // ========================================

    const cancelDeleteRecord = () => {
      if (deleting) return;

      setDeleteModalVisible(false);
      setRecordToDelete(null);
    };

    // ========================================
    // CONFIRM DELETE MEDICAL RECORD
    // ========================================

    const confirmDeleteRecord = async () => {
      if (!recordToDelete?._id || deleting) return;

      const recordId = recordToDelete._id;

      try {
        setDeleting(true);

        const savedToken =
          token || (await AsyncStorage.getItem('token'));

        if (!savedToken) {
          setDeleteModalVisible(false);
          setRecordToDelete(null);

          Alert.alert(
            'Login Required',
            'Your session has expired. Please login again.'
          );

          return;
        }

        console.log('Deleting Medical Record:', recordId);

        const response = await apiRequest(
          `/api/medical-records/${recordId}`,
          'DELETE',
          undefined,
          savedToken
        );

        console.log('Delete Medical Record Response:', response);

        if (!response.ok || !response.data?.success) {
          if (response.status === 401) {
            setDeleteModalVisible(false);
            setRecordToDelete(null);

            Alert.alert(
              'Session Expired',
              'Please login again to continue.'
            );

            return;
          }

          Alert.alert(
            'Unable to Delete',
            response.data?.message ||
              `Delete request failed. Status: ${response.status}`
          );

          return;
        }

        // Remove deleted record from local state immediately
        setRecords((previousRecords) =>
          previousRecords.filter(
            (item) => String(item._id) !== String(recordId)
          )
        );

        // Close all related modals
        setDeleteModalVisible(false);
        setDetailsVisible(false);

        setSelectedRecord(null);
        setRecordToDelete(null);

        setShowAllRecords(false);

        Alert.alert(
          'Record Deleted',
          response.data?.message ||
            'Your medical record has been deleted successfully.'
        );
      } catch (error) {
        console.error('Delete Medical Record Error:', error);

        Alert.alert(
          'Connection Problem',
          error.message ||
            'Unable to delete this record. Please try again.'
        );
      } finally {
        setDeleting(false);
      }
    };

    // ========================================
    // OPEN RECORD DETAILS
    // ========================================

    const openRecordDetails = (record) => {
      setSelectedRecord(record);
      setDetailsVisible(true);
    };

    // ========================================
    // VITAL ITEM
    // ========================================

    const renderVitalItem = (label, value, icon, unit = '') => {
      if (value === null || value === undefined || value === '') {
        return null;
      }

      return (
        <View style={styles.vitalTile} key={label}>
          <View style={styles.vitalIcon}>
            <Ionicons
              name={icon}
              size={18}
              color={COLORS.secondary}
            />
          </View>

          <Text style={styles.vitalLabel}>{label}</Text>

          <Text style={styles.vitalValue}>
            {value}{unit}
          </Text>
        </View>
      );
    };

    // ========================================
    // RECORD DETAILS CONTENT
    // ========================================

    const renderRecordDetails = (record) => {
      if (!record) return null;

      const isHealthProfile =
        record.recordType === 'health_profile';

      const vitals = record.vitals || {};

      const hasBP =
        vitals.systolic != null || vitals.diastolic != null;

      if (isHealthProfile) {
        const profile = getHealthProfileDescription(record);

        return (
          <View style={styles.detailContent}>
            {isMeaningfulValue(record.bloodGroup) && (
              <View style={styles.detailInfoRow}>
                <Text style={styles.detailInfoLabel}>Blood Group</Text>

                <Text style={styles.detailInfoValue}>
                  {record.bloodGroup}
                </Text>
              </View>
            )}

            {hasBP && (
              <View style={styles.profileSection}>
                <Text style={styles.detailSectionTitle}>
                  Blood Pressure
                </Text>

                <Text style={styles.detailInfoValue}>
                  {vitals.systolic ?? '--'} / {vitals.diastolic ?? '--'} mmHg
                </Text>
              </View>
            )}

            {profile.conditions.length > 0 && (
              <View style={styles.profileSection}>
                <Text style={styles.detailSectionTitle}>
                  Health Conditions
                </Text>

                <Text style={styles.detailBodyText}>
                  {formatList(profile.conditions)}
                </Text>
              </View>
            )}

            {profile.allergies.length > 0 && (
              <View style={styles.profileSection}>
                <Text style={styles.detailSectionTitle}>Allergies</Text>

                <Text style={styles.detailBodyText}>
                  {formatList(profile.allergies)}
                </Text>
              </View>
            )}

            {profile.medicines.length > 0 && (
              <View style={styles.profileSection}>
                <Text style={styles.detailSectionTitle}>
                  Current Medicines
                </Text>

                <Text style={styles.detailBodyText}>
                  {formatList(profile.medicines)}
                </Text>
              </View>
            )}

            {profile.notes ? (
              <View style={styles.profileSection}>
                <Text style={styles.detailSectionTitle}>
                  Additional Notes
                </Text>

                <Text style={styles.detailBodyText}>
                  {profile.notes}
                </Text>
              </View>
            ) : null}

            <View style={styles.vitalsGrid}>
              {renderVitalItem(
                'Weight',
                record.weightKg,
                'scale-outline',
                ' kg'
              )}

              {renderVitalItem(
                'Height',
                record.heightCm,
                'resize-outline',
                ' cm'
              )}

              {renderVitalItem(
                'Temperature',
                vitals.temperature,
                'thermometer-outline',
                `°${vitals.temperatureUnit || 'C'}`
              )}
            </View>
          </View>
        );
      }

      return (
        <View style={styles.detailContent}>
          {isMeaningfulValue(record.description) && (
            <View style={styles.profileSection}>
              <Text style={styles.detailSectionTitle}>
                Description
              </Text>

              <Text style={styles.detailBodyText}>
                {record.description}
              </Text>
            </View>
          )}

          {record.medication && (
            <>
              {isMeaningfulValue(record.medication.name) && (
                <View style={styles.profileSection}>
                  <Text style={styles.detailSectionTitle}>
                    Medicine Name
                  </Text>

                  <Text style={styles.detailBodyText}>
                    {record.medication.name}
                  </Text>
                </View>
              )}

              {isMeaningfulValue(record.medication.dosage) && (
                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailInfoLabel}>Dosage</Text>

                  <Text style={styles.detailInfoValue}>
                    {record.medication.dosage}
                  </Text>
                </View>
              )}

              {isMeaningfulValue(record.medication.frequency) && (
                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailInfoLabel}>Frequency</Text>

                  <Text style={styles.detailInfoValue}>
                    {record.medication.frequency}
                  </Text>
                </View>
              )}
            </>
          )}

          {hasBP && (
            <View style={styles.profileSection}>
              <Text style={styles.detailSectionTitle}>
                Blood Pressure
              </Text>

              <Text style={styles.detailInfoValue}>
                {vitals.systolic ?? '--'} / {vitals.diastolic ?? '--'} mmHg
              </Text>
            </View>
          )}

          <View style={styles.vitalsGrid}>
            {renderVitalItem(
              'Weight',
              record.weightKg,
              'scale-outline',
              ' kg'
            )}

            {renderVitalItem(
              'Height',
              record.heightCm,
              'resize-outline',
              ' cm'
            )}

            {renderVitalItem(
              'Blood Sugar',
              vitals.sugarLevel,
              'water-outline',
              ' mg/dL'
            )}

            {renderVitalItem(
              'Temperature',
              vitals.temperature,
              'thermometer-outline',
              `°${vitals.temperatureUnit || 'C'}`
            )}
          </View>

          {record.report?.fileName ? (
            <View style={styles.reportDetailsBox}>
              <View style={styles.reportFileRow}>
                <View style={styles.reportDocumentIcon}>
                  <Ionicons
                    name="document-text-outline"
                    size={24}
                    color={COLORS.secondary}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.reportFileName}>
                    {record.report.fileName}
                  </Text>

                  <Text style={styles.reportFileSubtitle}>
                    Medical report attachment
                  </Text>
                </View>
              </View>

              {record.report.fileUrl ? (
                <TouchableOpacity
                  style={styles.openReportButton}
                  onPress={() => openMedicalReport(record)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="open-outline"
                    size={18}
                    color={COLORS.white}
                  />

                  <Text style={styles.openReportButtonText}>
                    Open Report
                  </Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.helperText}>
                  No uploaded file is available for this record.
                </Text>
              )}
            </View>
          ) : null}
        </View>
      );
    };

    // ========================================
    // RECORD CARD
    // ========================================

    const renderRecordCard = (record) => {
      const isHealthProfile =
        record.recordType === 'health_profile';

      return (
        <TouchableOpacity
          key={record._id}
          style={styles.recordCard}
          activeOpacity={0.85}
          onPress={() => openRecordDetails(record)}
        >
          <View style={styles.recordTopRow}>
            <View
              style={[
                styles.recordIcon,
                { backgroundColor: getRecordColor(record.recordType) },
              ]}
            >
              <Ionicons
                name={getRecordIcon(record.recordType)}
                size={23}
                color={COLORS.primary}
              />
            </View>

            <View style={styles.recordMainInfo}>
              <Text style={styles.recordType}>
                {getRecordLabel(record.recordType)}
              </Text>

              <Text style={styles.recordTitle} numberOfLines={1}>
                {record.title || 'Health Information'}
              </Text>

              <Text style={styles.recordDate}>
                <Ionicons name="calendar-outline" size={11} />
                {' '}{formatDate(record.recordDate || record.createdAt)}
              </Text>
            </View>

            <View style={styles.recordOpenIcon}>
              <Ionicons
                name="document-text-outline"
                size={20}
                color={COLORS.secondary}
              />
            </View>

            <Ionicons
              name="chevron-forward"
              size={19}
              color={COLORS.muted}
            />
          </View>

          <View style={styles.recordCardFooter}>
            <Text style={styles.tapToViewText}>
              Tap to view full details
            </Text>

            {!isHealthProfile && (
              <View style={styles.recordQuickActions}>
                <TouchableOpacity
                  style={styles.quickActionButton}
                  onPress={(event) => {
                    event?.stopPropagation?.();
                    openEditModal(record);
                  }}
                >
                  <Ionicons
                    name="create-outline"
                    size={17}
                    color={COLORS.primary}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.quickActionButton}
                  onPress={(event) => {
                    event?.stopPropagation?.();
                    handleDeleteRecord(record);
                  }}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={COLORS.danger}
                  />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </TouchableOpacity>
      );
    };

    // ========================================
    // LOADING SCREEN
    // ========================================

    if (loading && records.length === 0) {
      return (
        <SafeAreaView style={styles.loadingContainer}>
          <StatusBar
            backgroundColor={COLORS.background}
            barStyle="dark-content"
          />

          <ActivityIndicator size="large" color={COLORS.primary} />

          <Text style={styles.loadingText}>
            Loading your medical records...
          </Text>

          <Text style={styles.loadingSubText}>
            Please wait a moment.
          </Text>
        </SafeAreaView>
      );
    }

    // ========================================
    // MAIN UI
    // ========================================

    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          backgroundColor={COLORS.background}
          barStyle="dark-content"
        />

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

          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>My Medical Records</Text>

            <Text style={styles.headerSubtitle}>
              Your health information in one place
            </Text>
          </View>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={loadMedicalRecords}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : (
              <Ionicons
                name="refresh-outline"
                size={22}
                color={COLORS.primary}
              />
            )}
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* INTRODUCTION */}

          <View style={styles.introCard}>
            <View style={styles.introIcon}>
              <Ionicons
                name="heart-circle-outline"
                size={31}
                color={COLORS.secondary}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.introTitle}>
                Your Health, Your Records
              </Text>

              <Text style={styles.introDescription}>
                Keep your medical information organized and accessible whenever
                you need it.
              </Text>
            </View>
          </View>

          {/* SUMMARY */}

          <View style={styles.summaryCard}>
            <View>
              <Text style={styles.summaryNumber}>
                {records.length}
              </Text>

              <Text style={styles.summaryLabel}>
                Total Saved Health Records
              </Text>
            </View>

            <View style={styles.summaryIcon}>
              <Ionicons
                name="folder-open-outline"
                size={30}
                color={COLORS.white}
              />
            </View>
          </View>

          {/* ADD RECORD */}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Add Health Information
            </Text>

            <Text style={styles.sectionSubtitle}>
              Select the type of information you want to save.
            </Text>

            <View style={styles.addGrid}>
              {RECORD_TYPES.map((item) => (
                <TouchableOpacity
                  key={item.value}
                  style={styles.addCard}
                  onPress={() => openAddModal(item.value)}
                  activeOpacity={0.8}
                >
                  <View style={styles.addIcon}>
                    <Ionicons
                      name={item.icon}
                      size={22}
                      color={COLORS.secondary}
                    />
                  </View>

                  <Text style={styles.addCardText}>
                    {item.label}
                  </Text>

                  <Ionicons
                    name="add-circle"
                    size={19}
                    color={COLORS.secondary}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* SAVED RECORDS */}

          <View style={styles.section}>
            <View style={styles.recordsHeadingRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>
                  Saved Medical Records
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Tap any record to open its complete details.
                </Text>
              </View>

              <View style={styles.recordCountBadge}>
                <Text style={styles.recordCountText}>
                  {filteredRecords.length}
                </Text>
              </View>
            </View>

            {/* FILTERS */}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterContainer}
            >
              {[
                { value: 'all', label: 'All' },
                ...RECORD_TYPES.map((item) => ({
                  value: item.value,
                  label: item.shortLabel,
                })),
              ].map((item) => (
                <TouchableOpacity
                  key={item.value}
                  style={[
                    styles.filterButton,
                    selectedFilter === item.value && styles.activeFilter,
                  ]}
                  onPress={() => {
                    setSelectedFilter(item.value);
                    setShowAllRecords(false);
                  }}
                >
                  <Text
                    style={[
                      styles.filterText,
                      selectedFilter === item.value &&
                        styles.activeFilterText,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* RECORD LIST */}

            {loading ? (
              <ActivityIndicator
                color={COLORS.primary}
                style={{ marginVertical: 25 }}
              />
            ) : filteredRecords.length > 0 ?
             (            <>
              {visibleRecords.map(renderRecordCard)}

              {filteredRecords.length > 6 && (
                <TouchableOpacity
                  style={styles.viewAllButton}
                  onPress={() =>
                    setShowAllRecords((previous) => !previous)
                  }
                  activeOpacity={0.8}
                >
                  <Text style={styles.viewAllButtonText}>
                    {showAllRecords
                      ? 'Show Less'
                      : `View All ${filteredRecords.length} Records`}
                  </Text>

                  <Ionicons
                    name={showAllRecords ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={COLORS.secondary}
                  />
                </TouchableOpacity>
              )}
            </>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons
                  name="folder-open-outline"
                  size={42}
                  color={COLORS.secondary}
                />
              </View>

              <Text style={styles.emptyTitle}>
                No Medical Records Found
              </Text>

              <Text style={styles.emptyDescription}>
                No records are available in this category. Add your health
                information to see it here.
              </Text>

              <TouchableOpacity
                style={styles.emptyAddButton}
                onPress={() =>
                  openAddModal(
                    selectedFilter === 'all'
                      ? 'condition'
                      : selectedFilter
                  )
                }
              >
                <Ionicons
                  name="add"
                  size={18}
                  color={COLORS.white}
                />

                <Text style={styles.emptyAddButtonText}>
                  Add Health Record
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* PRIVACY */}

        <View style={styles.privacyCard}>
          <Ionicons
            name="shield-checkmark-outline"
            size={23}
            color={COLORS.success}
          />

          <Text style={styles.privacyText}>
            Your medical information is personal. Only share your records
            with trusted healthcare professionals.
          </Text>
        </View>

        {/* FOOTER */}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            DPDRS • Your Health Companion
          </Text>
        </View>
      </ScrollView>

      {/* ======================================
          RECORD DETAILS MODAL
      ====================================== */}

      <Modal
        visible={detailsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailsVisible(false)}
      >
        <View style={styles.modalBackground}>
          <View style={styles.detailsModalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Record Details</Text>

                <Text style={styles.modalSubtitle}>
                  Complete saved health information
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setDetailsVisible(false)}
              >
                <Ionicons
                  name="close-circle"
                  size={29}
                  color={COLORS.muted}
                />
              </TouchableOpacity>
            </View>

            {selectedRecord && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 15 }}
              >
                <View style={styles.detailsHeaderCard}>
                  <View
                    style={[
                      styles.detailsHeaderIcon,
                      {
                        backgroundColor: getRecordColor(
                          selectedRecord.recordType
                        ),
                      },
                    ]}
                  >
                    <Ionicons
                      name={getRecordIcon(selectedRecord.recordType)}
                      size={28}
                      color={COLORS.primary}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailsHeaderType}>
                      {getRecordLabel(selectedRecord.recordType)}
                    </Text>

                    <Text style={styles.detailsHeaderTitle}>
                      {selectedRecord.title || 'Health Information'}
                    </Text>

                    <Text style={styles.detailsHeaderDate}>
                      {formatDate(
                        selectedRecord.recordDate ||
                        selectedRecord.createdAt
                      )}
                    </Text>
                  </View>
                </View>

                {renderRecordDetails(selectedRecord)}

                {selectedRecord.recordType !== 'health_profile' && (
                  <View style={styles.detailsActions}>
                    <TouchableOpacity
                      style={styles.detailsEditButton}
                      onPress={() => openEditModal(selectedRecord)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={18}
                        color={COLORS.white}
                      />

                      <Text style={styles.detailsActionText}>
                        Edit Record
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.detailsDeleteButton}
                      onPress={() => handleDeleteRecord(selectedRecord)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={COLORS.danger}
                      />

                      <Text style={styles.detailsDeleteText}>
                        Delete
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ======================================
          CUSTOM DELETE CONFIRMATION MODAL
          Works on Expo Web and Mobile
      ====================================== */}

      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={cancelDeleteRecord}
      >
        <View style={styles.modalBackground}>
          <View style={styles.deleteModalCard}>
            <View style={styles.deleteModalIcon}>
              <Ionicons
                name="trash-outline"
                size={30}
                color={COLORS.danger}
              />
            </View>

            <Text style={styles.deleteModalTitle}>
              Delete Medical Record?
            </Text>

            <Text style={styles.deleteModalDescription}>
              Are you sure you want to delete
              {' '}
              <Text style={styles.deleteRecordName}>
                "{recordToDelete?.title || 'this record'}"
              </Text>
              ?
              {'\n\n'}
              This action cannot be undone.
            </Text>

            <View style={styles.deleteModalActions}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                onPress={cancelDeleteRecord}
                disabled={deleting}
                activeOpacity={0.8}
              >
                <Text style={styles.deleteCancelText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.deleteConfirmButton,
                  deleting && styles.deleteButtonDisabled,
                ]}
                onPress={confirmDeleteRecord}
                disabled={deleting}
                activeOpacity={0.8}
              >
                {deleting ? (
                  <ActivityIndicator
                    size="small"
                    color={COLORS.white}
                  />
                ) : (
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={COLORS.white}
                  />
                )}

                <Text style={styles.deleteConfirmText}>
                  {deleting ? 'Deleting...' : 'Delete'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ======================================
          ADD / EDIT MODAL
      ====================================== */}

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!saving) {
            setModalVisible(false);
            setErrors({});
          }
        }}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  {editingRecord
                    ? 'Update Information'
                    : 'Add Information'}
                </Text>

                <Text style={styles.modalSubtitle}>
                  Enter your health information below.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => {
                  if (!saving) {
                    setModalVisible(false);
                    setErrors({});
                  }
                }}
                disabled={saving}
              >
                <Ionicons
                  name="close-circle"
                  size={28}
                  color={COLORS.muted}
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* CATEGORY */}

              <Text style={styles.inputLabel}>
                Record Category
              </Text>

              <View style={styles.typeSelector}>
                {RECORD_TYPES.map((item) => (
                  <TouchableOpacity
                    key={item.value}
                    style={[
                      styles.typeOption,
                      form.recordType === item.value &&
                        styles.typeOptionActive,
                    ]}
                    onPress={() => {
                      updateField('recordType', item.value);
                      setErrors({});
                    }}
                  >
                    <Text
                      style={[
                        styles.typeOptionText,
                        form.recordType === item.value &&
                          styles.typeOptionTextActive,
                      ]}
                    >
                      {item.shortLabel}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* CONDITION */}

              {form.recordType === 'condition' && (
                <>
                  <Text style={styles.inputLabel}>Health Condition</Text>

                  <View style={styles.typeSelector}>
                    {CONDITION_OPTIONS.map((option) => (
                      <TouchableOpacity
                        key={option}
                        style={[
                          styles.typeOption,
                          form.condition === option &&
                            styles.typeOptionActive,
                        ]}
                        onPress={() => {
                          updateField('condition', option);
                          setErrors((previous) => ({
                            ...previous,
                            conditionOther: '',
                          }));
                        }}
                      >
                        <Text
                          style={[
                            styles.typeOptionText,
                            form.condition === option &&
                              styles.typeOptionTextActive,
                          ]}
                        >
                          {option}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {form.condition === 'Other' && (
                    <>
                      <TextInput
                        style={getInputStyle('conditionOther')}
                        placeholder="Enter another health condition"
                        placeholderTextColor={COLORS.muted}
                        value={form.conditionOther}
                        onChangeText={(value) =>
                          updateField('conditionOther', value)
                        }
                      />

                      {renderError('conditionOther')}
                    </>
                  )}

                  <Text style={styles.helperText}>
                    Choose None if you do not have a known health condition.
                  </Text>
                </>
              )}

              {/* ALLERGY */}

              {form.recordType === 'allergy' && (
                <>
                  <Text style={styles.inputLabel}>Allergy</Text>

                  <View style={styles.typeSelector}>
                    {ALLERGY_OPTIONS.map((option) => (
                      <TouchableOpacity
                        key={option}
                        style={[
                          styles.typeOption,
                          form.allergy === option &&
                            styles.typeOptionActive,
                        ]}
                        onPress={() => {
                          updateField('allergy', option);
                          setErrors((previous) => ({
                            ...previous,
                            allergyOther: '',
                          }));
                        }}
                      >
                        <Text
                          style={[
                            styles.typeOptionText,
                            form.allergy === option &&
                              styles.typeOptionTextActive,
                          ]}
                        >
                          {option}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {form.allergy === 'Other' && (
                    <>
                      <TextInput
                        style={getInputStyle('allergyOther')}
                        placeholder="Enter another allergy"
                        placeholderTextColor={COLORS.muted}
                        value={form.allergyOther}
                        onChangeText={(value) =>
                          updateField('allergyOther', value)
                        }
                      />

                      {renderError('allergyOther')}
                    </>
                  )}

                  <Text style={styles.helperText}>
                    Choose None if you do not have any known allergies.
                  </Text>
                </>
              )}

              {/* MEDICATION */}

              {form.recordType === 'medication' && (
                <>
                  <Text style={styles.inputLabel}>
                    Medicine Name *
                  </Text>

                  <TextInput
                    style={getInputStyle('medication.name')}
                    placeholder="Example: Paracetamol"
                    placeholderTextColor={COLORS.muted}
                    value={form.medication.name}
                    onChangeText={(value) =>
                      updateNestedField('medication', 'name', value)
                    }
                  />

                  {renderError('medication.name')}

                  <Text style={styles.inputLabel}>Dosage</Text>

                  <TextInput
                    style={styles.input}
                    placeholder="Example: 500 mg"
                    placeholderTextColor={COLORS.muted}
                    value={form.medication.dosage}
                    onChangeText={(value) =>
                      updateNestedField('medication', 'dosage', value)
                    }
                  />

                  <Text style={styles.inputLabel}>Frequency</Text>

                  <TextInput
                    style={styles.input}
                    placeholder="Example: Twice a day"
                    placeholderTextColor={COLORS.muted}
                    value={form.medication.frequency}
                    onChangeText={(value) =>
                      updateNestedField('medication', 'frequency', value)
                    }
                  />
                </>
              )}

              {/* VITALS */}

              {form.recordType === 'vital' && (
                <>
                  <Text style={styles.formSectionHeading}>
                    Blood Pressure
                  </Text>

                  <Text style={styles.inputLabel}>
                    Systolic (Upper Number)
                  </Text>

                  <TextInput
                    style={getInputStyle('vitals.systolic')}
                    placeholder="Example: 120"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="numeric"
                    value={form.vitals.systolic}
                    onChangeText={(value) =>
                      updateNestedField('vitals', 'systolic', value)
                    }
                  />

                  {renderError('vitals.systolic')}

                  <Text style={styles.inputLabel}>
                    Diastolic (Lower Number)
                  </Text>

                  <TextInput
                    style={getInputStyle('vitals.diastolic')}
                    placeholder="Example: 80"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="numeric"
                    value={form.vitals.diastolic}
                    onChangeText={(value) =>
                      updateNestedField('vitals', 'diastolic', value)
                    }
                  />

                  {renderError('vitals.diastolic')}

                  <Text style={styles.helperText}>
                    If you enter blood pressure, enter both numbers.
                  </Text>

                  <Text style={styles.formSectionHeading}>
                    Other Measurements
                  </Text>

                  <Text style={styles.inputLabel}>
                    Blood Sugar (mg/dL)
                  </Text>

                  <TextInput
                    style={getInputStyle('vitals.sugarLevel')}
                    placeholder="Example: 100"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    value={form.vitals.sugarLevel}
                    onChangeText={(value) =>
                      updateNestedField('vitals', 'sugarLevel', value)
                    }
                  />

                  {renderError('vitals.sugarLevel')}

                  <Text style={styles.inputLabel}>Weight (kg)</Text>

                  <TextInput
                    style={getInputStyle('vitals.weightKg')}
                    placeholder="Example: 65"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    value={form.vitals.weightKg}
                    onChangeText={(value) =>
                      updateNestedField('vitals', 'weightKg', value)
                    }
                  />

                  {renderError('vitals.weightKg')}

                  <Text style={styles.inputLabel}>Height (cm)</Text>

                  <TextInput
                    style={getInputStyle('vitals.heightCm')}
                    placeholder="Example: 165"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    value={form.vitals.heightCm}
                    onChangeText={(value) =>
                      updateNestedField('vitals', 'heightCm', value)
                    }
                  />

                  {renderError('vitals.heightCm')}

                  <Text style={styles.inputLabel}>
                    Body Temperature (°C)
                  </Text>

                  <TextInput
                    style={getInputStyle('vitals.temperature')}
                    placeholder="Example: 37"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    value={form.vitals.temperature}
                    onChangeText={(value) =>
                      updateNestedField('vitals', 'temperature', value)
                    }
                  />

                  {renderError('vitals.temperature')}
                  {renderError('vitals')}

                  <Text style={styles.helperText}>
                    Enter at least one actual measured value.
                  </Text>
                </>
              )}

              {/* REPORT */}

              {form.recordType === 'report' && (
                <>
                  <Text style={styles.inputLabel}>
                    Upload Medical Report *
                  </Text>

                  <TouchableOpacity
                    style={[
                      styles.uploadButton,
                      errors['report.fileName'] &&
                        styles.uploadButtonError,
                    ]}
                    onPress={pickReportFile}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={29}
                      color={COLORS.secondary}
                    />

                    <Text style={styles.uploadButtonTitle}>
                      Choose PDF, JPG or PNG
                    </Text>

                    <Text style={styles.uploadButtonSubtitle}>
                      Select a report from your device
                    </Text>
                  </TouchableOpacity>

                  {renderError('report.fileName')}

                  {form.report.fileName ? (
                    <View style={styles.selectedFile}>
                      <Ionicons
                        name="document-attach-outline"
                        size={22}
                        color={COLORS.success}
                      />

                      <Text
                        style={styles.selectedFileName}
                        numberOfLines={2}
                      >
                        {form.report.fileName}
                      </Text>

                      <TouchableOpacity
                        onPress={() =>
                          updateField('report', {
                            fileName: '',
                            fileUri: '',
                            fileType: '',
                          })
                        }
                      >
                        <Ionicons
                          name="close-circle"
                          size={22}
                          color={COLORS.danger}
                        />
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  <Text style={styles.helperText}>
                    Supported formats: PDF, JPG, JPEG and PNG. Maximum size:
                    10 MB. The selected file will be uploaded when you save
                    the record.
                  </Text>
                </>
              )}

              {/* CARE NOTE */}

              {form.recordType === 'care_note' && (
                <>
                  <Text style={styles.inputLabel}>
                    Your Health Note *
                  </Text>

                  <TextInput
                    style={[
                      styles.input,
                      styles.textArea,
                      errors.careNote && styles.inputError,
                    ]}
                    placeholder="Write something important about your health..."
                    placeholderTextColor={COLORS.muted}
                    value={form.careNote}
                    onChangeText={(value) =>
                      updateField('careNote', value)
                    }
                    multiline
                    textAlignVertical="top"
                    maxLength={2000}
                  />

                  {renderError('careNote')}

                  <Text style={styles.helperText}>
                    Add symptoms, health updates or other useful information.
                  </Text>
                </>
              )}

              {/* SAVE */}

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  saving && { opacity: 0.7 },
                ]}
                onPress={handleSaveRecord}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <ActivityIndicator color={COLORS.white} />

                    <Text style={styles.saveButtonText}>
                      Saving...
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons
                      name="save-outline"
                      size={19}
                      color={COLORS.white}
                    />

                    <Text style={styles.saveButtonText}>
                      {editingRecord ? 'Update Record' : 'Save Record'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => {
                  if (!saving) {
                    setModalVisible(false);
                    setErrors({});
                  }
                }}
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

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    paddingBottom: 25,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },

  loadingText: {
    marginTop: 13,
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },

  loadingSubText: {
    marginTop: 5,
    color: COLORS.muted,
    fontSize: 12,
  },

  // HEADER

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    paddingHorizontal: 17,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerText: {
    flex: 1,
    marginLeft: 12,
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
  },

  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },

  refreshButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // INTRO

  introCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    margin: 18,
    padding: 17,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 13,
  },

  introIcon: {
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  introTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },

  introDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },

  // SUMMARY

  summaryCard: {
    marginHorizontal: 18,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 19,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  summaryNumber: {    fontSize: 30,
    color: COLORS.white,
    fontWeight: '800',
  },

  summaryLabel: {
    fontSize: 12,
    color: '#EAF5F8',
    marginTop: 4,
  },

  summaryIcon: {
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.17)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // SECTIONS

  section: {
    marginHorizontal: 18,
    marginTop: 25,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
    marginBottom: 14,
  },

  recordsHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  recordCountBadge: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  recordCountText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 13,
  },

  // ADD GRID

  addGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },

  addCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  addIcon: {
    width: 37,
    height: 37,
    borderRadius: 11,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  addCardText: {
    flex: 1,
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '700',
  },

  // FILTER

  filterContainer: {
    gap: 8,
    paddingBottom: 14,
  },

  filterButton: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  activeFilter: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  filterText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },

  activeFilterText: {
    color: COLORS.white,
  },

  // RECORD CARD

  recordCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 11,
  },

  recordTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  recordIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },

  recordMainInfo: {
    flex: 1,
  },

  recordType: {
    color: COLORS.secondary,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },

  recordTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },

  recordDate: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },

  recordOpenIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  recordCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
    marginTop: 12,
  },

  tapToViewText: {
    color: COLORS.secondary,
    fontSize: 10,
    fontWeight: '700',
  },

  recordQuickActions: {
    flexDirection: 'row',
    gap: 8,
  },

  quickActionButton: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },

  viewAllButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 3,
  },

  viewAllButtonText: {
    color: COLORS.secondary,
    fontSize: 12,
    fontWeight: '800',
  },

  // EMPTY STATE

  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 27,
    alignItems: 'center',
  },

  emptyIcon: {
    width: 70,
    height: 70,
    borderRadius: 22,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  emptyTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 13,
  },

  emptyDescription: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 7,
  },

  emptyAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 16,
  },

  emptyAddButtonText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '800',
  },

  // PRIVACY

  privacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.lightGreen,
    padding: 14,
    marginHorizontal: 18,
    marginTop: 24,
    borderRadius: 12,
  },

  privacyText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
    color: COLORS.text,
  },

  // FOOTER

  footer: {
    alignItems: 'center',
    padding: 25,
    marginTop: 10,
  },

  footerText: {
    color: COLORS.muted,
    fontSize: 11,
  },

  // MODALS

  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(15,45,65,0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },

  modalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 19,
  },

  detailsModalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 19,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 17,
  },

  modalTitle: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: '800',
  },

  modalSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  // DELETE CONFIRMATION MODAL

  deleteModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
  },

  deleteModalIcon: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: COLORS.lightPink,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },

  deleteModalTitle: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },

  deleteModalDescription: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 10,
  },

  deleteRecordName: {
    fontWeight: '800',
    color: COLORS.text,
  },

  deleteModalActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 22,
  },

  deleteCancelButton: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  deleteCancelText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '800',
  },

  deleteConfirmButton: {
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },

  deleteButtonDisabled: {
    opacity: 0.65,
  },

  deleteConfirmText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },

  // DETAILS MODAL

  detailsHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 13,
    padding: 13,
    gap: 12,
    marginBottom: 15,
  },

  detailsHeaderIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  detailsHeaderType: {
    color: COLORS.secondary,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },

  detailsHeaderTitle: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 3,
  },

  detailsHeaderDate: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },

  detailContent: {
    gap: 12,
  },

  profileSection: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 11,
    gap: 6,
  },

  detailSectionTitle: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },

  detailBodyText: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 19,
  },

  detailInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  detailInfoLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },

  detailInfoValue: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
    textAlign: 'right',
  },

  detailsActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },

  detailsEditButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    padding: 13,
  },

  detailsActionText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },

  detailsDeleteButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.lightPink,
    borderRadius: 10,
    paddingHorizontal: 15,
  },

  detailsDeleteText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '800',
  },

  // VITALS

  vitalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },

  vitalTile: {
    width: '48%',
    flexGrow: 1,
    minWidth: '45%',
    backgroundColor: COLORS.lightBlue,
    borderRadius: 11,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  vitalIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 7,
  },

  vitalLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '600',
  },

  vitalValue: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },

  // REPORT

  reportDetailsBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    marginTop: 5,
  },

  reportFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  reportDocumentIcon: {
    width: 43,
    height: 43,
    borderRadius: 11,
    backgroundColor: COLORS.lightBlue,
    justifyContent: 'center',
    alignItems: 'center',
  },

  reportFileName: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '800',
  },

  reportFileSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },

  openReportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 9,
    marginTop: 13,
  },

  openReportButtonText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },

  // FORM

  inputLabel: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 7,
  },

  formSectionHeading: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 20,
    marginBottom: 3,
  },

  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 12,
  },

  inputError: {
    borderColor: COLORS.danger,
    borderWidth: 1.5,
  },

  errorText: {
    color: COLORS.danger,
    fontSize: 10,
    marginTop: 5,
    marginLeft: 3,
  },

  textArea: {
    minHeight: 105,
    textAlignVertical: 'top',
  },

  helperText: {
    fontSize: 10,
    lineHeight: 16,
    color: COLORS.muted,
    marginTop: 7,
  },

  typeSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },

  typeOption: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  typeOptionActive: {
    backgroundColor: COLORS.lightBlue,
    borderColor: COLORS.secondary,
  },

  typeOptionText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '600',
  },

  typeOptionTextActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },

  // REPORT UPLOAD

  uploadButton: {
    backgroundColor: COLORS.lightBlue,
    borderWidth: 1,
    borderColor: COLORS.secondary,
    borderStyle: 'dashed',
    borderRadius: 13,
    padding: 20,
    alignItems: 'center',
    gap: 7,
  },

  uploadButtonError: {
    borderColor: COLORS.danger,
  },

  uploadButtonTitle: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '800',
  },

  uploadButtonSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
  },

  selectedFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.lightGreen,
    padding: 11,
    borderRadius: 10,
    marginTop: 12,
  },

  selectedFileName: {
    flex: 1,
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '600',
  },

  // BUTTONS

  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    padding: 15,
    marginTop: 23,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },

  saveButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },

  cancelButton: {
    padding: 13,
    alignItems: 'center',
    marginTop: 5,
  },

  cancelButtonText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
});

export default MedicalRecordsScreen;