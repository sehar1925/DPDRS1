
import { Platform } from 'react-native';
import * as Location from 'expo-location';

const DEFAULT_MAX_ACCURACY_METERS = 100;
const DEFAULT_TIMEOUT_MS = 20000;
const MAX_LOCATION_AGE_MS = 60000;

const createResult = ({
  status,
  latitude = null,
  longitude = null,
  accuracy = null,
  timestamp = null,
  source = null,
  message = '',
}) => ({
  status,
  isUsable: status === 'precise',
  latitude,
  longitude,
  accuracy,
  timestamp,
  source,
  message,
});

const validateCoordinates = (latitude, longitude) => (
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= -90 &&
  latitude <= 90 &&
  longitude >= -180 &&
  longitude <= 180
);

const evaluatePosition = (
  position,
  source,
  maxAccuracyMeters
) => {
  const rawLatitude = position?.coords?.latitude;
  const rawLongitude = position?.coords?.longitude;
  const rawAccuracy = position?.coords?.accuracy;
  const rawTimestamp = position?.timestamp;

  if (
    rawLatitude == null ||
    rawLongitude == null ||
    rawAccuracy == null ||
    rawTimestamp == null
  ) {
    return createResult({
      status: 'unavailable',
      source,
      message: 'GPS location data is incomplete.',
    });
  }

  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  const accuracy = Number(rawAccuracy);
  const timestamp = Number(rawTimestamp);
  const age = Date.now() - timestamp;

  if (
    !validateCoordinates(latitude, longitude) ||
    !Number.isFinite(accuracy) ||
    accuracy <= 0 ||
    !Number.isFinite(timestamp) ||
    age < -5000
  ) {
    return createResult({
      status: 'unavailable',
      source,
      message: 'GPS returned invalid location data.',
    });
  }

  if (age > MAX_LOCATION_AGE_MS) {
    return createResult({
      status: 'unavailable',
      source,
      message: 'GPS location is outdated. Please try again.',
    });
  }

  if (accuracy > maxAccuracyMeters) {
    return createResult({
      status: 'unreliable',
      latitude,
      longitude,
      accuracy,
      timestamp,
      source,
      message: `GPS accuracy is too low (${Math.round(accuracy)}m).`,
    });
  }

  return createResult({
    status: 'precise',
    latitude,
    longitude,
    accuracy,
    timestamp,
    source,
    message: 'Current location acquired successfully.',
  });
};

// --------------------------------------------------
// BROWSER GPS
// --------------------------------------------------

const getBrowserLocation = ({
  maxAccuracyMeters,
  timeoutMs,
}) => {
  return new Promise((resolve) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      resolve(createResult({
        status: 'unavailable',
        source: 'browser-geolocation',
        message: 'Browser geolocation is not available.',
      }));
      return;
    }

    let watchId = null;
    let timeoutId = null;
    let completed = false;
    let bestResult = null;

    const finish = (result) => {
      if (completed) return;

      completed = true;

      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }

      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      resolve(result);
    };

    const getBestOrUnavailable = (message) => (
      bestResult ||
      createResult({
        status: 'unavailable',
        source: 'browser-geolocation',
        message,
      })
    );

    // Start timeout before registering the GPS watcher.
    timeoutId = setTimeout(() => {
      finish(
        getBestOrUnavailable('GPS request timed out.')
      );
    }, timeoutMs);

    const handleError = (error) => {
      if (error?.code === 1) {
        finish(createResult({
          status: 'permission_denied',
          source: 'browser-geolocation',
          message: 'Location permission was denied.',
        }));
        return;
      }

      if (error?.code === 2) {
        finish(
          getBestOrUnavailable(
            'Browser could not determine your location.'
          )
        );
        return;
      }

      if (error?.code === 3) {
        finish(
          getBestOrUnavailable('GPS request timed out.')
        );
      }
    };

    try {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (completed) return;

          const result = evaluatePosition(
            position,
            'browser-geolocation',
            maxAccuracyMeters
          );

          if (result.status === 'precise') {
            finish(result);
            return;
          }

          if (
            result.status === 'unreliable' &&
            (
              !bestResult ||
              result.accuracy < bestResult.accuracy
            )
          ) {
            bestResult = result;
          }
        },
        handleError,
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: timeoutMs,
        }
      );
    } catch (error) {
      finish(createResult({
        status: 'unavailable',
        source: 'browser-geolocation',
        message: error?.message || 'Browser GPS failed.',
      }));
    }
  });
};

// --------------------------------------------------
// NATIVE GPS TIMEOUT
// --------------------------------------------------

const withTimeout = (promise, timeoutMs) => {
  let timeoutId;

  const timeoutPromise = new Promise((resolve, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error('GPS request timed out.'));
    }, timeoutMs);
  });

  return Promise.race([
    promise,
    timeoutPromise,
  ]).finally(() => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  });
};

// --------------------------------------------------
// NATIVE GPS
// --------------------------------------------------

const getNativeLocation = async ({
  maxAccuracyMeters,
  timeoutMs,
}) => {
  try {
    const position = await withTimeout(
      (async () => {
        const permission =
          await Location.requestForegroundPermissionsAsync();

        if (permission.status !== 'granted') {
          return {
            permissionDenied: true,
          };
        }

        return Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Highest,
          mayShowUserSettingsDialog: true,
        });
      })(),
      timeoutMs
    );

    if (position?.permissionDenied) {
      return createResult({
        status: 'permission_denied',
        source: 'expo-location',
        message: 'Location permission was not granted.',
      });
    }

    return evaluatePosition(
      position,
      'expo-location',
      maxAccuracyMeters
    );
  } catch (error) {
    return createResult({
      status: 'unavailable',
      source: 'expo-location',
      message: error?.message || 'Device GPS could not be accessed.',
    });
  }
};

// --------------------------------------------------
// PUBLIC LOCATION SERVICE
// --------------------------------------------------

export const getCurrentLocation = async ({
  maxAccuracyMeters = DEFAULT_MAX_ACCURACY_METERS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) => {
  if (
    !Number.isFinite(maxAccuracyMeters) ||
    maxAccuracyMeters <= 0 ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  ) {
    return createResult({
      status: 'unavailable',
      message: 'Invalid GPS configuration.',
    });
  }

  if (Platform.OS === 'web') {
    return getBrowserLocation({
      maxAccuracyMeters,
      timeoutMs,
    });
  }

  return getNativeLocation({
    maxAccuracyMeters,
    timeoutMs,
  });
};
