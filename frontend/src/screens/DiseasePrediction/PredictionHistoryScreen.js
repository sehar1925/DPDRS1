import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
  SafeAreaView, StatusBar, RefreshControl, Modal, ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { apiRequest } from '../../api/client';

const C = {
  primary: '#8065A5', secondary: '#A18ABD', bg: '#F7F4EE',
  white: '#FFFFFF', text: '#59466F', muted: '#777080',
  border: '#E8E0ED', pale: '#F0EAF7', warning: '#C89555',
};

const getResults = item => item?.results || item?.predictionData?.results || [];
const getTitle = item => {
  const first = getResults(item)[0];
  return first?.disease || first?.diseaseName || first?.name || first?.condition ||
    item?.predictionData?.predictedDisease || item?.predictionData?.disease || 'Prediction result';
};
const formatDate = value => {
  if (!value) return 'Date not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};
const listValue = value => Array.isArray(value) ? value.join(', ') : (value || '');

export default function PredictionHistoryScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async (requestedPage = 1, append = false) => {
    try {
      setError('');
      if (requestedPage === 1 && !append) setLoading(true);
      else setLoadingMore(true);
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        return;
      }
      const response = await apiRequest(
        `/api/disease-prediction/history?page=${requestedPage}&limit=10`,
        'GET', undefined, token
      );
      if (response?.status === 401) {
        await AsyncStorage.multiRemove(['token', 'user', 'isProfileComplete']);
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        return;
      }
      if (!response?.ok || !response?.data?.success) {
        throw new Error(response?.data?.message || 'Unable to load prediction history.');
      }
      const data = response.data;
      const incoming = Array.isArray(data.predictions) ? data.predictions : [];
      setItems(previous => append ? [...previous, ...incoming] : incoming);
      setTotal(Number(data.total) || 0);
      setPage(Number(data.page) || requestedPage);
      setTotalPages(Number(data.totalPages) || 1);
    } catch (e) {
      setError(e.message || 'Unable to load prediction history.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [navigation]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => loadHistory(1, false));
    loadHistory(1, false);
    return unsubscribe;
  }, [navigation, loadHistory]);

  const refresh = () => {
    setRefreshing(true);
    loadHistory(1, false);
  };
  const loadMore = () => {
    if (!loadingMore && !loading && page < totalPages) loadHistory(page + 1, true);
  };

  const renderItem = ({ item }) => {
    const results = getResults(item);
    return (
      <TouchableOpacity style={styles.card} onPress={() => setSelected(item)} activeOpacity={0.82}>
        <View style={styles.cardTop}>
          <View style={styles.iconBox}><Ionicons name="analytics-outline" size={22} color={C.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{getTitle(item)}</Text>
            <Text style={styles.date}>{formatDate(item.createdAt || item.updatedAt)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.secondary} />
        </View>
        <Text style={styles.symptoms} numberOfLines={2}>
          Symptoms: {listValue(item.symptoms) || 'Not available'}
        </Text>
        {!!results.length && <Text style={styles.resultCount}>{results.length} result{results.length === 1 ? '' : 's'} recorded</Text>}
        <Text style={styles.disclaimer}>Experimental ML estimate · Not a medical diagnosis</Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color={C.secondary} /><Text style={styles.muted}>Loading prediction history...</Text></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={C.bg} barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={C.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.heading}>Prediction History</Text>
          <Text style={styles.subheading}>{total} saved prediction{total === 1 ? '' : 's'}</Text>
        </View>
        <View style={styles.headerIcon}><Ionicons name="analytics-outline" size={21} color={C.primary} /></View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={24} color="#C96B70" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => loadHistory(1, false)}><Text style={styles.retry}>Try Again</Text></TouchableOpacity>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Ionicons name="analytics-outline" size={34} color={C.secondary} /></View>
          <Text style={styles.emptyTitle}>No Prediction History Yet</Text>
          <Text style={styles.emptyText}>When you complete a symptom check, its saved result will appear here.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.navigate('DiseasePrediction')}>
            <Text style={styles.primaryButtonText}>Check Symptoms</Text>
            <Ionicons name="arrow-forward" size={17} color={C.white} />
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) => item._id || String(index)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.35}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={C.primary} style={{ margin: 18 }} /> : null}
        />
      )}

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.detailModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Prediction Details</Text>
              <TouchableOpacity onPress={() => setSelected(null)}><Ionicons name="close" size={24} color={C.text} /></TouchableOpacity>
            </View>
            {selected && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.detailDisease}>{getTitle(selected)}</Text>
                <Text style={styles.date}>{formatDate(selected.createdAt || selected.updatedAt)}</Text>
                <Text style={styles.detailLabel}>Reported Symptoms</Text>
                <Text style={styles.detailValue}>{listValue(selected.symptoms) || 'Not available'}</Text>
                <Text style={styles.detailLabel}>Absent Symptoms</Text>
                <Text style={styles.detailValue}>{listValue(selected.absentSymptoms) || 'Not recorded'}</Text>
                <Text style={styles.detailLabel}>Possible Results</Text>
                {getResults(selected).length ? getResults(selected).map((result, index) => (
                  <View key={index} style={styles.resultRow}>
                    <Text style={styles.resultName}>{result?.disease || result?.diseaseName || result?.name || result?.condition || `Result ${index + 1}`}</Text>
                    {result?.score != null && <Text style={styles.resultScore}>Relative model score: {result.score}%</Text>}
                  </View>
                )) : <Text style={styles.detailValue}>No result details available.</Text>}
                {!!(selected.aiExplanation?.text || selected.predictionData?.aiExplanation?.text) && <>
                  <Text style={styles.detailLabel}>AI Explanation</Text>
                  <Text style={styles.detailValue}>{selected.aiExplanation?.text || selected.predictionData?.aiExplanation?.text}</Text>
                </>}
                <View style={styles.warningBox}>
                  <Ionicons name="information-circle-outline" size={19} color={C.warning} />
                  <Text style={styles.warningText}>
                    This is an experimental ML model estimate, not a diagnosis or clinically validated probability. Consult a qualified doctor for assessment and confirmation.
                  </Text>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  muted: { color: C.muted, marginTop: 10, fontSize: 12 },
  header: { minHeight: 70, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.border },
  back: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  heading: { color: C.primary, fontSize: 18, fontWeight: '900' },
  subheading: { color: C.muted, fontSize: 10, marginTop: 3 },
  headerIcon: { width: 39, height: 39, borderRadius: 12, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 15, paddingBottom: 30 },
  card: { backgroundColor: C.white, borderRadius: 15, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 11 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: C.primary, fontSize: 13, fontWeight: '900' },
  date: { color: C.muted, fontSize: 10, marginTop: 4 },
  symptoms: { color: C.text, fontSize: 11, lineHeight: 17, marginTop: 12 },
  resultCount: { color: C.secondary, fontSize: 10, fontWeight: '700', marginTop: 6 },
  disclaimer: { color: C.warning, fontSize: 9, marginTop: 8 },
  empty: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { width: 72, height: 72, borderRadius: 22, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: C.primary, fontSize: 17, fontWeight: '900', marginTop: 17 },
  emptyText: { color: C.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  primaryButton: { backgroundColor: C.primary, borderRadius: 11, paddingHorizontal: 17, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 18 },
  primaryButtonText: { color: C.white, fontSize: 12, fontWeight: '800' },
  errorBox: { margin: 18, padding: 18, borderRadius: 14, backgroundColor: C.white, alignItems: 'center', gap: 9 },
  errorText: { color: C.text, fontSize: 12, textAlign: 'center' },
  retry: { color: C.primary, fontSize: 12, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  detailModal: { maxHeight: '88%', backgroundColor: C.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 19 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 },
  modalTitle: { color: C.primary, fontSize: 17, fontWeight: '900' },
  detailDisease: { color: C.primary, fontSize: 18, fontWeight: '900', marginTop: 5 },
  detailLabel: { color: C.primary, fontSize: 12, fontWeight: '900', marginTop: 17, marginBottom: 5 },
  detailValue: { color: C.text, fontSize: 12, lineHeight: 19 },
  resultRow: { padding: 10, backgroundColor: '#FAF8FC', borderRadius: 10, marginTop: 6 },
  resultName: { color: C.text, fontSize: 12, fontWeight: '800' },
  resultScore: { color: C.muted, fontSize: 10, marginTop: 3 },
  warningBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#FFF7E9', padding: 11, borderRadius: 10, marginTop: 18, marginBottom: 15 },
  warningText: { flex: 1, color: '#80643C', fontSize: 10, lineHeight: 16 },
});
