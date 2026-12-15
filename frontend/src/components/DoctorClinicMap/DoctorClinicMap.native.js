
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';

const isValidCoordinate = (latitude, longitude) =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= -90 &&
  latitude <= 90 &&
  longitude >= -180 &&
  longitude <= 180 &&
  (latitude !== 0 || longitude !== 0);

export default function DoctorClinicMap({ doctor, patientLocation }) {
  const webViewRef = useRef(null);
  const [webReady, setWebReady] = useState(false);
  const [locationStatus, setLocationStatus] = useState(
    'Waiting for GPS location...'
  );
  const [locationError, setLocationError] = useState('');

  const coordinates = doctor?.location?.coordinates;

  const longitude = Number(coordinates?.[0]);
  const latitude = Number(coordinates?.[1]);

  const validClinic = isValidCoordinate(latitude, longitude);

  const initialPatient = useMemo(() => {
    const lat = Number(patientLocation?.latitude);
    const lng = Number(patientLocation?.longitude);

    if (!isValidCoordinate(lat, lng)) return null;

    return {
      latitude: lat,
      longitude: lng,
      accuracy: Number(patientLocation?.accuracy) || null,
    };
  }, [
    patientLocation?.latitude,
    patientLocation?.longitude,
    patientLocation?.accuracy,
  ]);

  const mapHtml = useMemo(() => {
    if (!validClinic) return null;

    const clinic = { latitude, longitude };
    const clinicName = JSON.stringify(
      doctor?.fullName || doctor?.name || 'Doctor Clinic'
    );

    const initialLocation = JSON.stringify(initialPatient);

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta
  name="viewport"
  content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
/>

<link
  rel="stylesheet"
  href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
/>

<style>
* {
  box-sizing: border-box;
}

html, body, #map {
  height: 100%;
  width: 100%;
  margin: 0;
  padding: 0;
  font-family: Arial, sans-serif;
}

#map {
  background: #F7F4EE;
}

.navigation-card {
  position: absolute;
  z-index: 1000;
  top: 12px;
  left: 12px;
  right: 12px;
  padding: 14px;
  border-radius: 14px;
  background: #40364B;
  color: white;
  box-shadow: 0 3px 12px #0003;
}

#turn-action {
  font-size: 19px;
  font-weight: 700;
  line-height: 1.3;
}

#turn-road {
  font-size: 13px;
  color: #E8E0F0;
  margin-top: 5px;
}

#turn-distance {
  font-size: 13px;
  color: #F2EAF8;
  margin-top: 7px;
  font-weight: 600;
}

#journey-info {
  position: absolute;
  z-index: 1000;
  left: 12px;
  right: 12px;
  bottom: 12px;
  background: white;
  border: 1px solid #E5DDED;
  border-radius: 14px;
  padding: 13px;
  box-shadow: 0 3px 12px #0002;
}

.metrics {
  display: flex;
  justify-content: space-around;
  align-items: center;
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric strong {
  font-size: 19px;
  color: #40364B;
}

.metric span {
  font-size: 11px;
  color: #756B7D;
}

.metric-divider {
  width: 1px;
  height: 36px;
  background: #E5DDED;
}

#location-status {
  font-size: 11px;
  color: #756B7D;
  margin-top: 10px;
  line-height: 1.5;
}

#navigation-status {
  font-size: 12px;
  color: #70558F;
  font-weight: 600;
  margin-top: 8px;
}

.map-button {
  position: absolute;
  z-index: 1000;
  right: 13px;
  background: white;
  border: 1px solid #E5DDED;
  border-radius: 9px;
  padding: 10px 12px;
  color: #514263;
  font-size: 12px;
  font-weight: 700;
  box-shadow: 0 2px 8px #0002;
}

#recenter {
  bottom: 158px;
}

#full-route {
  bottom: 205px;
}

.clinic-marker {
  width: 27px;
  height: 27px;
  background: #8B72AD;
  border: 3px solid white;
  border-radius: 50%;
  box-shadow: 0 2px 8px #555;
}

