import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  BellRing,
  Power,
  MapPin,
  RefreshCw,
  Wifi,
  WifiOff,
  Check,
  X,
  Navigation,
  Flag,
  Clock,
  User,
  Mail,
  Phone,
  Flame,
  HeartPulse,
  Car,
  CloudRain,
  Droplets,
  Building2,
  AlertCircle,
  List,
  Map as MapIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { sosApi } from '../api/sosApi.js';
import { authApi } from '../api/authApi.js';
import { extractErrorMessage } from '../api/client.js';
import { playSiren, stopSiren, unlockSirenAudio } from '../services/siren.js';
import { MapView } from '../components/MapView.jsx';
import { VoiceNotePlayer } from '../components/VoiceNotePlayer.jsx';
import { BloodStockCard } from '../components/BloodStockCard.jsx';
import { EMERGENCY_LABEL_MAP } from '../constants/emergencies.js';
import { ROLE_LABELS } from '../constants/roles.js';
import { formatDistance } from '../utils/distance.js';

function secondsRemaining(isoDate, nowMs) {
  if (!isoDate) return null;
  const diff = Math.ceil((new Date(isoDate).getTime() - nowMs) / 1000);
  return Math.max(0, diff);
}

function formatTimeSince(isoDate, nowMs) {
  if (!isoDate) return '';
  const secs = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function isToday(isoDate) {
  if (!isoDate) return false;
  const d = new Date(isoDate);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function EmergencyIcon({ type }) {
  switch (type) {
    case 'fire':
      return <Flame className="w-5 h-5 text-emergency" aria-hidden="true" />;
    case 'medical':
      return <HeartPulse className="w-5 h-5 text-teal" aria-hidden="true" />;
    case 'accident':
      return <Car className="w-5 h-5 text-amber" aria-hidden="true" />;
    case 'flood':
    case 'cyclone':
      return <CloudRain className="w-5 h-5 text-teal" aria-hidden="true" />;
    case 'blood_request':
      return <Droplets className="w-5 h-5 text-emergency" aria-hidden="true" />;
    case 'building_collapse':
      return <Building2 className="w-5 h-5 text-amber" aria-hidden="true" />;
    default:
      return <AlertCircle className="w-5 h-5 text-amber" aria-hidden="true" />;
  }
}

function SeverityBadge({ severity }) {
  if (severity === 'critical') {
    return (
      <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-emergency text-white">
        Critical
      </span>
    );
  }
  if (severity === 'high') {
    return (
      <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber text-navy">
        High
      </span>
    );
  }
  return (
    <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-teal text-white">
      Normal
    </span>
  );
}

export function ResponderDashboard() {
  const { user, setUser } = useAuth();
  const { socket, connected } = useSocket();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [selectedAlertId, setSelectedAlertId] = useState(null);
  const [flashIds, setFlashIds] = useState({});
  const [mobileTab, setMobileTab] = useState('list'); // 'list' | 'map'
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const [trackingDispatchId, setTrackingDispatchId] = useState(null);
  const watchIdRef = useRef(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState('');
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(tick);
      stopSiren();
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await sosApi.getMyDispatchQueue();
      setItems(data.items || []);
      if (data.items?.length) {
        setSelectedAlertId((prev) => prev || data.items[0].alert.id);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load alert queue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewDispatch = (payload) => {
      if (!payload?.alert || !payload?.dispatch) return;
      const newId = payload.dispatch.id;

      setItems((prev) => {
        const exists = prev.some((i) => i.dispatch.id === newId);
        if (exists) {
          return prev.map((i) =>
            i.dispatch.id === newId
              ? {
                  dispatch: { ...payload.dispatch, isCurrentCandidate: true },
                  alert: payload.alert,
                }
              : i
          );
        }
        return [
          {
            dispatch: { ...payload.dispatch, isCurrentCandidate: true },
            alert: payload.alert,
          },
          ...prev,
        ];
      });

      // Flash red for 5 seconds on new incoming alert
      setFlashIds((prev) => ({ ...prev, [newId]: true }));
      setTimeout(() => {
        setFlashIds((prev) => {
          const copy = { ...prev };
          delete copy[newId];
          return copy;
        });
      }, 5000);

      setSelectedAlertId(payload.alert.id);
      setBanner(`NEW SOS: ${payload.alert.shortCode}`);
      showToast(`New SOS received: ${payload.alert.shortCode}`, 'error', 5000);

      if (soundEnabledRef.current) {
        playSiren({ durationMs: 5000 });
      }
    };

    const handleDetailsUpdated = ({ alert: updatedAlert }) => {
      if (!updatedAlert) return;
      setItems((prev) =>
        prev.map((item) =>
          item.alert.id === updatedAlert.id ? { ...item, alert: updatedAlert } : item
        )
      );
    };

    const handleEscalated = ({ dispatchId }) => {
      stopSiren();
      setItems((prev) =>
        prev.map((i) =>
          i.dispatch.id === dispatchId
            ? {
                ...i,
                dispatch: { ...i.dispatch, isCurrentCandidate: false, escalateAt: null },
              }
            : i
        )
      );
      setBanner('Alert escalated to next nearest unit.');
    };

    const handleCancelled = ({ dispatchId }) => {
      stopSiren();
      setItems((prev) =>
        prev.map((i) =>
          i.dispatch.id === dispatchId
            ? {
                ...i,
                dispatch: {
                  ...i.dispatch,
                  status: 'ACCEPTED',
                  isCurrentCandidate: false,
                  isAcceptedByMe: false,
                  escalateAt: null,
                },
              }
            : i
        )
      );
      setBanner('Alert accepted by another unit.');
    };

    socket.on('dispatch:new', handleNewDispatch);
    socket.on('sos:details_updated', handleDetailsUpdated);
    socket.on('sos:triage_updated', handleDetailsUpdated);
    socket.on('dispatch:escalated', handleEscalated);
    socket.on('dispatch:cancelled', handleCancelled);

    return () => {
      socket.off('dispatch:new', handleNewDispatch);
      socket.off('sos:details_updated', handleDetailsUpdated);
      socket.off('sos:triage_updated', handleDetailsUpdated);
      socket.off('dispatch:escalated', handleEscalated);
      socket.off('dispatch:cancelled', handleCancelled);
    };
  }, [socket, showToast]);

  function handleToggleSound() {
    if (!soundEnabled) {
      unlockSirenAudio();
      setSoundEnabled(true);
      showToast('Sound alerts enabled.', 'success');
    } else {
      stopSiren();
      setSoundEnabled(false);
    }
  }

  async function handleAccept(dispatchId) {
    setActionBusyId(dispatchId);
    setError('');
    stopSiren();
    try {
      const data = await sosApi.acceptDispatch(dispatchId);
      setItems((prev) =>
        prev.map((i) =>
          i.dispatch.id === dispatchId
            ? { dispatch: data.dispatch, alert: data.alert || i.alert }
            : i
        )
      );
      setBanner(data.message);
      showToast('Dispatch accepted.', 'success');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not accept alert.'));
      loadQueue();
    } finally {
      setActionBusyId('');
    }
  }

  async function handleDecline(dispatchId) {
    setActionBusyId(dispatchId);
    setError('');
    stopSiren();
    try {
      const data = await sosApi.declineDispatch(dispatchId);
      setBanner(data.message);
      await loadQueue();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not decline alert.'));
    } finally {
      setActionBusyId('');
    }
  }

  async function handleStatusChange(dispatchId, status) {
    setActionBusyId(dispatchId);
    setError('');
    try {
      const data = await sosApi.updateDispatchStatus(dispatchId, status);
      setItems((prev) =>
        prev.map((i) =>
          i.dispatch.id === dispatchId
            ? { dispatch: data.dispatch, alert: data.alert || i.alert }
            : i
        )
      );
      setBanner(data.message);
      showToast(`Marked ${status}.`, 'success');
      if (status === 'COMPLETED' && trackingDispatchId === dispatchId) {
        stopLiveTracking();
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update status.'));
    } finally {
      setActionBusyId('');
    }
  }

  function stopLiveTracking() {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTrackingDispatchId(null);
  }

  function toggleLiveTracking(dispatchId) {
    if (trackingDispatchId === dispatchId) {
      stopLiveTracking();
      setBanner('Stopped live GPS sharing.');
      return;
    }

    if (!navigator.geolocation || !socket) {
      setError('Live GPS requires geolocation and an active connection.');
      return;
    }

    stopLiveTracking();
    setTrackingDispatchId(dispatchId);
    setBanner('Sharing live GPS position with citizen.');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        socket.emit('responder:location_update', { dispatchId, lat, lng });
        setUser((prev) => (prev ? { ...prev, location: { lat, lng } } : prev));
      },
      (err) => {
        setError(`Live GPS error: ${err.message}`);
        stopLiveTracking();
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  }

  function handleSimulateMoveCloser(item) {
    if (!socket || !item?.alert?.location) return;
    const current = user.location || {
      lat: item.alert.location.lat - 0.015,
      lng: item.alert.location.lng - 0.015,
    };
    const nextLat = current.lat + (item.alert.location.lat - current.lat) * 0.25;
    const nextLng = current.lng + (item.alert.location.lng - current.lng) * 0.25;

    socket.emit('responder:location_update', {
      dispatchId: item.dispatch.id,
      lat: nextLat,
      lng: nextLng,
    });
    setUser((prev) => (prev ? { ...prev, location: { lat: nextLat, lng: nextLng } } : prev));
    showToast('Moved closer on citizen map.');
  }

  async function handleToggleAvailability() {
    setBusy(true);
    setError('');
    try {
      const data = await authApi.updateAvailability(!user.isAvailable);
      setUser(data.user);
      showToast(data.message, 'success');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function handleUpdateLocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const data = await authApi.updateLocation(
            pos.coords.latitude,
            pos.coords.longitude
          );
          setUser(data.user);
          showToast('GPS location updated.', 'success');
        } catch (err) {
          setError(extractErrorMessage(err));
        } finally {
          setBusy(false);
        }
      },
      (err) => {
        setBusy(false);
        setError(`GPS error: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  // Top Control-Room Stats
  const activeCount = items.filter((i) =>
    ['PENDING', 'ACCEPTED', 'EN_ROUTE'].includes(i.dispatch.status)
  ).length;
  const waitingCount = items.filter((i) => i.dispatch.status === 'PENDING').length;
  const acceptedCount = items.filter((i) =>
    ['ACCEPTED', 'EN_ROUTE'].includes(i.dispatch.status)
  ).length;
  const completedTodayCount = items.filter(
    (i) => i.dispatch.status === 'COMPLETED' && isToday(i.dispatch.completedAt)
  ).length;

  const alertsForMap = items.map((i) => i.alert);
  const selectedItem = items.find((i) => i.alert.id === selectedAlertId) || items[0] || null;
  const citizenPhone =
    selectedItem?.alert.reporter?.phone || selectedItem?.alert.guestContact?.phone || '';
  const citizenEmail =
    selectedItem?.alert.reporter?.email || selectedItem?.alert.guestContact?.email || '';
  const citizenName =
    selectedItem?.alert.reporter?.name ||
    selectedItem?.alert.guestContact?.name ||
    'Guest Citizen';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-navy text-white">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 py-5 space-y-5">
        {/* Control Room Header */}
        <div className="bg-white/5 border border-white/10 rounded-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-teal/20 text-white border border-teal/50">
                {ROLE_LABELS[user.role] || user.role}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${
                  connected
                    ? 'bg-safe/20 text-safe border-safe/50'
                    : 'bg-amber/20 text-amber border-amber/50'
                }`}
              >
                {connected ? (
                  <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {connected ? 'Live feed' : 'Reconnecting'}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-white">
              {user.organizationName || user.name}
            </h1>
            {user.role === 'donor' && (
              <p className="text-sm text-amber font-medium">
                Blood Group: {user.donorDetails?.bloodGroup || '—'} • Your contact stays
                hidden until you accept.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              className={`min-h-[48px] inline-flex items-center gap-2 text-sm font-bold px-4 rounded-xl border transition ${
                soundEnabled
                  ? 'bg-safe text-white border-safe'
                  : 'bg-amber text-navy border-amber hover:bg-amber/90'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
              {soundEnabled ? 'Sound ON' : 'Click to enable sound'}
            </button>

            <button
              type="button"
              onClick={() => {
                unlockSirenAudio();
                playSiren({ durationMs: 1800 });
              }}
              aria-label="Test siren sound"
              className="min-h-[48px] inline-flex items-center gap-1.5 text-sm font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/15 px-3.5 rounded-xl"
            >
              <BellRing className="w-4 h-4 text-amber" aria-hidden="true" />
              <span className="hidden sm:inline">Test</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleToggleAvailability}
              className={`min-h-[48px] inline-flex items-center gap-1.5 text-sm font-bold px-4 rounded-xl border ${
                user.isAvailable
                  ? 'bg-safe/20 text-safe border-safe/50'
                  : 'bg-white/10 text-white/70 border-white/20'
              }`}
            >
              <Power className="w-4 h-4" aria-hidden="true" />
              {user.isAvailable ? 'ON DUTY' : 'OFF DUTY'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleUpdateLocation}
              aria-label="Update station GPS location"
              className="min-h-[48px] inline-flex items-center gap-1.5 text-sm font-semibold bg-teal hover:bg-teal/90 text-white px-4 rounded-xl"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Set GPS</span>
            </button>

            <button
              type="button"
              onClick={loadQueue}
              aria-label="Refresh alert queue"
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Top 4 Stats: Active, Waiting, Accepted, Completed today */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white/5 border border-white/10 rounded-card p-4">
            <span className="text-sm text-white/70">Active</span>
            <p className="text-3xl font-extrabold text-white mt-0.5">{activeCount}</p>
          </div>
          <div className="bg-amber/10 border border-amber/40 rounded-card p-4">
            <span className="text-sm text-amber font-medium">Waiting</span>
            <p className="text-3xl font-extrabold text-amber mt-0.5">{waitingCount}</p>
          </div>
          <div className="bg-teal/15 border border-teal/50 rounded-card p-4">
            <span className="text-sm text-white/85 font-medium">Accepted</span>
            <p className="text-3xl font-extrabold text-teal mt-0.5">{acceptedCount}</p>
          </div>
          <div className="bg-safe/15 border border-safe/50 rounded-card p-4">
            <span className="text-sm text-safe font-medium">Completed today</span>
            <p className="text-3xl font-extrabold text-safe mt-0.5">
              {completedTodayCount}
            </p>
          </div>
        </div>

        {/* Blood Bank Stock Card (preserved in clean container) */}
        {user.role === 'blood_bank' && (
          <div className="text-navy">
            <BloodStockCard initialStock={user.bloodStock} onUpdated={setUser} />
          </div>
        )}

        {banner && (
          <div
            role="status"
            className="bg-amber/20 border border-amber text-white text-sm font-semibold rounded-card px-4 py-3 flex items-center justify-between gap-2"
          >
            <span>{banner}</span>
            <button
              type="button"
              onClick={() => {
                stopSiren();
                setBanner('');
              }}
              className="min-h-[36px] px-3 rounded-lg bg-amber text-navy text-xs font-bold"
            >
              Dismiss / Stop Siren
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="bg-emergency/20 border border-emergency text-white text-sm rounded-card p-3.5"
          >
            {error}
          </div>
        )}

        {/* Mobile View Tabs (List / Live Map) */}
        <div className="grid grid-cols-2 gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('list')}
            className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl text-base font-bold border ${
              mobileTab === 'list'
                ? 'bg-teal text-white border-teal'
                : 'bg-white/5 text-white/80 border-white/15'
            }`}
          >
            <List className="w-5 h-5" aria-hidden="true" />
            Alerts ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl text-base font-bold border ${
              mobileTab === 'map'
                ? 'bg-teal text-white border-teal'
                : 'bg-white/5 text-white/80 border-white/15'
            }`}
          >
            <MapIcon className="w-5 h-5" aria-hidden="true" />
            Live Map
          </button>
        </div>

        {/* Main Split Layout */}
        <div className="grid lg:grid-cols-12 gap-5">
          {/* LEFT: Alert List (Newest First) */}
          <div
            className={`lg:col-span-5 space-y-3 ${
              mobileTab === 'map' ? 'hidden lg:block' : 'block'
            }`}
          >
            <h2 className="text-lg font-bold text-white">
              Alerts ({items.length})
            </h2>

            {loading ? (
              <div className="space-y-3">
                <div className="h-32 rounded-card bg-white/10 skeleton-box" />
                <div className="h-32 rounded-card bg-white/10 skeleton-box" />
              </div>
            ) : items.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-card p-8 text-center space-y-2">
                <AlertCircle className="w-10 h-10 text-teal mx-auto" aria-hidden="true" />
                <p className="text-base font-bold text-white">No incoming alerts</p>
                <p className="text-sm text-white/70">
                  Enable sound above. New SOS dispatches will appear and flash here.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                {items.map((item) => {
                  const { dispatch, alert } = item;
                  const isSelected = selectedItem?.alert.id === alert.id;
                  const isFlashing = Boolean(flashIds[dispatch.id]);
                  const secs =
                    dispatch.status === 'PENDING' && dispatch.isCurrentCandidate
                      ? secondsRemaining(dispatch.escalateAt, nowMs)
                      : null;

                  return (
                    <div
                      key={dispatch.id}
                      onClick={() => {
                        setSelectedAlertId(alert.id);
                      }}
                      className={`cursor-pointer rounded-card p-4 border-2 transition space-y-2.5 ${
                        isFlashing
                          ? 'alert-flash-new'
                          : isSelected
                            ? 'bg-white/10 border-teal'
                            : 'bg-white/5 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <EmergencyIcon type={alert.emergencyType} />
                          <span className="text-lg font-extrabold text-white">
                            {alert.shortCode}
                          </span>
                        </div>
                        <SeverityBadge severity={alert.severity} />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-sm text-white/85">
                        <span className="font-semibold truncate">
                          {EMERGENCY_LABEL_MAP[alert.emergencyType] || alert.emergencyType}
                        </span>
                        <span className="shrink-0 text-white/70">
                          {formatTimeSince(alert.createdAt, nowMs)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-sm text-white/75">
                        <span className="truncate">
                          {alert.reporter?.name || alert.guestContact?.name || 'Guest'}
                          {alert.reporter?.phone ? ` • ${alert.reporter.phone}` : ''}
                        </span>
                        <span className="shrink-0 font-semibold text-white">
                          {formatDistance(user.location, alert.location)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                            dispatch.status === 'PENDING'
                              ? 'bg-amber/20 text-amber border-amber/60'
                              : dispatch.status === 'EXHAUSTED'
                                ? 'bg-emergency/20 text-white border-emergency'
                                : 'bg-safe/20 text-safe border-safe/60'
                          }`}
                        >
                          {dispatch.status}
                          {dispatch.escalationLevel > 0
                            ? ` • Esc #${dispatch.escalationLevel}`
                            : ''}
                        </span>

                        {secs !== null && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            {secs}s left
                          </span>
                        )}
                      </div>

                      {dispatch.status === 'PENDING' && dispatch.isCurrentCandidate && (
                        <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={actionBusyId === dispatch.id}
                            onClick={() => handleAccept(dispatch.id)}
                            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-1.5 text-base font-bold bg-safe hover:bg-safe/90 text-white rounded-xl disabled:opacity-60"
                          >
                            <Check className="w-5 h-5" aria-hidden="true" />
                            Accept Dispatch
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === dispatch.id}
                            onClick={() => handleDecline(dispatch.id)}
                            aria-label="Decline dispatch"
                            className="min-h-[48px] px-4 inline-flex items-center justify-center gap-1 text-sm font-semibold bg-white/10 hover:bg-white/20 text-white rounded-xl disabled:opacity-60"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Live Map + Selected Dispatch Action Panel */}
          <div
            className={`lg:col-span-7 space-y-4 ${
              mobileTab === 'list' ? 'hidden lg:block' : 'block'
            }`}
          >
            <MapView
              alerts={alertsForMap}
              unitLocation={user.location}
              unitLabel={user.organizationName || user.name}
              unitServiceType={user.role}
              selectedAlertId={selectedItem?.alert.id || null}
              onSelectAlert={setSelectedAlertId}
              heightClass="h-[400px]"
              zoom={13}
              darkMode
            />

            {selectedItem && (
              <div className="bg-white/5 border border-white/10 rounded-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <EmergencyIcon type={selectedItem.alert.emergencyType} />
                    <h3 className="text-xl font-extrabold text-white">
                      {selectedItem.alert.shortCode}
                    </h3>
                    <SeverityBadge severity={selectedItem.alert.severity} />
                  </div>
                  <span className="text-sm text-white/65">
                    {formatTimeSince(selectedItem.alert.createdAt, nowMs)}
                  </span>
                </div>

                {/* Citizen / Sender Details */}
                <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-teal">
                      Citizen Details
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/10 text-white/85">
                      {selectedItem.alert.reporter?.isGuest ? 'Guest SOS' : 'Registered'}
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2 text-sm">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <User className="w-4 h-4 text-teal shrink-0" aria-hidden="true" />
                      <span className="font-semibold truncate">{citizenName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Mail className="w-4 h-4 text-teal shrink-0" aria-hidden="true" />
                      {citizenEmail ? (
                        <a
                          href={`mailto:${citizenEmail}`}
                          className="text-white hover:text-teal underline truncate"
                        >
                          {citizenEmail}
                        </a>
                      ) : (
                        <span className="text-white/50">No email</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Phone className="w-4 h-4 text-amber shrink-0" aria-hidden="true" />
                      {citizenPhone ? (
                        <a
                          href={`tel:${citizenPhone}`}
                          className="font-bold text-amber hover:underline truncate"
                        >
                          {citizenPhone}
                        </a>
                      ) : (
                        <span className="text-white/50">No phone</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Big Control-Room Action Buttons */}
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {selectedItem.dispatch.status === 'PENDING' &&
                    selectedItem.dispatch.isCurrentCandidate && (
                      <button
                        type="button"
                        disabled={actionBusyId === selectedItem.dispatch.id}
                        onClick={() => handleAccept(selectedItem.dispatch.id)}
                        className="min-h-[52px] inline-flex items-center justify-center gap-2 text-base font-bold bg-safe hover:bg-safe/90 text-white rounded-xl disabled:opacity-60"
                      >
                        <Check className="w-5 h-5" aria-hidden="true" />
                        Accept Dispatch
                      </button>
                    )}

                  {citizenPhone ? (
                    <a
                      href={`tel:${citizenPhone}`}
                      className="min-h-[52px] inline-flex items-center justify-center gap-2 text-base font-bold bg-teal hover:bg-teal/90 text-white rounded-xl"
                    >
                      <Phone className="w-5 h-5" aria-hidden="true" />
                      Call Citizen
                    </a>
                  ) : (
                    <div className="min-h-[52px] inline-flex items-center justify-center gap-2 text-sm font-semibold bg-white/5 text-white/45 border border-white/10 rounded-xl">
                      <Phone className="w-4 h-4" aria-hidden="true" />
                      No phone number
                    </div>
                  )}

                  {selectedItem.dispatch.isAcceptedByMe &&
                    ['ACCEPTED', 'EN_ROUTE'].includes(selectedItem.dispatch.status) && (
                      <button
                        type="button"
                        disabled={actionBusyId === selectedItem.dispatch.id}
                        onClick={() =>
                          handleStatusChange(selectedItem.dispatch.id, 'COMPLETED')
                        }
                        className="min-h-[52px] inline-flex items-center justify-center gap-2 text-base font-bold bg-safe hover:bg-safe/90 text-white rounded-xl disabled:opacity-60"
                      >
                        <Flag className="w-5 h-5" aria-hidden="true" />
                        Mark Completed
                      </button>
                    )}
                </div>

                {/* Secondary Tracking Controls for Accepted Dispatch */}
                {selectedItem.dispatch.isAcceptedByMe &&
                  ['ACCEPTED', 'EN_ROUTE'].includes(selectedItem.dispatch.status) && (
                    <div className="flex flex-wrap gap-2">
                      {selectedItem.dispatch.status === 'ACCEPTED' && (
                        <button
                          type="button"
                          disabled={actionBusyId === selectedItem.dispatch.id}
                          onClick={() =>
                            handleStatusChange(selectedItem.dispatch.id, 'EN_ROUTE')
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold bg-white/10 hover:bg-white/20 text-white px-4 rounded-xl"
                        >
                          <Navigation className="w-4 h-4" aria-hidden="true" />
                          Mark En Route
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleLiveTracking(selectedItem.dispatch.id)}
                        className={`min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold px-4 rounded-xl border ${
                          trackingDispatchId === selectedItem.dispatch.id
                            ? 'bg-teal text-white border-teal'
                            : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                        }`}
                      >
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                        {trackingDispatchId === selectedItem.dispatch.id
                          ? 'Live GPS ON'
                          : 'Share Live GPS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulateMoveCloser(selectedItem)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold bg-amber/20 hover:bg-amber/30 text-amber border border-amber/50 px-4 rounded-xl"
                      >
                        Demo: Move Closer
                      </button>
                    </div>
                  )}

                {/* Alert Details */}
                <div className="grid sm:grid-cols-2 gap-2 text-sm text-white/80">
                  <div>
                    People: <strong className="text-white">{selectedItem.alert.peopleCount}</strong>
                  </div>
                  <div>
                    Injuries:{' '}
                    <strong className="text-white">
                      {selectedItem.alert.hasInjuries ? 'Yes' : 'No'}
                    </strong>
                  </div>
                  {selectedItem.alert.bloodGroupNeeded && (
                    <div className="text-amber font-bold">
                      Blood Needed: {selectedItem.alert.bloodGroupNeeded}
                    </div>
                  )}
                  <div>
                    GPS:{' '}
                    <strong className="text-white">
                      {selectedItem.alert.location?.lat.toFixed(5)},{' '}
                      {selectedItem.alert.location?.lng.toFixed(5)}
                    </strong>
                  </div>
                </div>

                {selectedItem.alert.descriptionText && (
                  <p className="text-sm bg-white/10 border border-white/15 rounded-xl p-3 text-white">
                    {selectedItem.alert.descriptionText}
                  </p>
                )}

                {selectedItem.alert.aiTriage?.status === 'done' && (
                  <div className="bg-teal/15 border border-teal/50 rounded-xl p-3 text-sm text-white space-y-0.5">
                    <div className="text-xs font-bold uppercase text-teal">
                      AI Triage ({selectedItem.alert.aiTriage.language?.toUpperCase() || 'EN'}) •{' '}
                      {selectedItem.alert.aiTriage.suggestedType} (
                      {selectedItem.alert.aiTriage.suggestedSeverity})
                    </div>
                    <p>{selectedItem.alert.aiTriage.summary}</p>
                  </div>
                )}

                {selectedItem.alert.hasVoiceNote && (
                  <div className="text-navy">
                    <VoiceNotePlayer alertId={selectedItem.alert.id} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
