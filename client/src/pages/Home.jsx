import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PhoneCall,
  MapPin,
  AlertTriangle,
  Clock,
  RefreshCw,
  Trash2,
  WifiOff,
  CheckCircle2,
  HeartPulse,
  Car,
  CloudRain,
  Droplets,
  HeartHandshake,
  Building2,
  Compass,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useOffline } from '../context/OfflineContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { sosApi } from '../api/sosApi.js';
import { createClientEventId, getCurrentPosition } from '../services/geolocation.js';
import { getSavedGuestAlerts } from '../services/guestAlerts.js';
import { ServiceFlowBackground } from '../components/ServiceFlowBackground.jsx';

export function Home() {
  const { isAuthenticated, user } = useAuth();
  const {
    isOnline,
    queue,
    isSyncing,
    syncNotice,
    setSyncNotice,
    sendOrQueueSOS,
    flushQueue,
    removeQueued,
  } = useOffline();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [sending, setSending] = useState(false);
  const [stageText, setStageText] = useState('');
  const [error, setError] = useState('');
  const [showManualGps, setShowManualGps] = useState(false);
  const [manualLat, setManualLat] = useState('22.5726');
  const [manualLng, setManualLng] = useState('88.3639');
  const [recentAlerts, setRecentAlerts] = useState([]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'citizen' && isOnline) {
      sosApi
        .getMyAlerts()
        .then((data) => setRecentAlerts(data.alerts.slice(0, 4)))
        .catch(() => setRecentAlerts(getSavedGuestAlerts().slice(0, 4)));
    } else {
      setRecentAlerts(getSavedGuestAlerts().slice(0, 4));
    }
  }, [isAuthenticated, user, isOnline, syncNotice]);

  async function sendSOSWithCoords(lat, lng, accuracyMeters = null) {
    setSending(true);
    setError('');
    setStageText('Saving location locally & contacting server...');

    const clientEventId = createClientEventId();

    try {
      const result = await sendOrQueueSOS({
        clientEventId,
        lat,
        lng,
        accuracyMeters,
      });

      if (result.delivered) {
        showToast('SOS received by server.', 'success');
        navigate(`/sos/${result.data.alert.id}?autoRecord=1`);
        return;
      }

      showToast('Saved, not sent yet. Will retry automatically.', 'info');
      setError(
        `Saved, not sent yet — server did not confirm your SOS (ID: ${clientEventId.slice(
          0,
          8
        )}…). Will retry automatically when back online. (${result.error})`
      );
      setStageText('');
    } finally {
      setSending(false);
    }
  }

  async function handleOneTapSOS() {
    setError('');
    setSending(true);
    setStageText('Getting your GPS location...');

    try {
      const pos = await getCurrentPosition({ timeout: 10000 });
      await sendSOSWithCoords(pos.lat, pos.lng, pos.accuracyMeters);
    } catch (gpsErr) {
      setSending(false);
      setStageText('');
      setError(gpsErr.message);
      setShowManualGps(true);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setError('Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    await sendSOSWithCoords(lat, lng, null);
  }

  const latestAlertId = recentAlerts[0]?.id || recentAlerts[0]?.alertId || null;

  function handleTypeTileClick(label) {
    if (latestAlertId) {
      navigate(`/sos/${latestAlertId}`);
      return;
    }
    showToast(`Tap SOS first, then choose "${label}" on the next screen.`);
  }

  const emergencyTiles = [
    { label: t.medical, icon: HeartPulse, tint: 'bg-teal/10 text-teal' },
    { label: t.accident, icon: Car, tint: 'bg-amber/15 text-navy' },
    { label: t.floodCyclone, icon: CloudRain, tint: 'bg-teal/10 text-teal' },
    { label: t.urgentBlood, icon: Droplets, tint: 'bg-emergency/10 text-emergency' },
  ];

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-x-clip">
      <ServiceFlowBackground />

      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-24 md:pb-12 space-y-6">
        {/* Offline / Sync Notices */}
      {!isOnline && (
        <div
          role="status"
          className="bg-amber/15 border border-amber text-navy text-sm font-medium rounded-card p-3.5 flex items-center gap-2.5"
        >
          <WifiOff className="w-5 h-5 text-amber shrink-0" aria-hidden="true" />
          <span>
            You are offline. SOS saves on this device as <strong>Saved, not sent</strong>{' '}
            until the server confirms receipt.
          </span>
        </div>
      )}

      {syncNotice && (
        <div
          role="status"
          className="bg-safe/15 border border-safe text-navy text-sm font-medium rounded-card p-3.5 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-safe shrink-0" aria-hidden="true" />
            {syncNotice}
          </span>
          <button
            type="button"
            onClick={() => setSyncNotice('')}
            className="text-sm font-bold text-navy underline shrink-0 min-h-[36px] px-1"
          >
            OK
          </button>
        </div>
      )}

      {/* Center One-Tap SOS Button (at least 180px) */}
      <section className="flex flex-col items-center text-center pt-2 space-y-4">
        <button
          type="button"
          disabled={sending}
          onClick={handleOneTapSOS}
          aria-label="Send emergency SOS with your GPS location"
          className="w-48 h-48 sm:w-52 sm:h-52 rounded-full bg-emergency text-white flex flex-col items-center justify-center sos-btn-pulse transition-transform active:scale-95 disabled:opacity-85 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emergency/40 focus-visible:ring-offset-4"
        >
          <span className="text-5xl font-extrabold tracking-wider">SOS</span>
          {sending && (
            <span className="text-sm font-semibold mt-1">{t.sosSending}</span>
          )}
        </button>

        <p className="text-base font-semibold text-navy">
          {stageText || t.sosPrompt}
        </p>

        {stageText && (
          <div className="inline-flex items-center gap-1.5 text-sm text-teal font-medium">
            <MapPin className="w-4 h-4" aria-hidden="true" />
            <span>Do not close this tab</span>
          </div>
        )}

        {/* Always-visible Call 112 button */}
        <a
          href="tel:112"
          className="w-full min-h-[56px] rounded-card bg-navy hover:bg-navy/90 text-white font-bold text-lg flex items-center justify-center gap-2.5 shadow-card transition"
        >
          <PhoneCall className="w-5 h-5" aria-hidden="true" />
          <span>{t.call112}</span>
        </a>
      </section>

      {error && (
        <div
          role="alert"
          className="bg-amber/15 border border-amber text-navy text-sm rounded-card p-4 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {showManualGps && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white border border-navy/10 rounded-card p-5 shadow-card space-y-3"
        >
          <div className="text-base font-bold text-navy">
            Enter coordinates manually
          </div>
          <p className="text-sm text-navy/70">
            GPS could not be read. Use coordinates below to send SOS (default: Kolkata).
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-lat" className="block text-sm font-semibold text-navy mb-1">
                Latitude
              </label>
              <input
                id="manual-lat"
                type="number"
                step="any"
                required
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3 text-base text-navy"
              />
            </div>
            <div>
              <label htmlFor="manual-lng" className="block text-sm font-semibold text-navy mb-1">
                Longitude
              </label>
              <input
                id="manual-lng"
                type="number"
                step="any"
                required
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3 text-base text-navy"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full min-h-[48px] bg-emergency hover:bg-emergency/90 text-white font-bold rounded-xl text-base"
          >
            Send SOS with these coordinates
          </button>
        </form>
      )}

      {/* 4 Large Emergency Type Tiles (chosen AFTER SOS is sent) */}
      <section className="space-y-3">
        <p className="text-sm font-medium text-navy/70 text-center">
          {t.chooseAfterNote}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {emergencyTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => handleTypeTileClick(tile.label)}
                className="min-h-[88px] bg-white border border-navy/10 hover:border-teal rounded-card p-4 shadow-card flex flex-col items-center justify-center gap-2 text-center transition"
              >
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${tile.tint}`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-base font-bold text-navy">{tile.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Secondary Action Tiles: I am safe / Find Shelter / Nearby help */}
      <section className="grid grid-cols-3 gap-3">
        <Link
          to="/safe"
          className="min-h-[84px] bg-white border border-safe/40 hover:border-safe rounded-card p-3 shadow-card flex flex-col items-center justify-center gap-1.5 text-center transition"
        >
          <HeartHandshake className="w-6 h-6 text-safe" aria-hidden="true" />
          <span className="text-sm font-bold text-navy leading-tight">{t.iAmSafe}</span>
        </Link>

        <Link
          to="/shelters"
          className="min-h-[84px] bg-white border border-teal/40 hover:border-teal rounded-card p-3 shadow-card flex flex-col items-center justify-center gap-1.5 text-center transition"
        >
          <Building2 className="w-6 h-6 text-teal" aria-hidden="true" />
          <span className="text-sm font-bold text-navy leading-tight">
            {t.findShelter}
          </span>
        </Link>

        <Link
          to="/shelters#live-map"
          className="min-h-[84px] bg-white border border-navy/15 hover:border-teal rounded-card p-3 shadow-card flex flex-col items-center justify-center gap-1.5 text-center transition"
        >
          <Compass className="w-6 h-6 text-navy" aria-hidden="true" />
          <span className="text-sm font-bold text-navy leading-tight">
            {t.nearbyHelp}
          </span>
        </Link>
      </section>

      {/* Offline Queue (honest status, website only) */}
      {queue.length > 0 && (
        <section className="bg-white border-2 border-amber rounded-card p-5 space-y-3 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-navy">
              <WifiOff className="w-5 h-5 text-amber" aria-hidden="true" />
              <span>Saved, not sent ({queue.length})</span>
            </div>
            <button
              type="button"
              disabled={isSyncing}
              onClick={flushQueue}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-bold bg-teal hover:bg-teal/90 text-white px-3.5 rounded-xl disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isSyncing ? 'Retrying...' : 'Retry'}
            </button>
          </div>

          <div className="space-y-2">
            {queue.map((item) => (
              <div
                key={item.clientEventId}
                className="bg-surface border border-navy/10 rounded-xl p-3.5 text-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-navy">
                    ID: {item.clientEventId.slice(0, 10)}…
                  </span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber/20 text-navy border border-amber">
                    Saved, not sent
                  </span>
                </div>
                <div className="text-navy/70">
                  {Number(item.lat).toFixed(4)}, {Number(item.lng).toFixed(4)} • Attempts:{' '}
                  {item.attempts}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-navy/55">
                    {new Date(item.createdAt).toLocaleTimeString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeQueued(item.clientEventId)}
                    className="min-h-[36px] inline-flex items-center gap-1 text-sm font-semibold text-navy/60 hover:text-emergency"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Confirmed Recent Alerts */}
      {recentAlerts.length > 0 && (
        <section className="bg-white border border-navy/10 rounded-card p-5 shadow-card space-y-3">
          <div className="flex items-center gap-2 text-base font-bold text-navy">
            <Clock className="w-5 h-5 text-teal" aria-hidden="true" />
            <span>Your Recent Alerts</span>
          </div>
          <div className="space-y-2">
            {recentAlerts.map((item) => {
              const id = item.id || item.alertId;
              const isDone = item.status === 'COMPLETED';
              return (
                <Link
                  key={id}
                  to={`/sos/${id}`}
                  className="min-h-[52px] flex items-center justify-between px-4 py-3 rounded-xl border border-navy/10 hover:border-teal hover:bg-surface transition"
                >
                  <span className="font-bold text-navy">
                    {item.shortCode || 'SOS Alert'}
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      isDone || item.status === 'ACCEPTED' || item.status === 'RECEIVED'
                        ? 'bg-safe/15 text-navy border-safe/40'
                        : 'bg-amber/20 text-navy border-amber'
                    }`}
                  >
                    {item.status}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