.patient-marker {
  width: 22px;
  height: 22px;
  background: #34765B;
  border: 3px solid white;
  border-radius: 50%;
  box-shadow: 0 2px 8px #555;
}

#arrival {
  display: none;
  background: #EAF5ED;
  border: 1px solid #B8DCC3;
  color: #27633E;
  border-radius: 9px;
  padding: 9px;
  font-weight: 700;
  font-size: 13px;
  margin-top: 9px;
}

.leaflet-control-attribution {
  font-size: 8px !important;
}
</style>
</head>

<body>
<div id="map"></div>

<div class="navigation-card">
  <div id="turn-action">Waiting for location</div>
  <div id="turn-road">GPS location is being prepared</div>
  <div id="turn-distance"></div>
</div>

<button id="full-route" class="map-button">Full route</button>
<button id="recenter" class="map-button">My location</button>

<div id="journey-info">
  <div class="metrics">
    <div class="metric">
      <strong id="remaining-distance">--</strong>
      <span>Remaining distance</span>
    </div>

    <div class="metric-divider"></div>

    <div class="metric">
      <strong id="remaining-time">--</strong>
      <span>Estimated time</span>
    </div>
  </div>

  <div id="location-status">Waiting for GPS...</div>
  <div id="navigation-status">Preparing navigation...</div>
  <div id="arrival">You have arrived at the clinic.</div>
</div>

<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

<script>
const clinic = ${JSON.stringify(clinic)};
const clinicName = ${clinicName};
const initialLocation = ${initialLocation};

const map = L.map('map', {
  zoomControl: false
}).setView(
  [clinic.latitude, clinic.longitude],
  14
);

L.tileLayer(
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }
).addTo(map);

const clinicIcon = L.divIcon({
  className: '',
  html: '<div class="clinic-marker"></div>',
  iconSize: [27, 27],
  iconAnchor: [13, 13]
});

const patientIcon = L.divIcon({
  className: '',
  html: '<div class="patient-marker"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11]
});

const clinicMarker = L.marker(
  [clinic.latitude, clinic.longitude],
  { icon: clinicIcon }
).addTo(map);

clinicMarker.bindPopup(clinicName);

let patientMarker = null;
let currentPosition = null;
let routeLine = null;
let routeData = null;
let routeCoordinates = [];
let maneuverPoints = [];
let lastRerouteAt = 0;
let offRouteCount = 0;
let routeRequestInProgress = false;
let hasArrived = false;
let lastFollowPosition = null;

const elements = {
  action: document.getElementById('turn-action'),
  road: document.getElementById('turn-road'),
  turnDistance: document.getElementById('turn-distance'),
  remainingDistance: document.getElementById('remaining-distance'),
  remainingTime: document.getElementById('remaining-time'),
  locationStatus: document.getElementById('location-status'),
  navigationStatus: document.getElementById('navigation-status'),
  arrival: document.getElementById('arrival')
};

function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '--';

  return meters >= 1000
    ? (meters / 1000).toFixed(1) + ' km'
    : Math.max(0, Math.round(meters)) + ' m';
}

function formatDuration(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));

  if (minutes < 60) return minutes + ' min';

  return Math.floor(minutes / 60) +
    ' hr ' + (minutes % 60) + ' min';
}

function distanceBetween(a, b) {
  const R = 6371000;
  const toRad = value => value * Math.PI / 180;

  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);

  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) *
    Math.cos(lat2) *
    Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(h));
}

function getAction(maneuver) {
  const type = maneuver?.type || 'continue';
  const modifier = maneuver?.modifier || '';

  const actions = {
    depart: 'Start your journey',
    arrive: 'You have arrived',
    turn: 'Turn ' + modifier,
    merge: 'Merge ' + modifier,
    fork: 'Keep ' + modifier,
    'end of road': 'At the end, turn ' + modifier,
    'on ramp': 'Take the ramp',
    'off ramp': 'Take the exit',
    roundabout: 'Enter the roundabout',
    rotary: 'Enter the rotary',
    continue: 'Continue straight',
    'new name': 'Continue straight'
  };

  return actions[type] || 'Continue on the route';
}

