import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  MapPin,
  User,
  Shield,
  Flame,
  Ambulance,
  Hospital,
  Droplets,
  Heart,
  LifeBuoy,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../api/client.js';
import { BLOOD_GROUPS, RESPONDER_ROLES, OTP_REQUIRED_ROLES } from '../constants/roles.js';
import { PasswordInput } from '../components/PasswordInput.jsx';

const ROLE_CARDS = [
  { value: 'citizen', label: 'Citizen', icon: User },
  { value: 'police', label: 'Police', icon: Shield },
  { value: 'fire_station', label: 'Fire Station', icon: Flame },
  { value: 'ambulance', label: 'Ambulance', icon: Ambulance },
  { value: 'hospital', label: 'Hospital', icon: Hospital },
  { value: 'blood_bank', label: 'Blood Bank', icon: Droplets },
  { value: 'donor', label: 'Donor', icon: Heart },
  { value: 'rescue_team', label: 'Rescue Team', icon: LifeBuoy },
];

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'citizen',
    organizationName: '',
    bloodGroup: 'O+',
    lat: '',
    lng: '',
  });
  const [geoStatus, setGeoStatus] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isResponder = RESPONDER_ROLES.includes(form.role);
  const needsOrgName = isResponder && form.role !== 'donor';
  const isDonor = form.role === 'donor';
  const needsOtp = OTP_REQUIRED_ROLES.includes(form.role);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleUseMyGps() {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is not supported in this browser.');
      return;
    }

    setGeoStatus('Fetching GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setGeoStatus('GPS location captured.');
      },
      (err) => {
        setGeoStatus(`GPS error: ${err.message}. Enter coordinates manually.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
      };

      if (needsOrgName) {
        payload.organizationName = form.organizationName.trim();
      }
      if (isDonor) {
        payload.bloodGroup = form.bloodGroup;
      }

      if (form.lat !== '' && form.lng !== '') {
        const parsedLat = Number(form.lat);
        const parsedLng = Number(form.lng);
        if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
          throw new Error('Latitude and longitude must be valid numbers.');
        }
        payload.lat = parsedLat;
        payload.lng = parsedLng;
      }

      await register(payload);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 pt-8 pb-24 md:pb-12">
      <div className="bg-white border border-navy/10 rounded-card p-6 sm:p-8 shadow-card space-y-6">
        <div className="text-center space-y-2">
          <span className="w-12 h-12 rounded-2xl bg-teal/15 text-teal flex items-center justify-center mx-auto">
            <UserPlus className="w-6 h-6" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-navy">Create Account</h1>
          <p className="text-base text-navy/70">
            Choose your role below. Citizens are active immediately.
          </p>
        </div>

        {needsOtp && (
          <div className="bg-amber/15 border border-amber text-navy text-sm rounded-xl p-3.5">
            Please use a valid <strong>email &amp; phone number</strong>. You will verify
            both with a 6-digit OTP right after signing up.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="bg-emergency/10 border border-emergency text-navy text-sm rounded-xl p-3.5 flex items-start gap-2"
          >
            <AlertTriangle className="w-5 h-5 text-emergency shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Role Selector as Cards */}
          <fieldset className="space-y-2">
            <legend className="block text-sm font-semibold text-navy">
              Select your role
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ROLE_CARDS.map((role) => {
                const Icon = role.icon;
                const active = form.role === role.value;
                return (
                  <button
                    key={role.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateField('role', role.value)}
                    className={`min-h-[68px] rounded-xl border-2 p-2.5 flex flex-col items-center justify-center gap-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-teal/15 border-teal text-navy'
                        : 'bg-surface border-navy/10 text-navy/75 hover:border-navy/25'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 ${active ? 'text-teal' : 'text-navy/60'}`}
                      aria-hidden="true"
                    />
                    <span>{role.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-navy mb-1.5">
                Full name
              </label>
              <input
                id="name"
                type="text"
                required
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="e.g., Arjun Sen"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
              />
            </div>

            <div>
              <label htmlFor="phone" className="block text-sm font-semibold text-navy mb-1.5">
                Phone {isResponder ? '(required)' : '(optional)'}
              </label>
              <input
                id="phone"
                type="tel"
                required={isResponder}
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="+919876543210"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
              />
            </div>
          </div>

          {needsOrgName && (
            <div>
              <label
                htmlFor="organizationName"
                className="block text-sm font-semibold text-navy mb-1.5"
              >
                Station / organization name
              </label>
              <input
                id="organizationName"
                type="text"
                required
                value={form.organizationName}
                onChange={(e) => updateField('organizationName', e.target.value)}
                placeholder="e.g., Salt Lake Police Station"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
              />
            </div>
          )}

          {isDonor && (
            <div>
              <label
                htmlFor="bloodGroup"
                className="block text-sm font-semibold text-navy mb-1.5"
              >
                Blood group
              </label>
              <select
                id="bloodGroup"
                value={form.bloodGroup}
                onChange={(e) => updateField('bloodGroup', e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base bg-white text-navy"
              >
                {BLOOD_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
              <p className="text-sm text-navy/65 mt-1">
                Your phone and location stay hidden until you accept a blood request.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-navy mb-1.5">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-navy mb-1.5">
              Password (min 8 characters)
            </label>
            <PasswordInput
              id="password"
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              placeholder="Create a strong password"
            />
          </div>

          {isResponder && (
            <div className="bg-surface border border-navy/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-navy">
                  Base location (for nearest routing)
                </span>
                <button
                  type="button"
                  onClick={handleUseMyGps}
                  className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-bold text-teal hover:underline"
                >
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                  Use my GPS
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-lat" className="sr-only">
                    Latitude
                  </label>
                  <input
                    id="reg-lat"
                    type="number"
                    step="any"
                    value={form.lat}
                    onChange={(e) => updateField('lat', e.target.value)}
                    placeholder="Latitude"
                    className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3 text-sm bg-white text-navy"
                  />
                </div>
                <div>
                  <label htmlFor="reg-lng" className="sr-only">
                    Longitude
                  </label>
                  <input
                    id="reg-lng"
                    type="number"
                    step="any"
                    value={form.lng}
                    onChange={(e) => updateField('lng', e.target.value)}
                    placeholder="Longitude"
                    className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3 text-sm bg-white text-navy"
                  />
                </div>
              </div>
              {geoStatus && <p className="text-sm text-navy/70">{geoStatus}</p>}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] bg-teal hover:bg-teal/90 disabled:opacity-60 text-white font-bold text-base rounded-xl shadow-sm transition"
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-base text-center text-navy/75">
          Already have an account?{' '}
          <Link to="/login" className="text-teal font-bold hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
