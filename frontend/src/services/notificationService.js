
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiRequest } from '../api/client';

// ==========================================
// REGISTER ANDROID DEVICE FOR PUSH NOTIFICATIONS
// ==========================================

export const registerForPushNotifications = async () => {
  try {
    // Android FCM registration only
    if (Platform.OS !== 'android') {
      return {
        success: false,
        message: 'Push registration is currently configured for Android.',
      };
    }

    // Check notification permission
    const permission =
      await Notifications.getPermissionsAsync();

    let finalStatus = permission.status;

    // Request permission if not already granted
    if (finalStatus !== 'granted') {
      const requestedPermission =
        await Notifications.requestPermissionsAsync();

      finalStatus = requestedPermission.status;
    }

    if (finalStatus !== 'granted') {
      return {
        success: false,
        message: 'Notification permission was not granted.',
      };
    }

    // Create Android notification channel
    await Notifications.setNotificationChannelAsync('default', {
      name: 'DPDRS Notifications',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      sound: 'default',
    });

    // Get native Firebase FCM device token
    const deviceToken =
      await Notifications.getDevicePushTokenAsync();

    const fcmToken = deviceToken?.data;

    if (!fcmToken) {
      throw new Error('Unable to generate Firebase device token.');
    }

    // Get logged-in user's JWT
    const authToken = await AsyncStorage.getItem('token');

    if (!authToken) {
      return {
        success: false,
        message: 'User is not logged in.',
      };
    }

    // Register FCM token with backend
    const response = await apiRequest(
      '/api/notifications/register-token',
      'POST',
      {
        token: fcmToken,
      },
      authToken
    );

    if (!response?.ok || !response?.data?.success) {
      throw new Error(
        response?.data?.message ||
          'Unable to register device token.'
      );
    }

    return {
      success: true,
      message: 'Push notification device registered successfully.',
    };

  } catch (error) {
    console.error(
      'Push Notification Registration Error:',
      error.message
    );

    return {
      success: false,
      message: error.message,
    };
  }
};
