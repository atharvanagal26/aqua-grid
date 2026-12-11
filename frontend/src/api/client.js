const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export async function fetchDevices() {
  const response = await fetch(`${API_BASE_URL}/api/devices`);
  if (!response.ok) {
    throw new Error(`Backend responded with HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.devices)) return payload.devices;
  return [];
}

export async function fetchDeviceReadings(uid, limit = 10) {
  const response = await fetch(
    `${API_BASE_URL}/api/devices/${encodeURIComponent(uid)}/readings?limit=${limit}`
  );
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reading),
    }
  );
  if (!response.ok) {
    throw new Error(`Failed to record reading (HTTP ${response.status})`);
  }
  return response.json();
}