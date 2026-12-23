import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  listPendingSOS,
  removePendingSOS,
  savePendingSOS,
  updatePendingSOSAttempt,
} from '../db/offlineQueue.js';
import { sosApi } from '../api/sosApi.js';
import { extractErrorMessage } from '../api/client.js';
import { saveGuestAlert } from '../services/guestAlerts.js';

const OfflineContext = createContext(null);

const RETRY_INTERVAL_MS = 15000; // Retry every 15s while online & queue non-empty

export function OfflineProvider({ children }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queue, setQueue] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const flushingRef = useRef(false);

  const refreshQueue = useCallback(async () => {
    try {
      const items = await listPendingSOS();
      setQueue(items);
      return items;
    } catch (err) {
      console.warn('[OFFLINE] Could not read IndexedDB queue:', err.message);
      return [];
    }
  }, []);

  /**
   * Attempts to send one queued SOS record.
   * Only removes from IndexedDB when the server explicitly returns 200/201 with an alert ID.
   */
  const sendSingleRecord = useCallback(async (record) => {
    try {
      const data = await sosApi.createSOS({
        clientEventId: record.clientEventId,
        lat: record.lat,
        lng: record.lng,
        accuracyMeters: record.accuracyMeters,
        source: record.attempts > 0 ? 'pwa_offline_sync' : 'web',
      });

      if (!data?.success || !data?.alert?.id) {
        throw new Error('Server did not return confirmation ID.');
      }

      if (data.guestAccessToken) {
        saveGuestAlert({
          alertId: data.alert.id,
          shortCode: data.alert.shortCode,
          guestToken: data.guestAccessToken,
          clientEventId: record.clientEventId,
          status: data.alert.status,
        });
      }

      await removePendingSOS(record.clientEventId);
      return { ok: true, data };
    } catch (err) {
      const status = err?.response?.status;
      const msg = extractErrorMessage(err, 'No internet or server unreachable.');
      await updatePendingSOSAttempt(record.clientEventId, msg);

      // Don't drop on network/5xx/429 errors — keep safely in IndexedDB as NOT_SENT
      return { ok: false, error: msg, status };
    }
  }, []);

  /**
   * Flushes all queued NOT_SENT alerts sequentially (protected by flushingRef lock).
   */
  const flushQueue = useCallback(async () => {
    if (flushingRef.current) return { synced: [] };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { synced: [] };
    }

    flushingRef.current = true;
    setIsSyncing(true);
    const synced = [];

    try {
      const items = await listPendingSOS();
      for (const item of items) {
        const result = await sendSingleRecord(item);
        if (result.ok) {
          synced.push(result.data.alert);
        }
      }

      await refreshQueue();

      if (synced.length > 0) {
        setSyncNotice(
          `Confirmed by server: ${synced.map((a) => a.shortCode).join(', ')}`
        );
      }
    } finally {
      flushingRef.current = false;
      setIsSyncing(false);
    }

    return { synced };
  }, [refreshQueue, sendSingleRecord]);

  /**
   * Saves a new SOS in IndexedDB as NOT_SENT first, then attempts immediate delivery.
   * Never reports RECEIVED unless the server confirms it.
   */
  const sendOrQueueSOS = useCallback(
    async ({ clientEventId, lat, lng, accuracyMeters = null }) => {
      const record = await savePendingSOS({
        clientEventId,
        lat,
        lng,
        accuracyMeters,
        source: 'web',
      });

      await refreshQueue();

      // If browser reports offline, return honest NOT_SENT right away
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          delivered: false,
          queued: true,
          record,
          error: 'Device is offline. Saved locally and will retry automatically.',
        };
      }

      const result = await sendSingleRecord(record);
      await refreshQueue();

      if (result.ok) {
        return {
          delivered: true,
          queued: false,
          data: result.data,
        };
      }

      return {
        delivered: false,
        queued: true,
        record,
        error: result.error,
      };
    },
    [refreshQueue, sendSingleRecord]
  );

  const removeQueued = useCallback(
    async (clientEventId) => {
      await removePendingSOS(clientEventId);
      await refreshQueue();
    },
    [refreshQueue]
  );

  // Track online/offline transitions and auto-flush on reconnect
  useEffect(() => {
    refreshQueue().then((items) => {
      if (items.length > 0 && navigator.onLine) {
        flushQueue();
      }
    });

    const handleOnline = () => {
      setIsOnline(true);
      flushQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushQueue, refreshQueue]);

  // Periodic retry while online and pending items exist
  useEffect(() => {
    if (!isOnline || queue.length === 0) return undefined;
    const timer = setInterval(() => {
      flushQueue();
    }, RETRY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isOnline, queue.length, flushQueue]);

  return (
    <OfflineContext.Provider
      value={{
        isOnline,
        queue,
        isSyncing,
        syncNotice,
        setSyncNotice,
        sendOrQueueSOS,
        flushQueue,
        removeQueued,
        refreshQueue,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) {
    throw new Error('useOffline must be used inside an OfflineProvider');
  }
  return ctx;
}
