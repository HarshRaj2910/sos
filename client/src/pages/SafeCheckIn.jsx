import { useEffect, useState } from 'react';
import { HeartHandshake, MapPin, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { checkInApi, shelterApi } from '../api/disasterApi.js';
import { extractErrorMessage } from '../api/client.js';
import { getCurrentPosition } from '../services/geolocation.js';

export function SafeCheckIn() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [shelters, setShelters] = useState([]);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    shelterId: '',
    message: 'I am safe and in a secure location.',
    lat: '',
    lng: '',
  });
  const [geoMsg, setGeoMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    shelterApi
      .list({ openOnly: 'true' })
      .then((data) => setShelters(data.shelters || []))
      .catch(() => {});
  }, []);

  async function handleAttachGps() {
    setGeoMsg('Getting GPS...');
    try {
      const pos = await getCurrentPosition({ timeout: 8000 });
      setForm((prev) => ({
        ...prev,
        lat: String(pos.lat.toFixed(6)),
        lng: String(pos.lng.toFixed(6)),
      }));
      setGeoMsg('GPS location attached.');
    } catch (err) {
      setGeoMsg(err.message);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        message: form.message.trim(),
        shelterId: form.shelterId,
      };
      if (form.lat && form.lng) {
        payload.lat = Number(form.lat);
        payload.lng = Number(form.lng);
      }
      const data = await checkInApi.submit(payload);
      setConfirmed(data.checkIn);
      showToast('Check-in saved.', 'success');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit check-in.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmed) {
    return (
      <div className="max-w-md mx-auto px-4 pt-12 pb-24">
        <div className="bg-white border border-safe rounded-card p-8 text-center shadow-card space-y-4">
          <CheckCircle2 className="w-14 h-14 text-safe mx-auto" aria-hidden="true" />
          <h1 className="text-2xl font-bold text-navy">Check-In Confirmed</h1>
          <p className="text-base text-navy/75">
            <strong>{confirmed.name}</strong> has been marked safe.
          </p>
          {confirmed.shelter?.name && (
            <p className="text-sm text-navy/70">
              Shelter: <strong>{confirmed.shelter.name}</strong>
            </p>
          )}
          <button
            type="button"
            onClick={() => setConfirmed(null)}
            className="min-h-[48px] px-6 rounded-xl bg-teal hover:bg-teal/90 text-white font-bold text-base"
          >
            Submit another check-in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-8 pb-24 md:pb-12">
      <div className="bg-white border border-navy/10 rounded-card p-6 sm:p-8 shadow-card space-y-5">
        <div className="text-center space-y-2">
          <span className="w-12 h-12 rounded-2xl bg-safe/15 text-safe flex items-center justify-center mx-auto">
            <HeartHandshake className="w-6 h-6" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-navy">I am safe</h1>
          <p className="text-base text-navy/70">
            Let rescue teams know you are safe during an emergency.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-emergency/10 border border-emergency text-navy text-sm rounded-xl p-3.5 flex items-start gap-2"
          >
            <AlertTriangle className="w-5 h-5 text-emergency shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="safe-name" className="block text-sm font-semibold text-navy mb-1.5">
              Your name
            </label>
            <input
              id="safe-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Priya Das"
              className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
            />
          </div>

          <div>
            <label htmlFor="safe-phone" className="block text-sm font-semibold text-navy mb-1.5">
              Phone (optional)
            </label>
            <input
              id="safe-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+919876543210"
              className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
            />
          </div>

          <div>
            <label htmlFor="safe-shelter" className="block text-sm font-semibold text-navy mb-1.5">
              At a shelter? (optional)
            </label>
            <select
              id="safe-shelter"
              value={form.shelterId}
              onChange={(e) => setForm((p) => ({ ...p, shelterId: e.target.value }))}
              className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base bg-white text-navy"
            >
              <option value="">Not at a listed shelter</option>
              {shelters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.availableSpots} open)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="safe-msg" className="block text-sm font-semibold text-navy mb-1.5">
              Status message
            </label>
            <textarea
              id="safe-msg"
              rows={2}
              maxLength={400}
              value={form.message}
              onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              className="w-full rounded-xl border border-navy/20 px-4 py-3 text-base text-navy"
            />
          </div>

          <div className="flex items-center justify-between gap-2 bg-surface border border-navy/10 rounded-xl p-3.5">
            <div className="text-sm text-navy/75">
              {form.lat && form.lng
                ? `GPS: ${form.lat}, ${form.lng}`
                : geoMsg || 'Location optional'}
            </div>
            <button
              type="button"
              onClick={handleAttachGps}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-bold text-teal hover:underline"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              Attach GPS
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] bg-safe hover:bg-safe/90 text-white font-bold text-base rounded-xl transition disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Mark Me Safe'}
          </button>
        </form>
      </div>
    </div>
  );
}
