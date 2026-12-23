import { EMERGENCY_TYPES } from '../models/SOSAlert.js';
import { isValidLatLng } from '../utils/geo.js';

/**
 * Parses a compact Android SMS fallback payload into structured SOS fields.
 * Expected format (under 160 chars):
 *   SOS|id=<clientEventId>|lat=22.57260|lng=88.36390|t=accident|ts=1734789000
 */
export function parseCompactSms(rawBody) {
  if (typeof rawBody !== 'string') {
    return { ok: false, error: 'SMS body must be text.' };
  }

  const trimmed = rawBody.trim();
  if (!trimmed.startsWith('SOS|')) {
    return { ok: false, error: 'SMS must start with "SOS|".' };
  }

  const parts = trimmed.split('|').slice(1);
  const fields = {};

  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim().toLowerCase();
    const val = part.slice(eqIdx + 1).trim();
    fields[key] = val;
  }

  const clientEventId = fields.id || '';
  const lat = Number(fields.lat);
  const lng = Number(fields.lng);
  const emergencyType =
    fields.t && EMERGENCY_TYPES.includes(fields.t) ? fields.t : 'unknown';

  if (clientEventId.length < 6 || clientEventId.length > 100) {
    return { ok: false, error: 'Missing or invalid SOS id field.' };
  }

  if (!isValidLatLng(lat, lng)) {
    return { ok: false, error: 'Missing or invalid lat/lng coordinates.' };
  }

  return {
    ok: true,
    data: {
      clientEventId,
      lat,
      lng,
      emergencyType,
    },
  };
}
