import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { apiRequest } from '../../api/client';

const NotificationsScreen = () => {
  const navigation = useNavigation();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [selectedNotificationId, setSelectedNotificationId] = useState(null);

  const loadNotifications = useCallback(async () => {
    try {
      setError('');

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        setError('Please login again to view notifications.');
        return;
      }

      const response = await apiRequest(
        '/api/notifications',
        'GET',
        undefined,
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message || 'Unable to load notifications.'
        );
      }

      const result = response.data;

      const list =
        result.notifications ||
        result.data?.notifications ||
        result.data ||
        [];

      setNotifications(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    loadNotifications();
  };

  const markAsRead = async (id) => {
    try {
      const token = await AsyncStorage.getItem('token');

      const response = await apiRequest(
        `/api/notifications/${id}/read`,
        'PATCH',
        undefined,
        token
      );

      if (!response.ok) {
        throw new Error(
          response.data?.message || 'Could not update notification.'
        );
      }

      setNotifications((previous) =>
        previous.map((item) =>
          item._id === id ? { ...item, isRead: true } : item
        )
      );
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const confirmDeleteNotification = (id) => {
  setSelectedNotificationId(id);
  setDeleteModalVisible(true);
};

const deleteNotification = async () => {
  if (!selectedNotificationId) return;

  try {
    const token = await AsyncStorage.getItem('token');

    if (!token) {
      throw new Error('Please login again.');
    }

    const response = await apiRequest(
      `/api/notifications/${selectedNotificationId}`,
      'DELETE',
      undefined,
      token
    );

    if (!response.ok) {
      throw new Error(
        response.data?.message || 'Could not delete notification.'
      );
    }

    setNotifications((previous) =>
      previous.filter(
        (item) => item._id !== selectedNotificationId
      )
    );

    setDeleteModalVisible(false);
    setSelectedNotificationId(null);

  } catch (err) {
    setDeleteModalVisible(false);
    Alert.alert('Error', err.message);
  }
};

const cancelDeleteNotification = () => {
  setDeleteModalVisible(false);
  setSelectedNotificationId(null);
};

  const unreadCount = notifications.filter(
    (item) => !item.isRead
  ).length;

  const getIcon = (type) => {
    switch (type) {
      case 'appointment':
      case 'appointment_reminder':
      case 'appointment_update':
        return 'calendar-outline';
      case 'prediction':
        return 'medkit-outline';
      default:
        return 'notifications-outline';
    }
  };

  const formatDate = (date) => {
    if (!date) return '';

    return new Date(date).toLocaleString();
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={23} color="#403653" />
        </TouchableOpacity>

        <View style={styles.headerText}>
          <Text style={styles.heading}>Notifications</Text>
          <Text style={styles.subtitle}>
            {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
          </Text>
        </View>

        <Ionicons
          name="notifications-outline"
          size={25}
          color="#8B72AD"
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#8B72AD" />
          <Text style={styles.infoText}>Loading notifications...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons
            name="alert-circle-outline"
            size={42}
            color="#C65B5B"
          />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={loadNotifications}
          >
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : notifications.length === 0 ? (
        <View style={styles.center}>
          <Ionicons
            name="notifications-off-outline"
            size={55}
            color="#B7A9C8"
          />
          <Text style={styles.emptyTitle}>No Notifications</Text>
          <Text style={styles.infoText}>
            You will see your notifications here.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#8B72AD"
            />
          }
        >
          {notifications.map((item) => (
            <View
              key={item._id}
              style={[
                styles.notificationCard,
                !item.isRead && styles.unreadCard,
              ]}
            >
              <TouchableOpacity
                style={styles.notificationContent}
                onPress={() => {
                  if (!item.isRead) {
                    markAsRead(item._id);
                  }
                }}
                activeOpacity={0.75}
              >
                <View style={styles.iconContainer}>
                  <Ionicons
                    name={getIcon(item.type)}
                    size={23}
                    color="#8B72AD"
                  />
                </View>

                <View style={styles.messageContainer}>
                  <Text style={styles.notificationTitle}>
                    {item.title}
                  </Text>

                  <Text style={styles.message}>
                    {item.message}
                  </Text>

                  <Text style={styles.date}>
                    {formatDate(item.createdAt)}
                  </Text>
                </View>

                {!item.isRead && <View style={styles.unreadDot} />}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => confirmDeleteNotification(item._id)}
              >
                <Ionicons
                  name="trash-outline"
                  size={19}
                  color="#B96A6A"
                />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal
        transparent={true}
        visible={deleteModalVisible}
        animationType="fade"
        onRequestClose={cancelDeleteNotification}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalIcon}>
              <Ionicons
                name="trash-outline"
                size={30}
                color="#B96A6A"
              />
            </View>

            <Text style={styles.modalTitle}>
              Delete Notification
            </Text>

            <Text style={styles.modalMessage}>
              Are you sure you want to delete this notification?
              This action cannot be undone.
            </Text>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={cancelDeleteNotification}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmDeleteButton}
                onPress={deleteNotification}
              >
                <Text style={styles.confirmDeleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F4EE',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE8F2',
  },
  backButton: {
    marginRight: 14,
    padding: 5,
  },
  headerText: {
    flex: 1,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
    color: '#403653',
  },
  subtitle: {
    fontSize: 13,
    color: '#81768E',
    marginTop: 3,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25,
  },
  infoText: {
    color: '#81768E',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
  },
  errorText: {
    color: '#B34E4E',
    textAlign: 'center',
    marginTop: 12,
  },
  retryButton: {
    backgroundColor: '#8B72AD',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 15,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#403653',
    marginTop: 14,
  },
  list: {
    padding: 16,
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEE8F2',
  },
  unreadCard: {
    backgroundColor: '#F0EAF7',
    borderColor: '#DCCFEA',
  },
  notificationContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#EAE2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  messageContainer: {
    flex: 1,
  },
  notificationTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#403653',
  },
  message: {
    fontSize: 13,
    color: '#6E6578',
    marginTop: 5,
    lineHeight: 19,
  },
  date: {
    fontSize: 11,
    color: '#9A91A3',
    marginTop: 7,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#8B72AD',
    marginLeft: 8,
  },
  deleteButton: {
    padding: 9,
    marginLeft: 5,
  },
  modalOverlay: {
  flex: 1,
  backgroundColor: 'rgba(40, 30, 50, 0.45)',
  justifyContent: 'center',
  alignItems: 'center',
  padding: 20,
},
modalContainer: {
  width: '100%',
  maxWidth: 380,
  backgroundColor: '#FFFFFF',
  borderRadius: 20,
  padding: 25,
  alignItems: 'center',
},
modalIcon: {
  width: 62,
  height: 62,
  borderRadius: 31,
  backgroundColor: '#F8EEEE',
  justifyContent: 'center',
  alignItems: 'center',
  marginBottom: 16,
},
modalTitle: {
  fontSize: 20,
  fontWeight: '700',
  color: '#403653',
  marginBottom: 10,
},
modalMessage: {
  fontSize: 14,
  color: '#81768E',
  textAlign: 'center',
  lineHeight: 21,
  marginBottom: 25,
},
modalButtons: {
  flexDirection: 'row',
  width: '100%',
  gap: 12,
},
cancelButton: {
  flex: 1,
  paddingVertical: 13,
  borderRadius: 10,
  backgroundColor: '#F0EAF7',
  alignItems: 'center',
},
cancelButtonText: {
  color: '#705B8D',
  fontWeight: '700',
},
confirmDeleteButton: {
  flex: 1,
  paddingVertical: 13,
  borderRadius: 10,
  backgroundColor: '#B96A6A',
  alignItems: 'center',
},
confirmDeleteText: {
  color: '#FFFFFF',
  fontWeight: '700',
},
});

export default NotificationsScreen;