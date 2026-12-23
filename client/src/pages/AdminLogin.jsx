import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../api/client.js';
import { PasswordInput } from '../components/PasswordInput.jsx';

export function AdminLogin() {
  const { adminLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await adminLogin(email, password, adminCode);
      navigate('/admin/verify', { replace: true });
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Admin login failed. Check credentials and confirmation code.')
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-navy flex items-start justify-center px-4 pt-12 pb-16">
      <div className="w-full max-w-md bg-white/5 border border-white/15 rounded-card p-6 sm:p-8 shadow-soft space-y-6 text-white">
        <div className="text-center space-y-2">
          <span className="w-14 h-14 rounded-2xl bg-teal/20 border border-teal/50 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-8 h-8 text-teal" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold">Admin Portal Login</h1>
          <p className="text-sm text-white/75">
            Only Admin accounts with a valid confirmation code can sign in.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-emergency/20 border border-emergency text-white text-sm rounded-xl p-3.5 flex items-start gap-2"
          >
            <AlertTriangle className="w-5 h-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-sm font-semibold text-white mb-1.5">
              Admin email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@lifelink.demo"
              className="w-full min-h-[48px] rounded-xl border border-white/25 bg-white text-navy px-4 text-base focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="admin-password" className="block text-sm font-semibold text-white">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-sm font-semibold text-teal hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="admin-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
            />
          </div>

          <div>
            <label
              htmlFor="admin-code"
              className="flex items-center gap-1.5 text-sm font-semibold text-white mb-1.5"
            >
              <KeyRound className="w-4 h-4 text-teal" aria-hidden="true" />
              Admin confirmation code
            </label>
            <PasswordInput
              id="admin-code"
              autoComplete="off"
              value={adminCode}
              onChange={(e) => setAdminCode(e.target.value)}
              placeholder="Enter confirmation code"
              className="uppercase tracking-wider"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] bg-teal hover:bg-teal/90 disabled:opacity-60 text-white font-bold text-base rounded-xl transition"
          >
            {submitting ? 'Verifying...' : 'Sign In as Admin'}
          </button>
        </form>

        <div className="border-t border-white/15 pt-3 text-center">
          <Link
            to="/login"
            className="min-h-[44px] inline-flex items-center text-sm font-semibold text-white/75 hover:text-white"
          >
            Back to Citizen / Responder Login
          </Link>
        </div>
      </div>
    </div>
  );
}
