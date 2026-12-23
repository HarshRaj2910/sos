import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../api/client.js';
import { PasswordInput } from '../components/PasswordInput.jsx';

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [useAdminPortal, setUseAdminPortal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setUseAdminPortal(false);
    setSubmitting(true);

    try {
      await login(email, password);
      const from = location.state?.from?.pathname;
      navigate(from || '/dashboard', { replace: true });
    } catch (err) {
      if (err?.response?.data?.code === 'USE_ADMIN_LOGIN') {
        setUseAdminPortal(true);
      }
      setError(extractErrorMessage(err, 'Login failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 pt-10 pb-24 md:pb-12">
      <div className="bg-white border border-navy/10 rounded-card p-6 sm:p-8 shadow-card space-y-6">
        <div className="text-center space-y-2">
          <span className="w-12 h-12 rounded-2xl bg-teal/15 text-teal flex items-center justify-center mx-auto">
            <LogIn className="w-6 h-6" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-navy">Log in to LifeLink</h1>
          <p className="text-base text-navy/70">
            For citizens, responders, and blood donors.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-emergency/10 border border-emergency text-navy text-sm rounded-xl p-3.5 space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-emergency shrink-0 mt-0.5" aria-hidden="true" />
              <p>{error}</p>
            </div>
            {useAdminPortal && (
              <Link
                to="/admin/login"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-teal underline"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Open Admin Login Portal
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-navy mb-1.5">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[48px] rounded-xl border border-navy/20 bg-white px-4 text-base text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/30"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="password" className="block text-sm font-semibold text-navy">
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
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] bg-teal hover:bg-teal/90 disabled:opacity-60 text-white font-bold text-base rounded-xl shadow-sm transition"
          >
            {submitting ? 'Logging in...' : 'Log In'}
          </button>
        </form>

        <div className="space-y-3 pt-1">
          <p className="text-base text-center text-navy/75">
            New here?{' '}
            <Link to="/register" className="text-teal font-bold hover:underline">
              Create account
            </Link>
          </p>

          <div className="border-t border-navy/10 pt-3 text-center">
            <Link
              to="/admin/login"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-navy/75 hover:text-navy"
            >
              <ShieldCheck className="w-4 h-4 text-teal" aria-hidden="true" />
              Admin Portal Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
