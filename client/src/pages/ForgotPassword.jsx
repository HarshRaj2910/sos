import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, CheckCircle2, ArrowLeft, AlertTriangle } from 'lucide-react';
import { authApi } from '../api/authApi.js';
import { extractErrorMessage } from '../api/client.js';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { OtpBoxInput } from '../components/OtpBoxInput.jsx';

export function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [demoCode, setDemoCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleRequestCode(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    setDemoCode('');

    try {
      const data = await authApi.forgotPassword(email.trim());
      setMessage(data.message);
      if (data.demoResetCode) {
        setDemoCode(data.demoResetCode);
      }
      setStep(2);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not request reset code.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const data = await authApi.resetPassword({
        email: email.trim(),
        resetCode: resetCode.trim(),
        newPassword,
      });
      setMessage(data.message);
      setStep(3);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not reset password.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 pt-10 pb-24 md:pb-12">
      <div className="bg-white border border-navy/10 rounded-card p-6 sm:p-8 shadow-card space-y-5">
        <div className="text-center space-y-2">
          {step === 3 ? (
            <span className="w-12 h-12 rounded-2xl bg-safe/15 text-safe flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
            </span>
          ) : (
            <span className="w-12 h-12 rounded-2xl bg-teal/15 text-teal flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" aria-hidden="true" />
            </span>
          )}
          <h1 className="text-2xl font-bold text-navy">
            {step === 3 ? 'Password Updated' : 'Reset Password'}
          </h1>
          <p className="text-base text-navy/70">
            {step === 1
              ? 'Enter your email address to get a 6-digit reset code.'
              : step === 2
                ? 'Enter the 6-digit code and choose a new password.'
                : 'Your password has been updated securely.'}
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

        {message && (
          <div
            role="status"
            className="bg-safe/15 border border-safe text-navy text-sm rounded-xl p-3.5"
          >
            {message}
          </div>
        )}

        {demoCode && step === 2 && (
          <div className="bg-amber/15 border border-amber text-navy text-sm rounded-xl p-3.5 space-y-1">
            <div className="font-bold">Local Reset Code:</div>
            <div className="text-2xl font-mono font-extrabold tracking-widest">
              {demoCode}
            </div>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-sm font-semibold text-navy mb-1.5">
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-4 text-base text-navy"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[52px] bg-teal hover:bg-teal/90 text-white font-bold text-base rounded-xl disabled:opacity-60"
            >
              {busy ? 'Sending code...' : 'Send Reset Code'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-otp-0" className="block text-sm font-semibold text-navy">
                6-digit reset code
              </label>
              <OtpBoxInput
                idPrefix="reset-otp"
                value={resetCode}
                onChange={setResetCode}
              />
            </div>

            <div>
              <label htmlFor="new-password" className="block text-sm font-semibold text-navy mb-1.5">
                New password (min 8 characters)
              </label>
              <PasswordInput
                id="new-password"
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Create a new password"
              />
            </div>

            <button
              type="submit"
              disabled={busy || resetCode.length !== 6}
              className="w-full min-h-[52px] bg-safe hover:bg-safe/90 text-white font-bold text-base rounded-xl disabled:opacity-60"
            >
              {busy ? 'Updating...' : 'Reset Password'}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep(1);
                setResetCode('');
                setNewPassword('');
                setDemoCode('');
                setMessage('');
                setError('');
              }}
              className="w-full min-h-[44px] text-sm font-semibold text-navy/70 hover:text-navy"
            >
              Use a different email / request new code
            </button>
          </form>
        )}

        <div className="border-t border-navy/10 pt-3 flex items-center justify-between text-sm font-semibold">
          <Link
            to="/login"
            className="min-h-[44px] inline-flex items-center gap-1 text-navy/75 hover:text-navy"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Login
          </Link>
          <Link to="/admin/login" className="text-teal hover:underline">
            Admin Login
          </Link>
        </div>
      </div>
    </div>
  );
}
