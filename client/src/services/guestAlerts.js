const STORAGE_KEY = 'lifelink_guest_alerts';

/**
 * Keeps track of guest SOS alerts and their private guestAccessToken on this device.
 * In Phase 4, offline pending alerts move into IndexedDB for resilient retry.
 */
export function getSavedGuestAlerts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestAlert({ alertId, shortCode, guestToken, clientEventId, status }) {
  const list = getSavedGuestAlerts().filter((item) => item.alertId !== alertId);
  list.unshift({
    alertId,
    shortCode,
    guestToken: guestToken || null,
    clientEventId,
    status: status || 'RECEIVED',
    savedAt: new Date().toISOString(),
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
}

export function getGuestTokenForAlert(alertId) {
  const found = getSavedGuestAlerts().find((item) => item.alertId === alertId);
  return found?.guestToken || null;
}

export function updateSavedGuestAlertStatus(alertId, status) {
  const list = getSavedGuestAlerts().map((item) =>
    item.alertId === alertId ? { ...item, status } : item
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}
