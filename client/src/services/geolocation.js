/**
 * Generates a unique clientEventId so retries/double-taps never create duplicate SOS alerts.
 */
export function createClientEventId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ll-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Promise wrapper around the browser Geolocation API.
 */
export function getCurrentPosition({ timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported on this device.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        const reasons = {
          1: 'Location permission denied. Please enable GPS or enter coordinates manually.',
          2: 'GPS position unavailable right now.',
          3: 'GPS lookup timed out.',
        };
        reject(new Error(reasons[err.code] || err.message || 'Could not get GPS location.'));
      },
      {
        enableHighAccuracy: true,
        timeout,
        maximumAge: 10000,
      }
    );
  });
}