function getRoadName(step) {
  const name = String(step?.name || '').trim();

  return name && name.toLowerCase() !== 'unnamed road'
    ? name
    : 'Follow the road';
}

function setStatus(message) {
  elements.navigationStatus.textContent = message;
}

function setLocationStatus(accuracy) {
  if (!Number.isFinite(accuracy)) {
    elements.locationStatus.textContent =
      'GPS active. Location accuracy unavailable.';
    return;
  }

  const label = accuracy <= 30
    ? 'Good GPS accuracy'
    : accuracy <= 100
      ? 'Approximate GPS accuracy'
      : 'Low GPS accuracy';

  elements.locationStatus.textContent =
    label + ' • ±' + Math.round(accuracy) + ' m';
}

function routeDistanceFromIndex(startIndex, endIndex) {
  let total = 0;

  for (
    let i = startIndex;
    i < endIndex && i < routeCoordinates.length - 1;
    i++
  ) {
    total += distanceBetween(
      routeCoordinates[i],
      routeCoordinates[i + 1]
    );
  }

  return total;
}

function nearestRoutePoint(position) {
  let nearestIndex = 0;
  let nearestDistance = Infinity;

  routeCoordinates.forEach((point, index) => {
    const distance = distanceBetween(position, point);

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });

  return {
    index: nearestIndex,
    distance: nearestDistance
  };
}

function buildManeuvers(steps) {
  const result = [];

  steps.forEach(step => {
    const type = step.maneuver?.type || 'continue';

    if (
      ['depart', 'arrive', 'continue', 'new name'].includes(type)
    ) {
      return;
    }

    const location = step.maneuver?.location;

    if (!Array.isArray(location) || location.length < 2) return;

    const point = {
      lat: Number(location[1]),
      lng: Number(location[0])
    };

    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
      return;
    }

    let routeIndex = 0;
    let nearestDistance = Infinity;

    routeCoordinates.forEach((coordinate, index) => {
      const distance = distanceBetween(point, coordinate);

      if (distance < nearestDistance) {
        nearestDistance = distance;
        routeIndex = index;
      }
    });

    result.push({
      routeIndex,
      action: getAction(step.maneuver),
      road: getRoadName(step),
      type
    });
  });

  return result.sort((a, b) => a.routeIndex - b.routeIndex);
}

function renderNavigation(position, accuracy) {
  if (!routeData || !routeCoordinates.length) return;

  const nearest = nearestRoutePoint(position);
  const currentIndex = nearest.index;

  const remainingRouteDistance =
    routeDistanceFromIndex(currentIndex, routeCoordinates.length - 1);

  const totalDistance = routeData.distance || 1;
  const remainingRatio = Math.max(
    0,
    Math.min(1, remainingRouteDistance / totalDistance)
  );

  const remainingSeconds = routeData.duration * remainingRatio;

  elements.remainingDistance.textContent =
    formatDistance(remainingRouteDistance);

  elements.remainingTime.textContent =
    formatDuration(remainingSeconds);

  const nextManeuver = maneuverPoints.find(
    item => item.routeIndex > currentIndex + 2
  );

  if (nextManeuver) {
    const distanceToTurn = routeDistanceFromIndex(
      currentIndex,
      nextManeuver.routeIndex
    );

    elements.action.textContent = nextManeuver.action;
    elements.road.textContent = nextManeuver.road;
    elements.turnDistance.textContent =
      'In ' + formatDistance(distanceToTurn);
  } else {
    elements.action.textContent = 'Continue to the clinic';
    elements.road.textContent = 'Destination ahead';
    elements.turnDistance.textContent =
      formatDistance(remainingRouteDistance) + ' remaining';
  }

  const arrivalDistance = distanceBetween(position, {
    lat: clinic.latitude,
    lng: clinic.longitude
  });

  if (arrivalDistance <= 35) {
    hasArrived = true;
    elements.arrival.style.display = 'block';
    elements.action.textContent = 'You have arrived';
    elements.road.textContent = 'Destination reached';
    elements.turnDistance.textContent = '';
    setStatus('Navigation completed');
    return;
  }

  const offRouteThreshold = Math.max(
    80,
    Number.isFinite(accuracy) ? accuracy * 1.5 : 100
  );

  if (nearest.distance > offRouteThreshold && accuracy <= 100) {
    offRouteCount += 1;

    if (offRouteCount >= 2) {
      setStatus('You are off route. Finding a new route...');
      requestRoute(position, true);
    }
  } else {
    offRouteCount = 0;
  }
}

