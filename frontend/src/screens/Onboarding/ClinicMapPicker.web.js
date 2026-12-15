import React, { useEffect, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER = [30.3753, 69.3451];

const markerIcon = L.divIcon({
  className: 'clinic-map-marker',
  html: '<div style="width:22px;height:22px;background:#8B72AD;border:3px solid white;border-radius:50%;box-shadow:0 1px 6px #555"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const MapUpdater = ({ value }) => {
  const map = useMap();

  useEffect(() => {
    if (value?.latitude != null && value?.longitude != null) {
      map.setView([value.latitude, value.longitude], 16);
    }
  }, [value?.latitude, value?.longitude, map]);

  return null;
};

const MapClickHandler = ({ onChange }) => {
  useMapEvents({
    click(event) {
      onChange({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });

  return null;
};

const ClinicMapPicker = ({ value, onChange }) => {
  const [searchText, setSearchText] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const selectedPosition =
    value?.latitude != null && value?.longitude != null
      ? [value.latitude, value.longitude]
      : null;

  const searchAddress = async () => {
    const query = searchText.trim();

    if (!query) {
      setError('Please enter a clinic, hospital or building address.');
      return;
    }

    try {
      setSearching(true);
      setError('');
      setResults([]);

      const url =
        'https://nominatim.openstreetmap.org/search?' +
        new URLSearchParams({
          q: query,
          format: 'jsonv2',
          countrycodes: 'pk',
          limit: '5',
          addressdetails: '1',
        }).toString();

      const response = await fetch(url, {
        headers: {
          'Accept-Language': 'en',
        },
      });

      if (!response.ok) {
        throw new Error('Address search service is unavailable.');
      }

      const data = await response.json();

      if (!data.length) {
        setError('No matching address found. Try a different search.');
        return;
      }

      setResults(data);
    } catch (err) {
      console.error('Clinic address search error:', err);
      setError(err.message || 'Unable to search this address.');
    } finally {
      setSearching(false);
    }
  };

  const selectResult = (item) => {
    const latitude = Number(item.lat);
    const longitude = Number(item.lon);

    onChange({ latitude, longitude });
    setSearchText(item.display_name);
    setResults([]);
    setError('');
  };

  const updateMarker = (event) => {
    const position = event.target.getLatLng();

    onChange({
      latitude: position.lat,
      longitude: position.lng,
    });
  };

  return (
    <div style={styles.container}>
      <h3 style={styles.heading}>Select Clinic on Map</h3>

      <p style={styles.description}>
        Search for your clinic or hospital. Select a result, then drag
        the purple marker to the exact clinic building. You can also
        click anywhere on the map to adjust the marker.
      </p>

      <div style={styles.searchRow}>
        <input
          type="text"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') searchAddress();
          }}
          placeholder="Search clinic, hospital or building..."
          style={styles.input}
        />

        <button
          type="button"
          onClick={searchAddress}
          disabled={searching}
          style={styles.searchButton}
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
      </div>

      {error ? (
        <p style={styles.error}>{error}</p>
      ) : null}

      {results.length > 0 && (
        <div style={styles.results}>
          {results.map((item) => (
            <button
              type="button"
              key={item.place_id}
              onClick={() => selectResult(item)}
              style={styles.resultItem}
            >
              {item.display_name}
            </button>
          ))}
        </div>
      )}

      <div style={styles.mapWrapper}>
        <MapContainer
          center={selectedPosition || DEFAULT_CENTER}
          zoom={selectedPosition ? 16 : 5}
          scrollWheelZoom
          style={styles.map}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapUpdater value={value} />
          <MapClickHandler onChange={onChange} />

          {selectedPosition && (
            <Marker
              position={selectedPosition}
              icon={markerIcon}
              draggable
              eventHandlers={{
                dragend: updateMarker,
              }}
            />
          )}
        </MapContainer>
      </div>

      {selectedPosition ? (
        <div style={styles.locationInfo}>
          <strong>Selected clinic coordinates</strong>
          <div>Latitude: {value.latitude.toFixed(6)}</div>
          <div>Longitude: {value.longitude.toFixed(6)}</div>
          <div style={styles.hint}>
            Move the marker if it is not on your actual clinic building.
          </div>
        </div>
      ) : (
        <p style={styles.hint}>
          No clinic location selected yet. Search an address or click
          on the map to place your marker.
        </p>
      )}
    </div>
  );
};

const styles = {
  container: {
    marginTop: 16,
    padding: 14,
    background: '#F7F4EE',
    border: '1px solid #E5DDED',
    borderRadius: 12,
    width: '100%',
    boxSizing: 'border-box',
  },
  heading: {
    color: '#5B4778',
    fontSize: 17,
    margin: '0 0 8px',
  },
  description: {
    color: '#625B68',
    fontSize: 13,
    lineHeight: 1.6,
    margin: '0 0 12px',
  },
  searchRow: {
    display: 'flex',
    gap: 8,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    padding: '11px 12px',
    border: '1px solid #D8CDE5',
    borderRadius: 8,
    fontSize: 14,
    outlineColor: '#8B72AD',
  },
  searchButton: {
    padding: '10px 16px',
    border: 'none',
    borderRadius: 8,
    background: '#8B72AD',
    color: 'white',
    fontWeight: 600,
    cursor: 'pointer',
  },
  results: {
    display: 'flex',
    flexDirection: 'column',
    marginBottom: 10,
    border: '1px solid #E5DDED',
    borderRadius: 8,
    overflow: 'hidden',
    background: 'white',
  },
  resultItem: {
    padding: 11,
    textAlign: 'left',
    border: 'none',
    borderBottom: '1px solid #EEE8F3',
    background: 'white',
    color: '#40364B',
    cursor: 'pointer',
    fontSize: 13,
  },
  error: {
    color: '#DC2626',
    fontSize: 13,
  },
  mapWrapper: {
    height: 350,
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    border: '1px solid #D8CDE5',
  },
  map: {
    height: '100%',
    width: '100%',
  },
  locationInfo: {
    marginTop: 12,
    color: '#40364B',
    fontSize: 13,
    lineHeight: 1.8,
  },
  hint: {
    marginTop: 10,
    color: '#756B7D',
    fontSize: 12,
    lineHeight: 1.5,
  },
};

export default ClinicMapPicker;
