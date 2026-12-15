import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image,
  Modal, TextInput, Alert, ActivityIndicator, StatusBar, SafeAreaView,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { apiRequest } from '../../api/client';

const C = {
  primary: '#8065A5', secondary: '#A18ABD', bg: '#F7F4EE',
  white: '#FFFFFF', text: '#59466F', muted: '#777080',
  border: '#E8E0ED', pale: '#F0EAF7', green: '#648B78',
  warning: '#C89555', danger: '#C96B70',
};

const SELF_CARE = [
  { id: '1', icon: 'water-outline', title: 'Stay Hydrated', tag: 'DAILY HABIT',
    description: 'Drink water regularly throughout the day.',
    detail: 'Keep a water bottle nearby and drink water regularly. Your hydration needs may vary depending on activity and health.',
    color: '#E5F4FC', iconColor: '#2586B8' },
  { id: '2', icon: 'moon-outline', title: 'Quality Sleep', tag: 'REST & RECOVERY',
    description: 'Maintain a regular sleeping routine.',
    detail: 'Try to sleep and wake up at consistent times. Keep your bedroom comfortable and reduce screen use before bedtime.',
    color: '#EFEBFA', iconColor: '#7962B2' },
  { id: '3', icon: 'heart-outline', title: 'Monitor Your BP', tag: 'HEALTH CHECK',
    description: 'Track blood pressure when recommended.',
    detail: 'If your doctor has recommended monitoring your blood pressure, record readings and share unusual results with them.',
    color: '#FCEBED', iconColor: '#D65C72' },
  { id: '4', icon: 'shield-checkmark-outline', title: 'Avoid Allergens', tag: 'STAY SAFE',
    description: 'Be careful around known allergy triggers.',
    detail: 'Check food labels and avoid substances that have previously caused allergic reactions. Follow your doctor’s advice.',
    color: '#E9F6EC', iconColor: '#39945B' },
];

const initials = (name = '') => String(name).trim().split(/\s+/).filter(Boolean)
  .slice(0, 2).map(part => part[0].toUpperCase()).join('');

const cleanValue = value => {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return [...new Set(values.map(v => String(v).trim()).filter(v => v && v.toLowerCase() !== 'none'))].join(', ');
};

const extractPatientData = records => {
  const health = records.find(r => r.recordType === 'health_profile');
  const profile = health?.healthProfile || {};
  const vitals = health?.vitals || {};
  const conditions = [cleanValue(profile.existingConditions)];
  const allergies = [cleanValue(profile.allergies)];
  const medications = [cleanValue(profile.currentMedications)];

  records.forEach(record => {
    if (record.recordType === 'condition') conditions.push(cleanValue(record.healthProfile?.existingConditions) || record.title);
    if (record.recordType === 'allergy') allergies.push(cleanValue(record.healthProfile?.allergies) || record.title);
    if (record.recordType === 'medication') medications.push(cleanValue(record.healthProfile?.currentMedications) || record.medication?.name || record.title);
  });

  const joinUnique = arr => [...new Set(arr.filter(Boolean))].join(', ');
  const careNote = records.find(r => r.recordType === 'care_note');
  return {
    existingConditions: joinUnique(conditions),
    allergies: joinUnique(allergies),
    currentMedications: joinUnique(medications),
    careNote: careNote?.description || '',
    bloodGroup: health?.bloodGroup || '',
    bloodPressure: vitals.systolic && vitals.diastolic ? `${vitals.systolic}/${vitals.diastolic}` : '',
    weight: health?.weightKg != null ? String(health.weightKg) : '',
    height: health?.heightCm != null ? String(health.heightCm) : '',
    temperature: vitals.temperature != null ? `${vitals.temperature}°${vitals.temperatureUnit || 'C'}` : '',
  };
};

const dateLabel = value => {
  if (!value) return 'Date not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
};

const predictionTitle = item => {
  const data = item?.predictionData || {};
  const results = item?.results || data.results || [];
  const first = Array.isArray(results) ? results[0] : null;
  return first?.disease || first?.diseaseName || first?.name || first?.condition ||
    data?.predictedDisease || data?.disease || 'Prediction result';
};