async function requestRoute(position, isReroute) {
  if (routeRequestInProgress || hasArrived) return;

  const now = Date.now();

  if (isReroute && now - lastRerouteAt < 12000) return;

  routeRequestInProgress = true;
  lastRerouteAt = now;

  if (!isReroute) {
    setStatus('Calculating driving route...');
  }

  try {
    const url =
      'https://router.project-osrm.org/route/v1/driving/' +
      position.lng + ',' + position.lat + ';' +
      clinic.longitude + ',' + clinic.latitude +
      '?overview=full&geometries=geojson&steps=true';

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error('Routing service unavailable');
    }

    const data = await response.json();

    if (data.code !== 'Ok' || !data.routes?.length) {
      throw new Error('No driving route found');
    }

    const route = data.routes[0];

    routeData = {
      distance: route.distance,
      duration: route.duration
    };

    routeCoordinates = route.geometry.coordinates.map(
      ([lng, lat]) => ({ lat, lng })
    );

    const steps = route.legs?.[0]?.steps || [];
    maneuverPoints = buildManeuvers(steps);

    if (routeLine) {
      map.removeLayer(routeLine);
    }

    routeLine = L.polyline(
      routeCoordinates.map(point => [point.lat, point.lng]),
      {
        color: '#8B72AD',
        weight: 6,
        opacity: 0.9
      }
    ).addTo(map);

    offRouteCount = 0;

    setStatus(
      isReroute
        ? 'New route calculated'
        : 'Live navigation ready'
    );

    renderNavigation(position, currentPosition?.accuracy);
  } catch (error) {
    setStatus(
      isReroute
        ? 'Unable to refresh route. Retrying when possible.'
        : 'Route unavailable. Please try again.'
    );
  } finally {
    routeRequestInProgress = false;
  }
}

function updatePatientLocation(latitude, longitude, accuracy) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const gpsAccuracy = Number(accuracy);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

  const position = { lat, lng };

  currentPosition = {
    ...position,
    accuracy: Number.isFinite(gpsAccuracy) ? gpsAccuracy : null
  };

  if (!patientMarker) {
    patientMarker = L.marker(
      [lat, lng],
      { icon: patientIcon }
    ).addTo(map).bindPopup('Your current location');
  } else {
    patientMarker.setLatLng([lat, lng]);
  }

  setLocationStatus(gpsAccuracy);

  if (!lastFollowPosition) {
    map.setView([lat, lng], 15);
    lastFollowPosition = position;
  } else {
    const movement = distanceBetween(lastFollowPosition, position);

    if (movement >= 8) {
      map.panTo([lat, lng], { animate: false });
      lastFollowPosition = position;
    }
  }

  if (!routeData) {
    requestRoute(position, false);
  } else {
    renderNavigation(position, gpsAccuracy);
  }
}

window.updatePatientLocation = updatePatientLocation;

document.getElementById('recenter').addEventListener('click', function() {
  if (!currentPosition) return;

  map.setView(
    [currentPosition.lat, currentPosition.lng],
    16
  );
});

