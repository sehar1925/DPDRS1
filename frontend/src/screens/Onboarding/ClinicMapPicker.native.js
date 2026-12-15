import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const ClinicMapPicker = ({ value }) => {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Clinic Map</Text>

      <Text style={styles.message}>
        Interactive map selection is available on the web version.
        You can use the Capture Clinic Location button to get your
        current GPS coordinates on this device.
      </Text>

      {value && (
        <Text style={styles.coordinates}>
          Selected location: {value.latitude.toFixed(6)}, {value.longitude.toFixed(6)}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F7F4EE',
    borderWidth: 1,
    borderColor: '#E5DDED',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#5B4778',
    marginBottom: 6,
  },
  message: {
    fontSize: 13,
    lineHeight: 20,
    color: '#625B68',
  },
  coordinates: {
    marginTop: 8,
    fontSize: 12,
    color: '#15803D',
  },
});

export default ClinicMapPicker;