const PatientDashboard = ({ navigation }) => {
  const [user, setUser] = useState(null);
  const [records, setRecords] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [predictionTotal, setPredictionTotal] = useState(0);
  const [health, setHealth] = useState({
    existingConditions: '', allergies: '', currentMedications: '', careNote: '',
    bloodGroup: '', bloodPressure: '', weight: '', height: '', temperature: '',
  });
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [noteVisible, setNoteVisible] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [selectedTip, setSelectedTip] = useState(null);
  const [tipVisible, setTipVisible] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);

  const clearSession = async () => AsyncStorage.multiRemove(['token', 'user', 'isProfileComplete']);
  const goToLogin = () => navigation.reset({ index: 0, routes: [{ name: 'Login' }] });

  const loadDashboard = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      const token = await AsyncStorage.getItem('token');
      const storedUser = await AsyncStorage.getItem('user');
      if (!token) {
        await clearSession();
        goToLogin();
        return;
      }
      if (storedUser) {
        try { setUser(JSON.parse(storedUser)); } catch (e) { console.log('User parsing error:', e.message); }
      }

      const [recordsRes, appointmentsRes, historyRes, notificationsRes] = await Promise.all([
        apiRequest('/api/medical-records', 'GET', undefined, token),
        apiRequest('/api/appointments/my', 'GET', undefined, token),
        apiRequest('/api/disease-prediction/history?page=1&limit=3', 'GET', undefined, token),
        apiRequest('/api/notifications', 'GET', undefined, token),
      ]);

      if (recordsRes?.status === 401 || appointmentsRes?.status === 401 ||
          historyRes?.status === 401 || notificationsRes?.status === 401) {
        await clearSession();
        Alert.alert('Session Expired', 'Please login again.');
        goToLogin();
        return;
      }

      if (recordsRes?.ok && recordsRes.data?.success) {
        const list = Array.isArray(recordsRes.data.records) ? recordsRes.data.records : [];
        setRecords(list);
        const patientData = extractPatientData(list);
        setHealth(patientData);
        setNoteText(patientData.careNote);
      } else {
        throw new Error(recordsRes?.data?.message || 'Unable to load medical records.');
      }

      if (appointmentsRes?.ok && appointmentsRes.data?.success) {
        setAppointments(Array.isArray(appointmentsRes.data.appointments) ? appointmentsRes.data.appointments : []);
      }

      if (historyRes?.ok && historyRes.data?.success) {
        const list = Array.isArray(historyRes.data.predictions) ? historyRes.data.predictions : [];
        setPredictions(list.slice(0, 3));
        setPredictionTotal(Number(historyRes.data.total) || list.length);
      } else {
        // Prediction history is an additional dashboard feature; other sections remain usable.
        setPredictions([]);
        setPredictionTotal(0);
        if (historyRes?.status && historyRes.status !== 404) {
          console.log('Prediction history unavailable:', historyRes.data?.message || historyRes.status);
        }
      }

      if (notificationsRes?.ok) {
        const data = notificationsRes.data;
        const list = data?.notifications || data?.data?.notifications || data?.data || [];
        if (Array.isArray(list)) setUnread(list.filter(n => !n.isRead).length);
      }
    } catch (error) {
      console.error('Dashboard loading error:', error);
      Alert.alert('Unable to Load Dashboard', error.message || 'Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [navigation]);

  useEffect(() => { loadDashboard(true); }, [loadDashboard]);
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => loadDashboard(false));
    return unsubscribe;
  }, [navigation, loadDashboard]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboard(false);
  };

  const openProfile = () => navigation.navigate('PatientProfile');
  const openMedicalRecords = () => navigation.navigate('MedicalRecords');
  const openSymptoms = () => navigation.navigate('DiseasePrediction');
  const openAppointments = () => navigation.navigate('MyAppointments');
  const openDoctors = () => navigation.navigate('DoctorDirectory');
  const openBookAppointment = () => navigation.navigate('DoctorDirectory');
  const openHistory = () => navigation.navigate('PredictionHistory');

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());

  const upcomingAppointments = useMemo(() => appointments
    .filter(a => ['pending', 'confirmed'].includes(String(a.status).toLowerCase()) &&
      String(a.appointmentDate || '').slice(0, 10) >= today)
    .sort((a, b) => String(a.appointmentDate).localeCompare(String(b.appointmentDate))), [appointments, today]);

  const saveCareNote = async () => {
    if (savingNote) return;
    const trimmed = noteText.trim();
    if (!trimmed) {
      Alert.alert('Empty Note', 'Please write something before saving.');
      return;
    }
    try {
      setSavingNote(true);
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        await clearSession();
        goToLogin();
        return;
      }
      const existing = records.find(r => r.recordType === 'care_note');
      const payload = { recordType: 'care_note', title: 'Care & Health Note', description: trimmed };
      const response = existing?._id
        ? await apiRequest(`/api/medical-records/${existing._id}`, 'PUT', payload, token)
        : await apiRequest('/api/medical-records', 'POST', payload, token);
      if (response?.status === 401) {
        await clearSession();
        Alert.alert('Session Expired', 'Please login again.');
        goToLogin();
        return;
      }
      if (!response?.ok || !response.data?.success) {
        throw new Error(response?.data?.message || 'Unable to save your health note.');
      }
      setNoteVisible(false);
      await loadDashboard(false);
      Alert.alert('Saved Successfully', 'Your health note has been saved in your medical records.');
    } catch (error) {
      Alert.alert('Could Not Save', error.message || 'Unable to save your health note.');
    } finally {
      setSavingNote(false);
    }
  };

  const performLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const token = await AsyncStorage.getItem('token');
      if (token) {
        try { await apiRequest('/api/auth/logout', 'POST', undefined, token); }
        catch (e) { console.log('Backend logout request failed:', e.message); }
      }
    } finally {
      try { await clearSession(); } catch (e) { console.log('Session cleanup error:', e.message); }
      setLogoutVisible(false);
      goToLogin();
      setLoggingOut(false);
    }
  };

  const patientName = user?.fullName || user?.name || 'Patient';
  const avatar = user?.avatarUrl || user?.profileImage;

  if (loading) {
    return <SafeAreaView style={styles.loading}><ActivityIndicator size="large" color={C.secondary} />
      <Text style={styles.loadingText}>Loading your dashboard...</Text></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={C.bg} barStyle="dark-content" />
      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>DPDRS</Text>
            <Text style={styles.brandSub}>YOUR HEALTH COMPANION</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconButton} onPress={() => navigation.navigate('Notifications')}>
              <Ionicons name="notifications-outline" size={22} color={C.primary} />
              {unread > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text></View>}
            </TouchableOpacity>
            <TouchableOpacity onPress={openProfile} style={styles.avatarWrap}>
              {avatar ? <Image source={{ uri: avatar }} style={styles.avatar} /> :
                <View style={styles.avatarFallback}><Text style={styles.avatarInitials}>{initials(patientName)}</Text></View>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutIcon} onPress={() => setLogoutVisible(true)} disabled={loggingOut}>
              <Ionicons name="log-out-outline" size={21} color={C.danger} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroAvatar}>
              {avatar ? <Image source={{ uri: avatar }} style={styles.heroAvatarImage} /> :
                <Text style={styles.heroAvatarText}>{initials(patientName)}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>WELCOME BACK</Text>
              <Text style={styles.heroName}>{patientName}</Text>
            </View>
            <Ionicons name="heart" size={25} color="#E9DDF5" />
          </View>
          <Text style={styles.heroTitle}>Your health journey, made easier.</Text>
          <Text style={styles.heroDesc}>Review your health information, explore care options and keep track of your appointments.</Text>
          <TouchableOpacity style={styles.heroButton} onPress={openSymptoms} activeOpacity={0.85}>
            <Ionicons name="pulse-outline" size={19} color={C.primary} />
            <Text style={styles.heroButtonText}>Check Symptoms</Text>
            <Ionicons name="arrow-forward" size={17} color={C.primary} />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <SectionHeading title="Your Overview" subtitle="A quick look at your health activity" />
          <View style={styles.statsGrid}>
            <StatCard icon="calendar-outline" label="Upcoming Appointments" value={upcomingAppointments.length} tint="#F0EAF7" onPress={openAppointments} />
            <StatCard icon="documents-outline" label="Health Records" value={records.length} tint="#EAF4F0" onPress={openMedicalRecords} />
            <StatCard icon="analytics-outline" label="Total Predictions" value={predictionTotal} tint="#FFF2E4" onPress={openHistory} />
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeading title="Quick Actions" subtitle="What would you like to do today?" />
          <View style={styles.quickGrid}>
            <QuickAction icon="pulse-outline" title="Check Symptoms" onPress={openSymptoms} />
            <QuickAction icon="time-outline" title="Prediction History" onPress={openHistory} />
            <QuickAction icon="search-outline" title="Find Doctors" onPress={openDoctors} />
            <QuickAction icon="document-text-outline" title="Medical Records" onPress={openMedicalRecords} />
            <QuickAction icon="calendar-outline" title="Book Appointment" onPress={openBookAppointment} wide />
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeading title="My Health Overview" action="View Records" onAction={openMedicalRecords} />
          <View style={styles.infoCard}>
            <InfoRow icon="fitness-outline" title="Existing Conditions" value={health.existingConditions} />
            <View style={styles.divider} />
            <InfoRow icon="alert-circle-outline" title="Allergies" value={health.allergies} />
            <View style={styles.divider} />
            <InfoRow icon="medkit-outline" title="Current Medications" value={health.currentMedications} />
          </View>
          <View style={styles.vitalsGrid}>
            <Vital label="Blood Group" value={health.bloodGroup} icon="water-outline" />
            <Vital label="Blood Pressure" value={health.bloodPressure} icon="heart-outline" />
            <Vital label="Weight" value={health.weight ? `${health.weight} kg` : ''} icon="fitness-outline" />
            <Vital label="Height" value={health.height ? `${health.height} cm` : ''} icon="resize-outline" />
            <Vital label="Temperature" value={health.temperature} icon="thermometer-outline" />
          </View>
          <Text style={styles.helperText}>Health information is based on your saved medical records.</Text>
        </View>

        <View style={styles.section}>
          <SectionHeading title="Recent Predictions" subtitle="Your latest saved ML estimates" action="View All" onAction={openHistory} />
          {predictions.length ? predictions.map((item, index) => (
            <TouchableOpacity key={item._id || index} style={styles.predictionCard} onPress={openHistory} activeOpacity={0.82}>
              <View style={styles.predictionIcon}><Ionicons name="analytics-outline" size={22} color={C.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.predictionTitle}>{predictionTitle(item)}</Text>
                <Text style={styles.predictionMeta}>{dateLabel(item.createdAt || item.updatedAt)}</Text>
                <Text style={styles.experimentalTag}>Experimental ML estimate · Not a diagnosis</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.secondary} />
            </TouchableOpacity>
          )) : (
            <View style={styles.emptyCard}>
              <Ionicons name="analytics-outline" size={28} color={C.secondary} />
              <Text style={styles.emptyTitle}>No saved predictions yet</Text>
              <Text style={styles.emptyText}>Completed predictions will appear here.</Text>
              <TouchableOpacity onPress={openSymptoms}><Text style={styles.inlineLink}>Check Symptoms</Text></TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <SectionHeading title="Upcoming Appointments" action="View All" onAction={openAppointments} />
          {upcomingAppointments.length ? upcomingAppointments.slice(0, 3).map((a, index) => (
            <TouchableOpacity key={a._id || index} style={styles.appointmentCard} onPress={openAppointments} activeOpacity={0.85}>
              <View style={styles.appointmentTop}>
                <View style={styles.doctorIcon}><Ionicons name="person-outline" size={21} color={C.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.doctorName}>{a.doctor?.fullName || 'Doctor'}</Text>
                  <Text style={styles.doctorSpecialty}>{a.doctor?.specialization || 'Specialist'}</Text>
                </View>
                <View style={[styles.statusPill, String(a.status).toLowerCase() === 'confirmed' && styles.confirmedPill]}>
                  <Text style={[styles.statusText, String(a.status).toLowerCase() === 'confirmed' && styles.confirmedText]}>{a.status}</Text>
                </View>
              </View>
              <View style={styles.appointmentMeta}>
                <Text style={styles.metaText}><Ionicons name="calendar-outline" size={14} color={C.secondary} />  {dateLabel(a.appointmentDate)}</Text>
                <Text style={styles.metaText}><Ionicons name="time-outline" size={14} color={C.secondary} />  {a.startTime || '--'} - {a.endTime || '--'}</Text>
              </View>
            </TouchableOpacity>
          )) : (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-clear-outline" size={28} color={C.secondary} />
              <Text style={styles.emptyTitle}>No upcoming appointments</Text>
              <Text style={styles.emptyText}>Book an appointment with a doctor when you need care.</Text>
            </View>
          )}
          <TouchableOpacity style={styles.primaryButton} onPress={openBookAppointment}>
            <Ionicons name="add-circle-outline" size={20} color={C.white} />
            <Text style={styles.primaryButtonText}>Book Appointment</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <SectionHeading title="Care & Health Note" subtitle="Keep important personal health information" />
          <View style={styles.infoCard}>
            <Text style={styles.noteBody}>{health.careNote?.trim() || 'No health note added yet. Add important information about your health.'}</Text>
            <TouchableOpacity style={styles.softButton} onPress={() => { setNoteText(health.careNote || ''); setNoteVisible(true); }}>
              <Ionicons name="create-outline" size={17} color={C.primary} />
              <Text style={styles.softButtonText}>{health.careNote ? 'Edit Health Note' : 'Add Health Note'}</Text>
            </TouchableOpacity>
            <Text style={styles.helperText}>Your note is saved in your medical records. Doctor access depends on authorized backend permissions.</Text>
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeading title="Health & Self-Care" subtitle="Small healthy habits for everyday life" />
          <View style={styles.tipsGrid}>
            {SELF_CARE.map(tip => (
              <TouchableOpacity key={tip.id} style={styles.tipCard} onPress={() => { setSelectedTip(tip); setTipVisible(true); }} activeOpacity={0.82}>
                <View style={[styles.tipIcon, { backgroundColor: tip.color }]}><Ionicons name={tip.icon} size={23} color={tip.iconColor} /></View>
                <Text style={styles.tipTag}>{tip.tag}</Text>
                <Text style={styles.tipTitle}>{tip.title}</Text>
                <Text style={styles.tipDescription}>{tip.description}</Text>
                <Text style={styles.inlineLink}>Read tip →</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.helperText}>General wellness suggestions are not a replacement for professional medical advice.</Text>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>DPDRS</Text>
          <Text style={styles.footerLine}>Your health matters. Take care of yourself.</Text>
          <View style={styles.footerLinks}>
            <TouchableOpacity onPress={openProfile}><Text style={styles.footerLink}>Profile</Text></TouchableOpacity>
            <TouchableOpacity onPress={openMedicalRecords}><Text style={styles.footerLink}>Records</Text></TouchableOpacity>
            <TouchableOpacity onPress={openHistory}><Text style={styles.footerLink}>Predictions</Text></TouchableOpacity>
            <TouchableOpacity onPress={openAppointments}><Text style={styles.footerLink}>Appointments</Text></TouchableOpacity>
          </View>
          <Text style={styles.copyright}>© 2026 DPDRS. All rights reserved.</Text>
        </View>
      </ScrollView>

      <Modal visible={noteVisible} transparent animationType="fade" onRequestClose={() => setNoteVisible(false)}>
        <ModalBackdrop>
          <View style={styles.modalCard}>
            <ModalHeader title="Care & Health Note" onClose={() => setNoteVisible(false)} />
            <Text style={styles.modalDescription}>Write important health information you want to keep in your medical notes.</Text>
            <TextInput style={styles.noteInput} placeholder="Example: I sometimes experience headaches..." placeholderTextColor={C.muted}
              value={noteText} onChangeText={setNoteText} multiline textAlignVertical="top" editable={!savingNote} />
            <TouchableOpacity style={styles.primaryButton} onPress={saveCareNote} disabled={savingNote}>
              {savingNote ? <ActivityIndicator color={C.white} /> : <Text style={styles.primaryButtonText}>Save Health Note</Text>}
            </TouchableOpacity>
          </View>
        </ModalBackdrop>
      </Modal>

      <Modal visible={tipVisible} transparent animationType="fade" onRequestClose={() => setTipVisible(false)}>
        <ModalBackdrop>
          <View style={styles.modalCard}>
            <ModalHeader title={selectedTip?.title || 'Self-Care Tip'} onClose={() => setTipVisible(false)} />
            {selectedTip && <>
              <View style={[styles.tipModalIcon, { backgroundColor: selectedTip.color }]}><Ionicons name={selectedTip.icon} size={29} color={selectedTip.iconColor} /></View>
              <Text style={styles.tipTag}>{selectedTip.tag}</Text>
              <Text style={styles.modalDescription}>{selectedTip.detail}</Text>
            </>}
            <TouchableOpacity style={styles.primaryButton} onPress={() => setTipVisible(false)}><Text style={styles.primaryButtonText}>Got It</Text></TouchableOpacity>
          </View>
        </ModalBackdrop>
      </Modal>

      <Modal visible={logoutVisible} transparent animationType="fade" onRequestClose={() => !loggingOut && setLogoutVisible(false)}>
        <ModalBackdrop>
          <View style={styles.logoutCard}>
            <View style={styles.logoutIcon}><Ionicons name="log-out-outline" size={29} color={C.danger} /></View>
            <Text style={styles.logoutTitle}>Logout Confirmation</Text>
            <Text style={styles.modalDescription}>Are you sure you want to logout from your DPDRS account?</Text>
            <View style={styles.logoutActions}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setLogoutVisible(false)} disabled={loggingOut}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.dangerButton} onPress={performLogout} disabled={loggingOut}>
                {loggingOut ? <ActivityIndicator color={C.white} /> : <Text style={styles.primaryButtonText}>Yes, Logout</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </ModalBackdrop>
      </Modal>
    </SafeAreaView>
  );
};

const SectionHeading = ({ title, subtitle, action, onAction }) => (
  <View style={styles.sectionHeading}>
    <View style={{ flex: 1 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {!!subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}
    </View>
    {!!action && <TouchableOpacity onPress={onAction}><Text style={styles.viewAll}>{action}</Text></TouchableOpacity>}
  </View>
);

const StatCard = ({ icon, label, value, tint, onPress }) => (
  <TouchableOpacity style={styles.statCard} onPress={onPress} activeOpacity={0.82}>
    <View style={[styles.statIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={22} color={C.primary} /></View>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </TouchableOpacity>
);

const QuickAction = ({ icon, title, onPress, wide }) => (
  <TouchableOpacity style={[styles.quickAction, wide && styles.quickWide]} onPress={onPress} activeOpacity={0.82}>
    <View style={styles.quickIcon}><Ionicons name={icon} size={21} color={C.primary} /></View>
    <Text style={styles.quickTitle}>{title}</Text>
    <Ionicons name="chevron-forward" size={17} color={C.secondary} />
  </TouchableOpacity>
);

const InfoRow = ({ icon, title, value }) => (
  <View style={styles.infoRow}>
    <View style={styles.infoIcon}><Ionicons name={icon} size={20} color={C.primary} /></View>
    <View style={{ flex: 1 }}>
      <Text style={styles.infoTitle}>{title}</Text>
      <Text style={styles.infoValue}>{value?.trim() || 'No information added yet'}</Text>
    </View>
  </View>
);

const Vital = ({ icon, label, value }) => (
  <View style={styles.vitalCard}>
    <Ionicons name={icon} size={19} color={C.primary} />
    <Text style={styles.vitalLabel}>{label}</Text>
    <Text style={styles.vitalValue}>{value || 'Not added'}</Text>
  </View>
);

const ModalBackdrop = ({ children }) => <View style={styles.modalBackdrop}>{children}</View>;
const ModalHeader = ({ title, onClose }) => (
  <View style={styles.modalHeader}>
    <Text style={styles.modalTitle}>{title}</Text>
    <TouchableOpacity onPress={onClose}><Ionicons name="close" size={24} color={C.text} /></TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  container: { flex: 1, backgroundColor: C.bg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  loadingText: { marginTop: 12, color: C.muted, fontSize: 14 },
  header: { minHeight: 72, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 22, fontWeight: '900', color: C.primary, letterSpacing: 1 },
  brandSub: { fontSize: 9, color: C.muted, letterSpacing: 1.1, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconButton: { width: 39, height: 39, borderRadius: 20, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 3, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.white },
  badgeText: { color: C.white, fontSize: 9, fontWeight: '800' },
  avatarWrap: { borderRadius: 24 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EAE2F3', alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { color: C.primary, fontSize: 15, fontWeight: '800' },
  logoutIcon: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#FFF0F0', alignItems: 'center', justifyContent: 'center' },
  hero: { margin: 16, borderRadius: 22, padding: 20, backgroundColor: C.primary, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  heroAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#EAE2F3', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroAvatarImage: { width: 48, height: 48, borderRadius: 24 },
  heroAvatarText: { color: C.primary, fontWeight: '900', fontSize: 16 },
  eyebrow: { color: '#E7DFF0', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  heroName: { color: C.white, fontSize: 18, fontWeight: '800', marginTop: 3 },
  heroTitle: { color: C.white, fontSize: 23, fontWeight: '900', lineHeight: 29, marginTop: 19, maxWidth: 330 },
  heroDesc: { color: '#F0EAF5', fontSize: 12, lineHeight: 19, marginTop: 7 },
  heroButton: { alignSelf: 'flex-start', backgroundColor: C.white, borderRadius: 11, paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 17 },
  heroButtonText: { color: C.primary, fontSize: 12, fontWeight: '800' },
  section: { marginHorizontal: 17, marginTop: 19 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  sectionTitle: { color: C.primary, fontSize: 17, fontWeight: '900' },
  sectionSubtitle: { color: C.muted, fontSize: 11, marginTop: 3 },
  viewAll: { color: C.secondary, fontSize: 11, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, minHeight: 123, padding: 12, backgroundColor: C.white, borderRadius: 15, borderWidth: 1, borderColor: C.border },
  statIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  statValue: { color: C.primary, fontSize: 23, fontWeight: '900' },
  statLabel: { color: C.muted, fontSize: 10, lineHeight: 14, marginTop: 3 },
  quickGrid: { gap: 8 },
  quickAction: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 13, minHeight: 55, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  quickWide: { backgroundColor: '#F0EAF7' },
  quickIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F0EAF7', alignItems: 'center', justifyContent: 'center' },
  quickTitle: { flex: 1, color: C.text, fontSize: 12, fontWeight: '700' },
  infoCard: { backgroundColor: C.white, borderRadius: 15, paddingHorizontal: 14, borderWidth: 1, borderColor: C.border },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13 },
  infoIcon: { width: 37, height: 37, borderRadius: 11, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  infoTitle: { color: C.text, fontSize: 12, fontWeight: '800' },
  infoValue: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  divider: { height: 1, backgroundColor: C.border },
  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 },
  vitalCard: { width: '31%', flexGrow: 1, minWidth: 90, minHeight: 88, backgroundColor: C.white, borderRadius: 13, borderWidth: 1, borderColor: C.border, padding: 10 },
  vitalLabel: { color: C.muted, fontSize: 9, marginTop: 7 },
  vitalValue: { color: C.primary, fontSize: 12, fontWeight: '900', marginTop: 4 },
  helperText: { color: C.muted, fontSize: 10, lineHeight: 15, marginTop: 9 },
  predictionCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 12, marginBottom: 8 },
  predictionIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  predictionTitle: { color: C.primary, fontSize: 12, fontWeight: '800' },
  predictionMeta: { color: C.muted, fontSize: 10, marginTop: 3 },
  experimentalTag: { color: C.warning, fontSize: 9, marginTop: 4 },
  emptyCard: { alignItems: 'center', backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 19 },
  emptyTitle: { color: C.primary, fontSize: 13, fontWeight: '800', marginTop: 8 },
  emptyText: { color: C.muted, fontSize: 11, textAlign: 'center', marginTop: 4, lineHeight: 16 },
  inlineLink: { color: C.secondary, fontSize: 11, fontWeight: '800', marginTop: 9 },
  appointmentCard: { backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 13, marginBottom: 9 },
  appointmentTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  doctorIcon: { width: 39, height: 39, borderRadius: 11, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  doctorName: { color: C.primary, fontSize: 12, fontWeight: '900' },
  doctorSpecialty: { color: C.muted, fontSize: 10, marginTop: 3 },
  statusPill: { backgroundColor: '#FFF3DF', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 },
  statusText: { color: C.warning, fontSize: 9, fontWeight: '800', textTransform: 'capitalize' },
  confirmedPill: { backgroundColor: '#EAF4EF' },
  confirmedText: { color: C.green },
  appointmentMeta: { borderTopWidth: 1, borderTopColor: C.border, marginTop: 11, paddingTop: 10, gap: 7 },
  metaText: { color: C.muted, fontSize: 10 },
  primaryButton: { backgroundColor: C.primary, borderRadius: 11, minHeight: 46, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10 },
  primaryButtonText: { color: C.white, fontSize: 12, fontWeight: '800' },
  noteBody: { color: C.text, fontSize: 12, lineHeight: 20 },
  softButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: C.pale, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 9, marginTop: 13 },
  softButtonText: { color: C.primary, fontSize: 11, fontWeight: '800' },
  tipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  tipCard: { width: '48%', flexGrow: 1, backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, minHeight: 166 },
  tipIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  tipTag: { color: C.secondary, fontSize: 8, fontWeight: '900', letterSpacing: 0.5, marginTop: 3 },
  tipTitle: { color: C.primary, fontSize: 12, fontWeight: '900', marginTop: 4 },
  tipDescription: { color: C.muted, fontSize: 10, lineHeight: 15, marginTop: 5 },
  footer: { marginTop: 28, padding: 23, backgroundColor: C.primary, alignItems: 'center' },
  footerBrand: { color: C.white, fontSize: 21, fontWeight: '900', letterSpacing: 1 },
  footerLine: { color: '#E8DFF0', fontSize: 11, marginTop: 6 },
  footerLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 17, marginTop: 15 },
  footerLink: { color: C.white, fontSize: 10, fontWeight: '800' },
  copyright: { color: '#D8CDE3', fontSize: 9, marginTop: 15 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 18 },
  modalCard: { width: '100%', maxWidth: 470, backgroundColor: C.white, borderRadius: 17, padding: 19 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { flex: 1, color: C.primary, fontSize: 17, fontWeight: '900' },
  modalDescription: { color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 12 },
  noteInput: { minHeight: 125, borderWidth: 1, borderColor: C.border, borderRadius: 11, padding: 12, color: C.text, fontSize: 12, marginTop: 15 },
  tipModalIcon: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 17 },
  logoutCard: { width: '100%', maxWidth: 370, backgroundColor: C.white, borderRadius: 19, padding: 23, alignItems: 'center' },
  logoutIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFF0F0', alignItems: 'center', justifyContent: 'center' },
  logoutTitle: { color: C.primary, fontSize: 18, fontWeight: '900', marginTop: 13 },
  logoutActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 20 },
  cancelButton: { flex: 1, backgroundColor: '#F0F1F3', borderRadius: 10, alignItems: 'center', justifyContent: 'center', padding: 13 },
  cancelText: { color: C.text, fontSize: 12, fontWeight: '800' },
  dangerButton: { flex: 1, backgroundColor: C.danger, borderRadius: 10, alignItems: 'center', justifyContent: 'center', padding: 13 },
});

export default PatientDashboard;
