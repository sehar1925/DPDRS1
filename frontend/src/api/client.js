
import { Platform } from 'react-native';

// -----------------------------------------
// BACKEND BASE URL
// -----------------------------------------

const getApiBaseUrl = () => {
  if (Platform.OS === 'web') {
    return 'http://localhost:5000';
  }

  if (Platform.OS === 'android') {
    return 'http://192.168.100.47:5000';
  }

  return 'http://localhost:5000';
};

export const API_BASE_URL = getApiBaseUrl();

// -----------------------------------------
// API REQUEST FUNCTION
// Supports JSON and FormData file uploads
// -----------------------------------------

export const apiRequest = async (
  path,
  method = 'GET',
  body = undefined,
  token = undefined
) => {
  const headers = {};

  // Check whether the request body contains FormData
  const isFormData =
    typeof FormData !== 'undefined' &&
    body instanceof FormData;

  // JSON requests need Content-Type.
  // FormData requests must NOT set Content-Type manually.
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  // Add JWT for protected routes
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Ensure path starts with /
  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  const url = `${API_BASE_URL}${cleanPath}`;

  try {
    const response = await fetch(url, {
      method,
      headers,
      ...(body !== undefined
        ? {
            body: isFormData ? body : JSON.stringify(body),
          }
        : {}),
    });

    // Safely parse server response
    const responseText = await response.text();

    let data = {};

    if (responseText) {
      try {
        data = JSON.parse(responseText);
      } catch {
        data = {
          message: 'Server returned an invalid response',
        };
      }
    }
    return {
      ok: response.ok,
      status: response.status,
      data,
    };
  } catch (error) {
    console.error('API Network Error:', error.message);
    throw error;
  }
};
