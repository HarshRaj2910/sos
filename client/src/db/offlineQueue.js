import { openDB } from 'idb';

const DB_NAME = 'lifelink_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_sos';

let dbPromise = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: 'clientEventId',
          });
          store.createIndex('createdAt', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Stores a pending SOS alert in IndexedDB BEFORE sending to the server.
 * Its localStatus is strictly NOT_SENT until the server returns HTTP 200/201.
 */
export async function savePendingSOS(record) {
  const db = await getDB();
  const entry = {
    clientEventId: record.clientEventId,
    lat: record.lat,
    lng: record.lng,
    accuracyMeters: record.accuracyMeters ?? null,
    source: record.source || 'pwa_offline_sync',
    localStatus: 'NOT_SENT',
    attempts: record.attempts ?? 0,
    lastError: record.lastError || '',
    lastAttemptAt: record.lastAttemptAt || null,
    createdAt: record.createdAt || new Date().toISOString(),
  };
  await db.put(STORE_NAME, entry);
  return entry;
}

export async function listPendingSOS() {
  const db = await getDB();
  const all = await db.getAll(STORE_NAME);
  return all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function updatePendingSOSAttempt(clientEventId, errorMessage = '') {
  const db = await getDB();
  const existing = await db.get(STORE_NAME, clientEventId);
  if (!existing) return null;

  existing.attempts = (existing.attempts || 0) + 1;
  existing.lastError = errorMessage;
  existing.lastAttemptAt = new Date().toISOString();
  existing.localStatus = 'NOT_SENT';
  await db.put(STORE_NAME, existing);
  return existing;
}

export async function removePendingSOS(clientEventId) {
  const db = await getDB();
  await db.delete(STORE_NAME, clientEventId);
}
