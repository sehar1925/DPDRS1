
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import L from 'leaflet';

import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import 'leaflet/dist/leaflet.css';

// --------------------------------------------------
// MAP MARKERS
// --------------------------------------------------

const doctorIcon = L.divIcon({
  className: 'doctor-clinic-marker',
  html: '<div style="width:28px;height:28px;background:#8B72AD;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #555"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const patientIcon = L.divIcon({
  className: 'patient-location-marker',
  html: '<div style="width:22px;height:22px;background:#34765B;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #555"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const manualLocationIcon = L.divIcon({
  className: 'manual-location-marker',
  html: '<div style="width:26px;height:26px;background:#D97706;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #555"></div>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const toRadians = (value) => (value * Math.PI) / 180;

const calculateDistance = (a, b) => {
  if (!a || !b) return Infinity;

  const earthRadius = 6371000;

  const lat1 = toRadians(a[0]);
  const lat2 = toRadians(b[0]);

  const deltaLat = toRadians(b[0] - a[0]);
  const deltaLon = toRadians(b[1] - a[1]);

  const value =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLon / 2) ** 2;

  return (
    2 *
    earthRadius *
    Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
  );
};

const formatDuration = (seconds) => {
  const minutes = Math.max(0, Math.round(seconds / 60));

  if (minutes < 60) return `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return remainingMinutes
    ? `${hours} hr ${remainingMinutes} min`
    : `${hours} hr`;
};

const formatDistance = (meters) => {
  if (!Number.isFinite(meters)) return '--';

  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }

  return `${Math.max(0, Math.round(meters))} m`;
};

const isValidCoordinates = (latitude, longitude) => {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    (latitude !== 0 || longitude !== 0)
  );
};

const getInstruction = (step) => {
  const maneuver = step.maneuver || {};

  const type = maneuver.type || 'continue';
  const modifier = maneuver.modifier || '';

  const instructions = {
    depart: 'Start your journey',
    arrive: 'You have arrived',
    turn: modifier ? `Turn ${modifier}` : 'Turn',
    merge: modifier ? `Merge ${modifier}` : 'Merge',
    fork: modifier ? `Keep ${modifier}` : 'Keep to the road',
    'end of road': modifier
      ? `At the end of the road, turn ${modifier}`
      : 'At the end of the road',
    'on ramp': 'Take the ramp',
    'off ramp': 'Take the exit ramp',
    roundabout: 'Enter the roundabout',
    rotary: 'Enter the rotary',
    continue: 'Continue straight',
    'new name': 'Continue on the road',
    notification: 'Follow the road',
  };

  return instructions[type] || 'Follow the road';
};

const getRoadName = (step) => {
  const name = String(step?.name || '').trim();

  if (!name || name.toLowerCase() === 'unnamed road') {
    return '';
  }

  return name;
};

const findNearestRoutePoint = (position, path) => {
  if (!position || !path?.length) {
    return { index: 0, distance: Infinity };
  }

  let nearestIndex = 0;
  let nearestDistance = Infinity;

  path.forEach((point, index) => {
    const distance = calculateDistance(position, point);

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });

  return {
    index: nearestIndex,
    distance: nearestDistance,
  };
};

const getPathDistance = (path, startIndex, endIndex) => {
  if (!path?.length) return 0;

  const start = Math.max(0, Math.min(startIndex, path.length - 1));
  const end = Math.max(start, Math.min(endIndex, path.length - 1));

  let distance = 0;

  for (let index = start; index < end; index += 1) {
    distance += calculateDistance(path[index], path[index + 1]);
  }

  return distance;
};

const buildManeuvers = (steps, path) => {
  return steps
    .map((step) => {
      const type = step?.maneuver?.type || 'continue';

      if (
        type === 'depart' ||
        type === 'arrive' ||
        type === 'continue' ||
        type === 'new name' ||
        type === 'notification'
      ) {
        return null;
      }

      const location = step?.maneuver?.location;

      if (!Array.isArray(location) || location.length < 2) {
        return null;
      }

      const maneuverPosition = [
        Number(location[1]),
        Number(location[0]),
      ];

      const nearest = findNearestRoutePoint(
        maneuverPosition,
        path
      );

      return {
        type,
        action: getInstruction(step),
        road: getRoadName(step),
        index: nearest.index,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);
};

// --------------------------------------------------
// MANUAL LOCATION MAP CLICK
// --------------------------------------------------

const ManualLocationClickHandler = ({
  selectingLocation,
  onLocationSelect,
}) => {
  useMapEvents({
    click(event) {
      if (!selectingLocation) return;

      onLocationSelect([
        event.latlng.lat,
        event.latlng.lng,
      ]);
    },
  });

  return null;
};

// --------------------------------------------------
// MAP AUTO UPDATE
// --------------------------------------------------

const MapUpdater = ({
  routeCoordinates,
  navigationActive,
  currentPosition,
}) => {
  const map = useMap();

  useEffect(() => {
    if (routeCoordinates?.length > 1 && !navigationActive) {
      map.fitBounds(
        L.latLngBounds(routeCoordinates),
        {
          padding: [45, 45],
          maxZoom: 16,
        }
      );
    }
  }, [routeCoordinates, navigationActive, map]);

  useEffect(() => {
    if (navigationActive && currentPosition) {
      map.setView(currentPosition, 16);
    }
  }, [navigationActive, currentPosition, map]);

  return null;
};

// --------------------------------------------------
// MAP CONTROLS
// --------------------------------------------------

const MapControls = ({
  currentPosition,
  doctorPosition,
  routeCoordinates,
  selectingLocation,
  selectedManualPosition,
  navigationActive,
  onStartSelecting,
  onCancelSelecting,
  onConfirmLocation,
}) => {
  const map = useMap();

  const showFullRoute = () => {
    if (routeCoordinates?.length > 1) {
      map.fitBounds(
        L.latLngBounds(routeCoordinates),
        { padding: [45, 45] }
      );
    } else if (currentPosition) {
      map.fitBounds(
        L.latLngBounds([currentPosition, doctorPosition]),
        { padding: [45, 45] }
      );
    } else {
      map.setView(doctorPosition, 15);
    }
  };

  const recenter = () => {
    if (currentPosition) {
      map.setView(currentPosition, 16);
    }
  };

  const selectManualLocation = () => {
    onStartSelecting();

    map.setView(
      currentPosition || doctorPosition,
      15
    );
  };

  return (
    <div className="dpdrs-map-controls">
      <button type="button" onClick={showFullRoute}>
        ⌖ Show full route
      </button>

      {!navigationActive && !selectingLocation && (
        <button
          type="button"
          onClick={selectManualLocation}
        >
          📍 Set My Location
        </button>
      )}

      {selectingLocation && (
        <>
          <button
            type="button"
            onClick={onCancelSelecting}
          >
            Cancel Selection
          </button>

          {selectedManualPosition && (
            <button
              type="button"
              onClick={onConfirmLocation}
            >
              Confirm This Location
            </button>
          )}
        </>
      )}

      {currentPosition && !selectingLocation && (
        <button type="button" onClick={recenter}>
          ◎ My location
        </button>
      )}
    </div>
  );
};

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

export default function DoctorClinicMap({
  doctor,
  patientLocation,
}) {
  // ------------------------------------------------
  // CLINIC COORDINATES
  // ------------------------------------------------

  const coordinates = doctor?.location?.coordinates;

  // GeoJSON format: [longitude, latitude]
  const longitude = Number(coordinates?.[0]);
  const latitude = Number(coordinates?.[1]);

  const validLocation = isValidCoordinates(
    latitude,
    longitude
  );

  const doctorPosition = useMemo(
    () => [latitude, longitude],
    [latitude, longitude]
  );

  // ------------------------------------------------
  // INITIAL PATIENT LOCATION
  // ------------------------------------------------

  const initialLatitude = Number(patientLocation?.latitude);
  const initialLongitude = Number(patientLocation?.longitude);
  const initialAccuracy = Number(patientLocation?.accuracy);

  const validInitialPatientLocation =
    isValidCoordinates(initialLatitude, initialLongitude) &&
    Number.isFinite(initialAccuracy) &&
    initialAccuracy >= 0 &&
    initialAccuracy <= 100;

  // ------------------------------------------------
  // STATES
  // ------------------------------------------------

  const [currentPosition, setCurrentPosition] = useState(
    validInitialPatientLocation
      ? [initialLatitude, initialLongitude]
      : null
  );

  const [routeData, setRouteData] = useState(null);
  const [progressIndex, setProgressIndex] = useState(0);

  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [gpsError, setGpsError] = useState('');

  const [gpsAccuracy, setGpsAccuracy] = useState(
    validInitialPatientLocation ? initialAccuracy : null
  );

  const [locationSource, setLocationSource] = useState(
    validInitialPatientLocation ? 'GPS' : 'Unavailable'
  );

  const [selectingLocation, setSelectingLocation] = useState(false);
  const [selectedManualPosition, setSelectedManualPosition] =
    useState(null);

  const [navigationActive, setNavigationActive] = useState(false);

  const [navigationStatus, setNavigationStatus] = useState(
    'Preview your route before starting navigation.'
  );

  // ------------------------------------------------
  // REFS
  // ------------------------------------------------

  const watchIdRef = useRef(null);
  const routeRef = useRef(null);

  const reroutingRef = useRef(false);
  const offRouteCountRef = useRef(0);
  const lastRerouteTimeRef = useRef(0);
  const initialRouteRequestedRef = useRef(false);
  const mountedRef = useRef(true);
  const arrivalCountRef = useRef(0);

  // ------------------------------------------------
  // UPDATE INITIAL GPS LOCATION
  // ------------------------------------------------

  useEffect(() => {
    if (!validInitialPatientLocation) return;

    // Never overwrite a manually confirmed location.
    if (locationSource === 'Manual') return;

    setCurrentPosition([
      initialLatitude,
      initialLongitude,
    ]);

    setGpsAccuracy(initialAccuracy);
    setLocationSource('GPS');
  }, [
    validInitialPatientLocation,
    initialLatitude,
    initialLongitude,
    initialAccuracy,
    locationSource,
  ]);

  // ------------------------------------------------
  // MANUAL LOCATION SELECTION
  // ------------------------------------------------

  const handleManualLocationSelect = (position) => {
    if (!Array.isArray(position) || position.length !== 2) {
      return;
    }

    const lat = Number(position[0]);
    const lng = Number(position[1]);

    if (!isValidCoordinates(lat, lng)) {
      return;
    }

    setSelectedManualPosition([lat, lng]);
  };

  const confirmManualLocation = () => {
    if (!selectedManualPosition || navigationActive) return;

    const confirmedPosition = [...selectedManualPosition];

    // Stop any existing browser GPS watcher.
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setNavigationActive(false);

    setCurrentPosition(confirmedPosition);
    setGpsAccuracy(null);
    setLocationSource('Manual');
    setGpsError('');

    setSelectingLocation(false);
    setSelectedManualPosition(null);

    // Reset previous route.
    routeRef.current = null;
    setRouteData(null);
    setProgressIndex(0);

    reroutingRef.current = false;
    offRouteCountRef.current = 0;
    arrivalCountRef.current = 0;
    initialRouteRequestedRef.current = false;

    setNavigationStatus(
      'Manual location confirmed. Calculating your clinic route...'
    );
  };

  const startManualSelection = () => {
    if (navigationActive) return;

    setSelectedManualPosition(null);
    setSelectingLocation(true);

    setNavigationStatus(
      'Select your location on the map and confirm it.'
    );
  };

  const cancelManualSelection = () => {
    setSelectingLocation(false);
    setSelectedManualPosition(null);

    setNavigationStatus(
      'Location selection cancelled.'
    );
  };

  // ------------------------------------------------
  // ROUTE CALCULATION
  // ------------------------------------------------

  const calculateRoute = useCallback(
    async (origin, isReroute = false) => {
      if (!validLocation || !origin) return;

      if (reroutingRef.current) return;

      reroutingRef.current = true;

      if (mountedRef.current) {
        setRouteLoading(true);
        setRouteError('');

        setNavigationStatus(
          isReroute
            ? 'Finding a new route...'
            : 'Calculating driving route...'
        );
      }

      try {
        const [originLat, originLon] = origin;

        const url =
          `https://router.project-osrm.org/route/v1/driving/` +
          `${originLon},${originLat};${longitude},${latitude}` +
          `?overview=full&geometries=geojson&steps=true`;

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(
            'Route service is currently unavailable.'
          );
        }

        const data = await response.json();

        if (data.code !== 'Ok' || !data.routes?.length) {
          throw new Error(
            'No driving route could be found for this location.'
          );
        }

        const route = data.routes[0];

        const path = route.geometry.coordinates.map(
          ([lon, lat]) => [lat, lon]
        );

        const steps = route.legs?.[0]?.steps || [];
        const maneuvers = buildManeuvers(steps, path);

        const newRoute = {
          path,
          maneuvers,
          distance: Number(route.distance) || 0,
          duration: Number(route.duration) || 0,
          progressIndex: 0,
        };

        if (!mountedRef.current) return;

        routeRef.current = newRoute;

        setRouteData(newRoute);
        setProgressIndex(0);

        offRouteCountRef.current = 0;
        arrivalCountRef.current = 0;
        lastRerouteTimeRef.current = Date.now();

        setNavigationStatus(
          isReroute
            ? 'New route found. Continue towards your destination.'
            : 'Route ready.'
        );
      } catch (error) {
        if (mountedRef.current) {
          setRouteError(
            error.message || 'Unable to calculate route.'
          );

          setNavigationStatus(
            isReroute
              ? 'Unable to find an alternative route.'
              : 'Route could not be calculated.'
          );
        }
      } finally {
        reroutingRef.current = false;

        if (mountedRef.current) {
          setRouteLoading(false);
        }
      }
    },
    [validLocation, latitude, longitude]
  );

  // ------------------------------------------------
  // AUTOMATIC ROUTE PREVIEW
  // ------------------------------------------------

  useEffect(() => {
    if (
      !validLocation ||
      !currentPosition ||
      navigationActive ||
      selectingLocation
    ) {
      return;
    }

    if (routeRef.current) return;

    calculateRoute(currentPosition, false);
  }, [
    validLocation,
    currentPosition,
    navigationActive,
    selectingLocation,
    calculateRoute,
  ]);

  // ------------------------------------------------
  // LIVE GPS LOCATION UPDATES
  // ------------------------------------------------

  const handleLivePosition = useCallback(
    (position) => {
      if (!position?.coords) return false;

      const latitudeValue = Number(position.coords.latitude);
      const longitudeValue = Number(position.coords.longitude);
      const accuracyValue = Number(position.coords.accuracy);
      const timestamp = Number(position.timestamp);

      if (!isValidCoordinates(latitudeValue, longitudeValue)) {
        setGpsError('Received GPS coordinates are invalid.');
        return false;
      }

      if (
        !Number.isFinite(accuracyValue) ||
        accuracyValue <= 0 ||
        accuracyValue > 100
      ) {
        setGpsError(
          'GPS accuracy is too low. Your previous location has been preserved.'
        );

        return false;
      }

      const now = Date.now();

      if (
        !Number.isFinite(timestamp) ||
        timestamp > now + 5000 ||
        now - timestamp > 60000
      ) {
        setGpsError(
          'GPS location is outdated. Waiting for a fresh location.'
        );

        return false;
      }

      const newPosition = [
        latitudeValue,
        longitudeValue,
      ];

      setCurrentPosition(newPosition);
      setGpsAccuracy(accuracyValue);
      setLocationSource('GPS');
      setGpsError('');

      // First GPS fix after Start Navigation.
      if (!initialRouteRequestedRef.current) {
        initialRouteRequestedRef.current = true;
        calculateRoute(newPosition, false);
        return true;
      }

      const route = routeRef.current;

      if (!route?.path?.length || reroutingRef.current) {
        return true;
      }

      const nearest = findNearestRoutePoint(
        newPosition,
        route.path
      );

      const nextProgress = Math.max(
        route.progressIndex || 0,
        nearest.index
      );

      route.progressIndex = nextProgress;
      setProgressIndex(nextProgress);

      // --------------------------------------------
      // OFF-ROUTE DETECTION
      // --------------------------------------------

      const offRouteThreshold = Math.max(
        50,
        Math.min(150, accuracyValue * 1.5)
      );

      if (nearest.distance > offRouteThreshold) {
        offRouteCountRef.current += 1;
      } else {
        offRouteCountRef.current = 0;
      }

      const enoughOffRouteUpdates =
        offRouteCountRef.current >= 3;

      const rerouteCooldownPassed =
        Date.now() - lastRerouteTimeRef.current >= 15000;

      if (
        enoughOffRouteUpdates &&
        rerouteCooldownPassed &&
        !reroutingRef.current
      ) {
        offRouteCountRef.current = 0;
        calculateRoute(newPosition, true);
        return true;
      }

      // --------------------------------------------
      // ARRIVAL DETECTION
      // --------------------------------------------

      const distanceToClinic = calculateDistance(
        newPosition,
        doctorPosition
      );

      const arrivalThreshold = Math.max(
        25,
        Math.min(50, accuracyValue)
      );

      if (distanceToClinic <= arrivalThreshold) {
        arrivalCountRef.current += 1;
      } else {
        arrivalCountRef.current = 0;
      }

      // Require multiple consecutive accurate GPS fixes.
      if (arrivalCountRef.current >= 3) {
        setNavigationStatus(
          'You have arrived at the clinic.'
        );

        setNavigationActive(false);

        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(
            watchIdRef.current
          );

          watchIdRef.current = null;
        }
      }

      return true;
    },
    [calculateRoute, doctorPosition]
  );

  // ------------------------------------------------
  // START NAVIGATION
  // ------------------------------------------------

  const startNavigation = () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      setGpsError(
        'GPS location is not supported by this browser.'
      );
      return;
    }

    if (selectingLocation) {
      setGpsError(
        'Please confirm or cancel location selection first.'
      );
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(
        watchIdRef.current
      );

      watchIdRef.current = null;
    }

    initialRouteRequestedRef.current = false;
    offRouteCountRef.current = 0;
    arrivalCountRef.current = 0;

    setGpsError('');
    setRouteError('');
    setNavigationActive(true);

    setNavigationStatus(
      'Getting your current location...'
    );

    setRouteData(null);
    routeRef.current = null;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        handleLivePosition(position);

        if (!mountedRef.current) return;

        setNavigationStatus(
          'Live navigation started. Waiting for accurate GPS updates when needed.'
        );

        watchIdRef.current =
          navigator.geolocation.watchPosition(
            handleLivePosition,
            (error) => {
              setGpsError(
                error.message ||
                  'Unable to update your live location.'
              );
            },
            {
              enableHighAccuracy: true,
              maximumAge: 0,
              timeout: 20000,
            }
          );
      },
      (error) => {
        setNavigationActive(false);

        const messages = {
          1: 'Location permission was denied. Allow location access in your browser.',
          2: 'Your current location is unavailable. Please check GPS or location services.',
          3: 'Getting your location timed out. Please try again.',
        };

        setGpsError(
          messages[error.code] ||
            'Unable to access your current location.'
        );

        setNavigationStatus(
          'Navigation could not be started.'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      }
    );
  };

  // ------------------------------------------------
  // STOP NAVIGATION
  // ------------------------------------------------

  const stopNavigation = () => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(
        watchIdRef.current
      );

      watchIdRef.current = null;
    }

    setNavigationActive(false);
    initialRouteRequestedRef.current = false;

    setNavigationStatus(
      'Navigation stopped. Your route preview is available.'
    );
  };

  // ------------------------------------------------
  // CLEANUP
  // ------------------------------------------------

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      if (
        watchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );

        watchIdRef.current = null;
      }
    };
  }, []);

  // ------------------------------------------------
  // NAVIGATION GUIDANCE
  // ------------------------------------------------

  const navigationInfo = useMemo(() => {
    if (!routeData?.path?.length) return null;

    const path = routeData.path;

    const nearest = findNearestRoutePoint(
      currentPosition,
      path
    );

    const currentIndex = Math.max(
      progressIndex,
      nearest.index
    );

    const remainingDistance = getPathDistance(
      path,
      currentIndex,
      path.length - 1
    );

    const remainingDuration =
      routeData.distance > 0
        ? (remainingDistance / routeData.distance) *
          routeData.duration
        : 0;

    const nextManeuver = routeData.maneuvers.find(
      (item) => item.index > currentIndex + 1
    );

    let nextAction = 'Continue towards your destination';
    let nextRoad = '';
    let nextDistance = remainingDistance;

    if (nextManeuver) {
      nextAction = nextManeuver.action;
      nextRoad = nextManeuver.road;

      nextDistance = getPathDistance(
        path,
        currentIndex,
        nextManeuver.index
      );
    }

    if (remainingDistance <= 30) {
      nextAction = 'You are approaching the clinic';
      nextRoad = '';
      nextDistance = remainingDistance;
    }

    return {
      remainingDistance,
      remainingDuration,
      nextAction,
      nextRoad,
      nextDistance,
    };
  }, [
    routeData,
    currentPosition,
    progressIndex,
  ]);

  // ------------------------------------------------
  // INVALID CLINIC LOCATION
  // ------------------------------------------------

  if (!validLocation) {
    return (
      <div style={styles.message}>
        <strong>Clinic location unavailable</strong>

        <p>
          This doctor has not saved valid clinic map
          coordinates. Please check the clinic address.
        </p>
      </div>
    );
  }

  const routeCoordinates = routeData?.path || [];

  const gpsAccuracyLabel =
    gpsAccuracy === null
      ? 'Accuracy unavailable'
      : gpsAccuracy <= 30
        ? `GPS accuracy: ${Math.round(gpsAccuracy)} m · Good`
        : `GPS accuracy: ${Math.round(gpsAccuracy)} m · Moderate`;

  const locationSourceLabel =
    locationSource === 'Manual'
      ? 'Manual location selected'
      : locationSource === 'GPS'
        ? gpsAccuracyLabel
        : 'Current location unavailable';

  // ------------------------------------------------
  // UI
  // ------------------------------------------------

  return (
    <div
      className="dpdrs-navigation"
      style={styles.container}
    >
      <style>{`
        .dpdrs-navigation * {
          box-sizing: border-box;
        }

        .dpdrs-map-controls {
          position: absolute;
          z-index: 1000;
          right: 12px;
          bottom: 20px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-width: calc(100% - 24px);
        }

        .dpdrs-map-controls button {
          background: white;
          border: 1px solid #E5DDED;
          border-radius: 9px;
          padding: 10px 12px;
          color: #514263;
          font-weight: 600;
          cursor: pointer;
          box-shadow: 0 2px 8px #0002;
        }

        .dpdrs-map-controls button:hover {
          background: #F7F4EE;
        }

        .dpdrs-navigation button:focus-visible {
          outline: 2px solid #8B72AD;
          outline-offset: 3px;
        }

        .dpdrs-navigation .leaflet-container {
          font-family: Arial, sans-serif;
        }

        .dpdrs-navigation .leaflet-control-attribution {
          font-size: 9px;
        }

        @media (max-width: 600px) {
          .dpdrs-navigation .dpdrs-map {
            height: 300px !important;
          }

          .dpdrs-map-controls button {
            padding: 8px 10px;
            font-size: 11px;
          }
        }
      `}</style>

      {/* CLINIC HEADER */}

      <div style={styles.header}>
        <div>
          <div style={styles.doctorName}>
            {doctor?.fullName || 'Doctor'}
          </div>

          <div style={styles.address}>
            {doctor?.clinicAddress ||
              'Clinic address not provided'}

            {doctor?.clinicCity
              ? `, ${doctor.clinicCity}`
              : ''}
          </div>
        </div>
      </div>

      {/* MAP */}

      <div style={styles.mapWrapper}>
        {selectingLocation && (
          <div style={styles.mapInstruction}>
            Move and zoom the map to your location.
            Tap the map to place your pin, then confirm it.
          </div>
        )}

        <MapContainer
          center={currentPosition || doctorPosition}
          zoom={15}
          scrollWheelZoom
          style={styles.map}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <ManualLocationClickHandler
            selectingLocation={selectingLocation}
            onLocationSelect={handleManualLocationSelect}
          />

          <MapUpdater
            routeCoordinates={routeCoordinates}
            navigationActive={navigationActive}
            currentPosition={currentPosition}
          />

          <MapControls
            currentPosition={currentPosition}
            doctorPosition={doctorPosition}
            routeCoordinates={routeCoordinates}
            selectingLocation={selectingLocation}
            selectedManualPosition={selectedManualPosition}
            navigationActive={navigationActive}
            onStartSelecting={startManualSelection}
            onCancelSelecting={cancelManualSelection}
            onConfirmLocation={confirmManualLocation}
          />

          {/* CLINIC MARKER */}

          <Marker
            position={doctorPosition}
            icon={doctorIcon}
          />

          {/* CONFIRMED PATIENT LOCATION */}

          {currentPosition && (
            <Marker
              position={currentPosition}
              icon={patientIcon}
            />
          )}

          {/* TEMPORARY MANUAL LOCATION PIN */}

          {selectedManualPosition && (
            <Marker
              position={selectedManualPosition}
              icon={manualLocationIcon}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const marker = event.target;
                  const position = marker.getLatLng();

                  handleManualLocationSelect([
                    position.lat,
                    position.lng,
                  ]);
                },
              }}
            />
          )}

          {/* ROUTE */}

          {routeCoordinates.length > 1 && (
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: '#8B72AD',
                weight: 6,
                opacity: 0.9,
              }}
            />
          )}
        </MapContainer>
      </div>

      {/* NAVIGATION INFORMATION */}

      <div style={styles.info}>
        {currentPosition && (
          <div style={styles.accuracy}>
            <span
              style={{
                ...styles.accuracyDot,
                background:
                  locationSource === 'Manual'
                    ? '#D97706'
                    : '#34765B',
              }}
            />

            {locationSourceLabel}
          </div>
        )}

        {!currentPosition && (
          <div style={styles.warning}>
            <strong>Your current location is not available.</strong>

            <div>
              You can select your location manually using
              the Set My Location button on the map.
            </div>
          </div>
        )}

        {gpsError && (
          <div style={styles.error}>
            {gpsError}
          </div>
        )}

        {routeLoading && (
          <div style={styles.status}>
            {navigationActive
              ? 'Updating your route...'
              : 'Calculating driving route...'}
          </div>
        )}

        {routeError && (
          <div style={styles.error}>
            {routeError}
          </div>
        )}

        {routeData && navigationInfo && (
          <>
            {/* NEXT TURN */}

            <div style={styles.nextTurn}>
              <div style={styles.nextLabel}>
                {navigationActive
                  ? 'NEXT DIRECTION'
                  : 'ROUTE PREVIEW'}
              </div>

              <div style={styles.turnRow}>
                <div style={styles.turnIcon}>
                  ↗
                </div>

                <div style={styles.turnContent}>
                  <strong>
                    {navigationInfo.nextAction}
                  </strong>

                  <span>
                    {navigationInfo.nextRoad ||
                      'Follow the highlighted route'}
                  </span>
                </div>

                <strong style={styles.turnDistance}>
                  {formatDistance(
                    navigationInfo.nextDistance
                  )}
                </strong>
              </div>
            </div>

            {/* REMAINING JOURNEY */}

            <div style={styles.routeSummary}>
              <div style={styles.metric}>
                <strong>
                  {formatDistance(
                    navigationInfo.remainingDistance
                  )}
                </strong>

                <span>Remaining distance</span>
              </div>

              <div style={styles.metricDivider} />

              <div style={styles.metric}>
                <strong>
                  {formatDuration(
                    navigationInfo.remainingDuration
                  )}
                </strong>

                <span>Estimated time left</span>
              </div>
            </div>
          </>
        )}

        {/* NAVIGATION STATUS */}

        <div style={styles.navigationStatus}>
          {navigationStatus}
        </div>

        {/* ACTIONS */}

        {!navigationActive ? (
          <button
            type="button"
            style={styles.startButton}
            onClick={startNavigation}
            disabled={
              selectingLocation ||
              (!currentPosition && routeLoading)
            }
          >
            Start Navigation
          </button>
        ) : (
          <button
            type="button"
            style={styles.stopButton}
            onClick={stopNavigation}
          >
            Stop Navigation
          </button>
        )}

        {/* MAP LEGEND */}

        <div style={styles.legend}>
          <span>
            <i
              style={{
                ...styles.patientDot,
                background:
                  locationSource === 'Manual'
                    ? '#D97706'
                    : '#34765B',
              }}
            />

            {locationSource === 'Manual'
              ? 'Manual location'
              : 'Your location'}
          </span>

          <span>
            <i style={styles.doctorDot} />
            Clinic
          </span>
        </div>

        <div style={styles.disclaimer}>
          Driving distance and duration are estimates
          based on the mapped route. This service does not
          provide live traffic-based ETA. Keep the browser
          open during navigation.
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = {
  container: {
    width: '100%',
    marginTop: 12,
    color: '#40364B',
    fontFamily: 'Arial, sans-serif',
  },

  header: {
    padding: '12px 2px',
  },

  doctorName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#40364B',
  },

  address: {
    fontSize: 13,
    color: '#756B7D',
    marginTop: 4,
    lineHeight: 1.5,
  },

  mapWrapper: {
    height: 390,
    width: '100%',
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    border: '1px solid #E5DDED',
  },

  map: {
    height: '100%',
    width: '100%',
  },

  mapInstruction: {
    position: 'absolute',
    zIndex: 1100,
    top: 12,
    left: 12,
    right: 12,
    padding: 11,
    background: '#FFFFFF',
    border: '1px solid #E5DDED',
    borderRadius: 9,
    color: '#514263',
    fontSize: 12,
    lineHeight: 1.5,
    boxShadow: '0 2px 8px #0002',
    pointerEvents: 'none',
  },

  info: {
    marginTop: 12,
    padding: 14,
    background: '#F7F4EE',
    border: '1px solid #E5DDED',
    borderRadius: 13,
  },

  accuracy: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    fontSize: 11,
    color: '#756B7D',
    marginBottom: 10,
  },

  accuracyDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: '#34765B',
  },

  routeSummary: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 8,
    marginTop: 12,
    padding: '15px 8px',
    background: '#FFFFFF',
    border: '1px solid #E5DDED',
    borderRadius: 11,
  },

  metric: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    alignItems: 'center',
    textAlign: 'center',
    minWidth: 0,
  },

  metricDivider: {
    width: 1,
    height: 40,
    background: '#E5DDED',
    flexShrink: 0,
  },

  nextTurn: {
    padding: 13,
    background: '#FFFFFF',
    border: '1px solid #E5DDED',
    borderRadius: 11,
  },

  nextLabel: {
    color: '#8B72AD',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 10,
  },

  turnRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 11,
  },

  turnIcon: {
    width: 43,
    height: 43,
    flexShrink: 0,
    borderRadius: 10,
    background: '#F0EAF6',
    color: '#70558F',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    fontSize: 25,
    fontWeight: 'bold',
  },

  turnContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    minWidth: 0,
    fontSize: 13,
  },

  turnDistance: {
    fontSize: 12,
    whiteSpace: 'nowrap',
  },

  navigationStatus: {
    marginTop: 11,
    fontSize: 12,
    color: '#70558F',
    lineHeight: 1.5,
  },

  startButton: {
    width: '100%',
    marginTop: 12,
    padding: '13px 15px',
    background: '#8B72AD',
    border: 'none',
    borderRadius: 9,
    color: '#FFFFFF',
    fontWeight: '700',
    cursor: 'pointer',
  },

  stopButton: {
    width: '100%',
    marginTop: 12,
    padding: '13px 15px',
    background: '#FFFFFF',
    border: '1px solid #C9B9D8',
    borderRadius: 9,
    color: '#70558F',
    fontWeight: '700',
    cursor: 'pointer',
  },

  legend: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 17,
    marginTop: 13,
    fontSize: 12,
    color: '#756B7D',
  },

  patientDot: {
    display: 'inline-block',
    width: 9,
    height: 9,
    borderRadius: '50%',
    background: '#34765B',
    marginRight: 6,
  },

  doctorDot: {
    display: 'inline-block',
    width: 9,
    height: 9,
    borderRadius: '50%',
    background: '#8B72AD',
    marginRight: 6,
  },

  disclaimer: {
    marginTop: 12,
    fontSize: 11,
    lineHeight: 1.5,
    color: '#756B7D',
  },

  warning: {
    padding: 12,
    background: '#FFF7E8',
    border: '1px solid #F0D9A8',
    borderRadius: 9,
    color: '#815A19',
    fontSize: 12,
    lineHeight: 1.6,
  },

  status: {
    padding: 12,
    fontSize: 13,
    color: '#70558F',
  },

  error: {
    padding: 12,
    marginTop: 8,
    color: '#B42318',
    background: '#FFF1F0',
    borderRadius: 9,
    fontSize: 12,
    lineHeight: 1.5,
  },

  message: {
    padding: 15,
    background: '#F7F4EE',
    border: '1px solid #E5DDED',
    borderRadius: 10,
    color: '#5B4778',
    fontSize: 13,
  },
};
