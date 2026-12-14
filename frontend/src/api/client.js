const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const TOKEN_KEY = 'aqua_grid_token';
const USER_KEY = 'aqua_grid_user';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function getAuthHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function registerUser({ full_name, email, phone, password, farm_cluster }) {
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name, email, phone, password, farm_cluster }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `Registration failed (HTTP ${response.status})`);
  }
  setAuthSession(payload.token, payload.user);
  return payload.user;
}

export async function loginUser({ email, password }) {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `Login failed (HTTP ${response.status})`);
  }
  setAuthSession(payload.token, payload.user);
  return payload.user;
}

export async function fetchDevices() {
  const response = await fetch(`${API_BASE_URL}/api/devices`, {
    headers: getAuthHeaders(),
  });
  if (response.status === 401) {
    const err = new Error('Session expired. Please log in again.');
    err.status = 401;
    throw err;
  }
  if (!response.ok) {
    throw new Error(`Backend responded with HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.devices)) return payload.devices;
  return [];
}

export async function createDevice({ device_uid, name, location, min_flow_lpm, max_flow_lpm }) {
  const response = await fetch(`${API_BASE_URL}/api/devices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ device_uid, name, location, min_flow_lpm, max_flow_lpm }),
  });
  if (response.status === 401) {
    const err = new Error('Session expired. Please log in again.');
    err.status = 401;
    throw err;
  }
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `Failed to register node (HTTP ${response.status})`);
  }
  return payload.device;
}

export async function fetchDeviceReadings(uid, limit = 20) {
  const response = await fetch(
    `${API_BASE_URL}/api/devices/${encodeURIComponent(uid)}/readings?limit=${limit}`,
    { headers: getAuthHeaders() }
  );
  if (response.status === 401) {
    const err = new Error('Session expired. Please log in again.');
    err.status = 401;
    throw err;
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch readings (HTTP ${response.status})`);
  }
  const payload = await response.json();
  return Array.isArray(payload.readings) ? payload.readings : [];
}

export async function postDeviceReading(uid, reading) {
  const response = await fetch(
    `${API_BASE_URL}/api/devices/${encodeURIComponent(uid)}/readings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify(reading),
    }
  );
  if (!response.ok) {
    throw new Error(`Failed to record reading (HTTP ${response.status})`);
  }
  return response.json();
}

export async function fetchAlerts(deviceUid = '') {
  const query = deviceUid ? `?device_uid=${encodeURIComponent(deviceUid)}` : '';
  const response = await fetch(`${API_BASE_URL}/api/alerts${query}`, {
    headers: getAuthHeaders(),
  });
  if (response.status === 401) {
    const err = new Error('Session expired. Please log in again.');
    err.status = 401;
    throw err;
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch alerts (HTTP ${response.status})`);
  }
  const payload = await response.json();
  return Array.isArray(payload.alerts) ? payload.alerts : [];
}

export async function resolveAlert(alertId) {
  const response = await fetch(`${API_BASE_URL}/api/alerts/${alertId}/resolve`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  if (response.status === 401) {
    const err = new Error('Session expired. Please log in again.');
    err.status = 401;
    throw err;
  }
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `Failed to resolve alert (HTTP ${response.status})`);
  }
  return payload.alert;
}