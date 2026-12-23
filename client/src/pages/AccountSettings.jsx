import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UserCog, Save, MapPin, KeyRound, Trash2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../api/authApi.js';
import { extractErrorMessage } from '../api/client.js';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { getCurrentPosition } from '../services/geolocation.js';
import {
  BLOOD_GROUPS,
  OTP_REQUIRED_ROLES,
  RESPONDER_ROLES,
  ROLE_LABELS,
} from '../constants/roles.js';

export function AccountSettings() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const isResponder = RESPONDER_ROLES.includes(user.role);
  const needsOtp = OTP_REQUIRED_ROLES.includes(user.role);
  const isDonor = user.role === 'donor';
  const showOrgName = user.role !== 'citizen' && user.role !== 'donor';

  // Profile form state
  const [form, setForm] = useState({
    name: user.name || '',
    email: user.email || '',
    phone: user.phone || '',
    organizationName: user.organizationName || '',
    bloodGroup: user.donorDetails?.bloodGroup || 'O+',
    lat: user.location ? String(user.location.lat) : '',
    lng: user.location ? String(user.location.lng) : '',
  });
  const [geoStatus, setGeoStatus] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  // Delete account state
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  async function handleUseMyGps() {
    setGeoStatus('Fetching GPS...');
    try {
      const pos = await getCurrentPosition({ timeout: 10000 });
      setForm((p) => ({
        ...p,
        lat: pos.lat.toFixed(6),
        lng: pos.lng.toFixed(6),
      }));
      setGeoStatus('GPS captured. Click Save Changes to apply.');
    } catch (err) {
      setGeoStatus(err.message);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg('');
    setProfileErr('');

    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      };

      if (showOrgName) {
        payload.organizationName = form.organizationName.trim();
      }
      if (isDonor) {
        payload.bloodGroup = form.bloodGroup;
      }
      if (isResponder && form.lat !== '' && form.lng !== '') {
        payload.lat = Number(form.lat);
        payload.lng = Number(form.lng);
      }

      const data = await authApi.updateProfile(payload);
      setUser(data.user);
      setProfileMsg(data.message);
    } catch (err) {
      setProfileErr(extractErrorMessage(err, 'Could not update profile.'));
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');

    if (newPassword !== confirmPassword) {
      setPwErr('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const data = await authApi.changePassword({ currentPassword, newPassword });
      setPwMsg(data.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwErr(extractErrorMessage(err, 'Could not change password.'));
    } finally {
      setPwSaving(false);
    }
  }

  async function handleDeleteAccount(e) {
    e.preventDefault();
    setDeleteErr('');
    const confirmed = window.confirm(
      'Are you sure you want to permanently delete your LifeLink account? This cannot be undone.'
    );
    if (!confirmed) return;

    setDeleting(true);
    try {
      await authApi.deleteAccount(deletePassword);
      logout();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteErr(extractErrorMessage(err, 'Could not delete account.'));
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pt-8 pb-24 md:pb-12 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <UserCog className="w-7 h-7 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Account Settings</h1>
            <p className="text-xs text-slate-600">
              Role: <strong>{ROLE_LABELS[user.role] || user.role}</strong>
            </p>
          </div>
        </div>
        <Link
          to={user.role === 'admin' ? '/admin/verify' : '/dashboard'}
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>
      </div>

      {/* 1. Edit Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
      >
        <div>
          <h2 className="font-bold text-slate-900">Edit Profile Details</h2>
          {needsOtp && (
            <p className="text-xs text-amber-700 mt-0.5">
              Changing your email or phone number will require re-verifying OTP for that
              field.
            </p>
          )}
        </div>

        {profileMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg p-3">
            {profileMsg}
          </div>
        )}
        {profileErr && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
            {profileErr}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="acc-name" className="block text-sm font-medium text-slate-700 mb-1">
              Full Name / Contact Person
            </label>
            <input
              id="acc-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="acc-phone" className="block text-sm font-medium text-slate-700 mb-1">
              Phone Number
            </label>
            <input
              id="acc-phone"
              type="tel"
              required={isResponder}
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="acc-email" className="block text-sm font-medium text-slate-700 mb-1">
            Email Address
          </label>
          <input
            id="acc-email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {showOrgName && (
          <div>
            <label htmlFor="acc-org" className="block text-sm font-medium text-slate-700 mb-1">
              Station / Organization Name
            </label>
            <input
              id="acc-org"
              type="text"
              value={form.organizationName}
              onChange={(e) =>
                setForm((p) => ({ ...p, organizationName: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {isDonor && (
          <div>
            <label htmlFor="acc-bg" className="block text-sm font-medium text-slate-700 mb-1">
              Blood Group
            </label>
            <select
              id="acc-bg"
              value={form.bloodGroup}
              onChange={(e) => setForm((p) => ({ ...p, bloodGroup: e.target.value }))}
              className="w-full sm:w-48 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        )}

        {isResponder && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">Base GPS Location</span>
              <button
                type="button"
                onClick={handleUseMyGps}
                className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
              >
                <MapPin className="w-3.5 h-3.5" />
                Use My GPS
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="any"
                placeholder="Latitude"
                value={form.lat}
                onChange={(e) => setForm((p) => ({ ...p, lat: e.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              />
              <input
                type="number"
                step="any"
                placeholder="Longitude"
                value={form.lng}
                onChange={(e) => setForm((p) => ({ ...p, lng: e.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              />
            </div>
            {geoStatus && <p className="text-xs text-slate-500">{geoStatus}</p>}
          </div>
        )}

        <button
          type="submit"
          disabled={profileSaving}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {profileSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      {/* 2. Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-slate-700" />
          <h2 className="font-bold text-slate-900">Change Password</h2>
        </div>

        {pwMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg p-3">
            {pwMsg}
          </div>
        )}
        {pwErr && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
            {pwErr}
          </div>
        )}

        <div>
          <label htmlFor="cur-pw" className="block text-sm font-medium text-slate-700 mb-1">
            Current Password
          </label>
          <PasswordInput
            id="cur-pw"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Enter current password"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="new-pw" className="block text-sm font-medium text-slate-700 mb-1">
              New Password (min 8 chars)
            </label>
            <PasswordInput
              id="new-pw"
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
            />
          </div>
          <div>
            <label htmlFor="conf-pw" className="block text-sm font-medium text-slate-700 mb-1">
              Confirm New Password
            </label>
            <PasswordInput
              id="conf-pw"
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={pwSaving}
          className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-5 py-2.5 rounded-xl disabled:opacity-60"
        >
          <KeyRound className="w-4 h-4" />
          {pwSaving ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* 3. Delete Account */}
      <form
        onSubmit={handleDeleteAccount}
        className="bg-red-50/60 border border-red-200 rounded-2xl p-6 space-y-3"
      >
        <div className="flex items-center gap-2 text-red-800">
          <Trash2 className="w-5 h-5" />
          <h2 className="font-bold">Delete My Account</h2>
        </div>
        <p className="text-xs text-red-700">
          Enter your current password to permanently remove your account.
        </p>

        {deleteErr && (
          <div className="bg-white border border-red-300 text-red-700 text-xs rounded-lg p-2.5">
            {deleteErr}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <PasswordInput
              id="del-pw"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter password to confirm"
              className="bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={deleting || !deletePassword}
            className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg shrink-0"
          >
            {deleting ? 'Deleting...' : 'Delete Account'}
          </button>
        </div>
      </form>
    </div>
  );
}