document.getElementById('full-route').addEventListener('click', function() {
  if (routeLine) {
    map.fitBounds(routeLine.getBounds(), {
      padding: [45, 45]
    });
  } else {
    map.setView([clinic.latitude, clinic.longitude], 15);
  }
});

if (initialLocation) {
  updatePatientLocation(
    initialLocation.latitude,
    initialLocation.longitude,
    initialLocation.accuracy
  );
} else {
  elements.action.textContent = 'Waiting for GPS';
  elements.road.textContent = 'Enable location permission to navigate';
  elements.locationStatus.textContent =
    'Your current location has not been received yet.';
  setStatus('Waiting for live location');
}

window.ReactNativeWebView?.postMessage('MAP_READY');
</script>
</body>
</html>`;
  }, [
    validClinic,
    latitude,
    longitude,
    doctor?.fullName,
    doctor?.name,
    initialPatient,
  ]);

  useEffect(() => {
    let subscription;
    let mounted = true;

    const startLiveLocation = async () => {
      try {
        const permission =
          await Location.requestForegroundPermissionsAsync();

        if (!mounted) return;

        if (permission.status !== 'granted') {
          setLocationStatus('Location permission not granted');
          setLocationError(
            'Allow location permission to use live navigation.'
          );
          return;
        }

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
          mayShowUserSettingsDialog: true,
        });

        if (!mounted) return;

        const first = current.coords;

        if (isValidCoordinate(first.latitude, first.longitude)) {
          sendLocationToMap(
            first.latitude,
            first.longitude,
            first.accuracy
          );
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 3000,
            distanceInterval: 5,
            mayShowUserSettingsDialog: true,
          },
          position => {
            if (!mounted) return;

            const coords = position.coords;

            if (
              !isValidCoordinate(
                coords.latitude,
                coords.longitude
              )
            ) {
              return;
            }

            sendLocationToMap(
              coords.latitude,
              coords.longitude,
              coords.accuracy
            );
          }
        );
      } catch (error) {
        if (!mounted) return;

        setLocationError(
          error?.message || 'Unable to access live GPS location.'
        );
        setLocationStatus('GPS unavailable');
      }
    };

    startLiveLocation();

    return () => {
      mounted = false;

      if (subscription) {
        subscription.remove();
      }
    };
  }, []);

  const sendLocationToMap = (lat, lng, accuracy) => {
    if (!webReady || !webViewRef.current) return;

    const safeAccuracy = Number.isFinite(accuracy)
      ? accuracy
      : null;

    const script =
      `window.updatePatientLocation(` +
      `${JSON.stringify(lat)},` +
      `${JSON.stringify(lng)},` +
      `${JSON.stringify(safeAccuracy)}` +
      `); true;`;

    webViewRef.current.injectJavaScript(script);
  };

  const handleWebViewMessage = event => {
    if (event.nativeEvent.data === 'MAP_READY') {
      setWebReady(true);
      setLocationStatus('Map ready. Starting live GPS...');
    }
  };

  if (!validClinic || !mapHtml) {
    return (
      <View style={styles.error}>
        <Text style={styles.errorText}>
          Clinic coordinates are not available for this doctor.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: mapHtml }}
        javaScriptEnabled
        domStorageEnabled
        onLoadEnd={() => setWebReady(true)}
        onMessage={handleWebViewMessage}
        geolocationEnabled
        style={styles.webview}
      />

      {!!locationError && (
        <View style={styles.locationNotice}>
          <Text style={styles.locationNoticeText}>
            {locationError}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 500,
    width: '100%',
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#F7F4EE',
  },
  webview: {
    flex: 1,
    backgroundColor: '#F7F4EE',
  },
  error: {
    height: 250,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F7F4EE',
    borderRadius: 12,
  },
  errorText: {
    color: '#6B5A7D',
    textAlign: 'center',
  },
  locationNotice: {
    padding: 8,
    backgroundColor: '#FFF7E8',
  },
  locationNoticeText: {
    color: '#815A19',
    fontSize: 11,
    textAlign: 'center',
  },
});
