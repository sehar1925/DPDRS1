
import React, { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

import { apiRequest } from '../../api/client';

const DeleteAccountScreen = ({ navigation }) => {

  // ==========================================
  // STATES
  // ==========================================

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);


  // ==========================================
  // STEP 1: DEACTIVATION BUTTON
  // ==========================================

  const handleDeactivateAccount = () => {

    if (!password.trim()) {
      Alert.alert(
        'Password Required',
        'Please enter your current password.'
      );
      return;
    }

    Alert.alert(
      'Deactivate Account',
      'Are you sure you want to temporarily deactivate your account? Your profile and medical records will be preserved.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: confirmDeactivation,
        },
      ]
    );
  };


  // ==========================================
  // STEP 2: CONFIRM DEACTIVATION
  // ==========================================

  const confirmDeactivation = async () => {

    try {

      setLoading(true);

      // Get JWT token from AsyncStorage

      const token = await AsyncStorage.getItem('token');

      if (!token) {

        Alert.alert(
          'Session Expired',
          'Please login again.'
        );

        return;
      }


      // Call Backend API

      const response = await apiRequest(
        '/api/account/deactivate',
        'POST',
        { password },
        token
      );


      // Check API response

      if (!response.ok || !response.data.success) {

        Alert.alert(
          'Deactivation Failed',
          response.data.message ||
          'Unable to deactivate your account. Please try again.'
        );

        return;
      }


      // Clear saved authentication data

      await AsyncStorage.multiRemove([
        'token',
        'userToken',
        'user',
        'userData',
      ]);


      // Show success message

      Alert.alert(
        'Account Deactivated',
        'Your account has been temporarily deactivated. Your profile and medical records have been preserved.',
        [
          {
            text: 'OK',

            onPress: () => {

              navigation.reset({
                index: 0,
                routes: [
                  { name: 'Login' }
                ],
              });

            },
          },
        ]
      );

    } catch (error) {

      console.error(
        'Deactivation Error:',
        error
      );

      Alert.alert(
        'Network Error',
        'Unable to connect to the server. Please try again.'
      );

    } finally {

      setLoading(false);

    }

  };


  // ==========================================
  // STEP 3: SCREEN UI
  // ==========================================

  return (

    <SafeAreaView style={styles.container}>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >

          {/* HEADER */}

          <View style={styles.header}>

            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >

              <Ionicons
                name="arrow-back"
                size={23}
                color="#173B57"
              />

            </TouchableOpacity>

            <Text style={styles.headerTitle}>
              Account Settings
            </Text>

            <View style={{ width: 42 }} />

          </View>


          {/* ACCOUNT ICON */}

          <View style={styles.iconContainer}>

            <Ionicons
              name="person-remove-outline"
              size={42}
              color="#D94848"
            />

          </View>


          {/* TITLE */}

          <Text style={styles.title}>
            Deactivate Account
          </Text>

          <Text style={styles.subtitle}>
            Need a break? You can temporarily deactivate
            your account without losing your medical data.
          </Text>


          {/* INFORMATION CARD */}

          <View style={styles.infoCard}>

            <Text style={styles.cardTitle}>
              Before you deactivate
            </Text>


            <View style={styles.infoRow}>

              <Ionicons
                name="checkmark-circle"
                size={21}
                color="#15976C"
              />

              <Text style={styles.infoText}>
                Your profile and medical records will be preserved.
              </Text>

            </View>


            <View style={styles.infoRow}>

              <Ionicons
                name="checkmark-circle"
                size={21}
                color="#15976C"
              />

              <Text style={styles.infoText}>
                You will temporarily lose access to your account.
              </Text>

            </View>


            <View style={styles.infoRow}>

              <Ionicons
                name="checkmark-circle"
                size={21}
                color="#15976C"
              />

              <Text style={styles.infoText}>
                You can request account reactivation later.
              </Text>

            </View>

          </View>


          {/* PASSWORD FIELD */}

          <View style={styles.passwordSection}>

            <Text style={styles.label}>
              Confirm Your Password
            </Text>

            <View style={styles.passwordContainer}>

              <Ionicons
                name="lock-closed-outline"
                size={21}
                color="#8494A5"
              />

              <TextInput
                style={styles.passwordInput}
                placeholder="Enter your current password"
                placeholderTextColor="#9AA8B5"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
              >

                <Ionicons
                  name={
                    showPassword
                      ? 'eye-off-outline'
                      : 'eye-outline'
                  }
                  size={21}
                  color="#8494A5"
                />

              </TouchableOpacity>

            </View>

          </View>


          {/* WARNING CARD */}

          <View style={styles.warningCard}>

            <View style={styles.warningHeader}>

              <Ionicons
                name="alert-circle"
                size={21}
                color="#C43D3D"
              />

              <Text style={styles.warningTitle}>
                Important Notice
              </Text>

            </View>

            <Text style={styles.warningText}>
              You will be logged out after deactivation.
              Your medical records, appointments and profile
              information will not be permanently deleted.
            </Text>

          </View>


          {/* DEACTIVATE BUTTON */}

          <TouchableOpacity
            style={[
              styles.deactivateButton,
              loading && styles.disabledButton,
            ]}
            onPress={handleDeactivateAccount}
            disabled={loading}
          >

            {loading ? (

              <ActivityIndicator color="#FFFFFF" />

            ) : (

              <>

                <Ionicons
                  name="person-remove-outline"
                  size={20}
                  color="#FFFFFF"
                />

                <Text style={styles.deactivateButtonText}>
                  Deactivate My Account
                </Text>

              </>

            )}

          </TouchableOpacity>


          {/* CANCEL BUTTON */}

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => navigation.goBack()}
            disabled={loading}
          >

            <Text style={styles.cancelButtonText}>
              Keep My Account
            </Text>

          </TouchableOpacity>

        </ScrollView>

      </KeyboardAvoidingView>

    </SafeAreaView>

  );

};


// ==========================================
// SCREEN STYLING
// ==========================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F5F8FC',
  },

  scrollContent: {
    paddingHorizontal: 22,
    paddingBottom: 35,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 30,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
  },

  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#173B57',
  },

  iconContainer: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#FDECEC',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },

  title: {
    fontSize: 25,
    fontWeight: '800',
    color: '#173B57',
    textAlign: 'center',
    marginBottom: 10,
  },

  subtitle: {
    fontSize: 14,
    color: '#738397',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 8,
    marginBottom: 28,
  },

  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E7EDF4',
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#173B57',
    marginBottom: 16,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 13,
    gap: 10,
  },

  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#536477',
    lineHeight: 20,
  },

  passwordSection: {
    marginBottom: 22,
  },

  label: {
    fontSize: 15,
    fontWeight: '700',
    color: '#173B57',
    marginBottom: 10,
  },

  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE4ED',
    borderRadius: 13,
    paddingHorizontal: 14,
    height: 55,
    gap: 10,
  },

  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: '#173B57',
  },

  warningCard: {
    backgroundColor: '#FFF1F0',
    borderRadius: 15,
    padding: 16,
    marginBottom: 26,
    borderWidth: 1,
    borderColor: '#F8D7D5',
  },

  warningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },

  warningTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#B73535',
  },

  warningText: {
    fontSize: 12,
    color: '#8F4141',
    lineHeight: 20,
  },

  deactivateButton: {
    backgroundColor: '#D94848',
    height: 54,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
    elevation: 2,
  },

  disabledButton: {
    opacity: 0.65,
  },

  deactivateButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  cancelButton: {
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },

  cancelButtonText: {
    color: '#176B91',
    fontSize: 14,
    fontWeight: '700',
  },

});

export default DeleteAccountScreen;
