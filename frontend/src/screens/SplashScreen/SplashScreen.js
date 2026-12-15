
import React, { useEffect } from 'react';

import {
  View,
  Text,
  ActivityIndicator,
  StatusBar,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import styles from './SplashScreen.styles';

const SplashScreen = ({ navigation }) => {

  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.replace('Login');
    }, 2500);

    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <View style={styles.container}>

      <StatusBar
        backgroundColor="#F0F8FA"
        barStyle="dark-content"
      />

      <View style={styles.logoContainer}>
        <Ionicons
          name="medical"
          size={76}
          style={styles.logoIcon}
        />
      </View>

      <Text style={styles.appName}>
        DPDRS
      </Text>

      <Text style={styles.tagline}>
        SMARTER HEALTHCARE, BETTER TOMORROW
      </Text>

      <Text style={styles.description}>
        AI-powered disease prediction and doctor
        {'\n'}
        recommendation system
      </Text>

      <View style={styles.loading}>
        <ActivityIndicator
          size="large"
          color="#087F8C"
        />

        <Text style={styles.loadingText}>
          Preparing your healthcare experience...
        </Text>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          YOUR HEALTH, OUR PRIORITY
        </Text>
      </View>

    </View>
  );
};

export default SplashScreen;
