import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MapPin, ShieldCheck, Power } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../api/authApi.js';
import { extractErrorMessage } from '../api/client.js';
import { ROLE_LABELS, RESPONDER_ROLES } from '../constants/roles.js';

export function Dashboard() {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const isResponder = RESPONDER_ROLES.includes(user.role);

  async function handleToggleAvailability() {
    setBusy(true);
    setFeedback('');
    setError('');
    try {
      const data = await authApi.updateAvailability(!user.isAvailable);
      setUser(data.user);
      setFeedback(data.message);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function handleUpdateLocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }

    setBusy(true);
    setFeedback('');
    setError('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const data = await authApi.updateLocation(
            pos.coords.latitude,
            pos.coords.longitude
          );
          setUser(data.user);
          setFeedback(
            `Location saved: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
          );
        } catch (err) {
          setError(extractErrorMessage(err));
        } finally {
          setBusy(false);
        }
      },
      (err) => {
        setBusy(false);
        setError(`Could not read GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified {ROLE_LABELS[user.role] || user.role}
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">{user.name}</h1>
          {user.organizationName && (
            <p className="text-sm text-slate-600">{user.organizationName}</p>
          )}
          <p className="text-xs text-slate-500 mt-1">{user.email}</p>
        </div>

        {user.role === 'admin' && (
          <Link
            to="/admin/verify"
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl"
          >
            <ShieldCheck className="w-4 h-4" />
            Verify Responders
          </Link>
        )}
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg p-3">
          {feedback}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
          {error}
        </div>
      )}

      {isResponder && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">Duty Status</span>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  user.isAvailable
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {user.isAvailable ? 'ON DUTY' : 'OFF DUTY'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Only ON DUTY verified units receive automatic SOS dispatches.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleAvailability}
              className="w-full inline-flex items-center justify-center gap-2 text-sm font-semibold border border-slate-300 hover:bg-slate-50 py-2 rounded-lg transition disabled:opacity-60"
            >
              <Power className="w-4 h-4" />
              Switch to {user.isAvailable ? 'OFF DUTY' : 'ON DUTY'}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <span className="font-semibold text-slate-900 block">GPS Position</span>
            <p className="text-xs text-slate-600">
              {user.location
                ? `Current: ${user.location.lat.toFixed(5)}, ${user.location.lng.toFixed(5)}`
                : 'No GPS coordinates saved yet. Set your location so nearest-unit routing can find you.'}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleUpdateLocation}
              className="w-full inline-flex items-center justify-center gap-2 text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white py-2 rounded-lg transition disabled:opacity-60"
            >
              <MapPin className="w-4 h-4" />
              Update My GPS Location
            </button>
          </div>
        </div>
      )}

      {user.donorDetails && (
        <div className="bg-white border border-rose-200 rounded-2xl p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Donor Profile</h2>
          <p className="text-sm text-slate-600 mt-1">
            Blood Group:{' '}
            <span className="font-bold text-rose-700">
              {user.donorDetails.bloodGroup}
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Your personal contact details stay hidden until you accept a blood request.
          </p>
        </div>
      )}

      <div className="bg-slate-100 border border-slate-200 rounded-2xl p-5 text-sm text-slate-600">
        <strong className="text-slate-900 block mb-1">Next up (Phase 2)</strong>
        Live SOS button, nearest police station routing, React-Leaflet live map,
        authenticated Socket.io rooms, and siren sound alerts.
      </div>
    </div>
  );
}
