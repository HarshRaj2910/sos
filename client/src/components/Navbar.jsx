import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  LogOut,
  ShieldCheck,
  LayoutDashboard,
  Wifi,
  WifiOff,
  Clock,
  UserCog,
  Globe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useOffline } from '../context/OfflineContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { RESPONDER_ROLES } from '../constants/roles.js';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { isOnline, queue } = useOffline();
  const { lang, setLang, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const isDarkControlRoom =
    isAuthenticated &&
    user &&
    RESPONDER_ROLES.includes(user.role) &&
    location.pathname === '/dashboard';

  function handleLogout() {
    logout();
    navigate('/');
  }

  // Honest connection badge: Saved, not sent (amber) / Offline (amber) / Online (green)
  const hasQueued = queue.length > 0;
  const connLabel = hasQueued
    ? `${t.savedNotSent} (${queue.length})`
    : isOnline
      ? t.online
      : t.offline;
  const ConnIcon = hasQueued ? Clock : isOnline ? Wifi : WifiOff;
  const connClasses = hasQueued || !isOnline
    ? isDarkControlRoom
      ? 'bg-amber/20 text-amber border-amber/50'
      : 'bg-amber/15 text-navy border-amber'
    : isDarkControlRoom
      ? 'bg-safe/20 text-safe border-safe/50'
      : 'bg-safe/15 text-navy border-safe';

  return (
    <header
      className={`sticky top-0 z-30 border-b ${
        isDarkControlRoom
          ? 'bg-navy border-white/10 text-white'
          : 'bg-white border-navy/10 text-navy shadow-soft'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2 font-extrabold text-lg sm:text-xl tracking-tight shrink-0"
          >
            <span className="w-9 h-9 rounded-xl bg-emergency text-white flex items-center justify-center shadow-sm">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className={isDarkControlRoom ? 'text-white' : 'text-navy'}>
              LifeLink
            </span>
          </Link>

          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border shrink-0 ${connClasses}`}
            role="status"
          >
            <ConnIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                hasQueued || !isOnline ? 'text-amber' : 'text-safe'
              }`}
              aria-hidden="true"
            />
            <span className="hidden xs:inline sm:inline">{connLabel}</span>
          </span>
        </div>

        <nav
          aria-label="Top navigation"
          className="flex items-center gap-1.5 sm:gap-2"
        >
          {/* Language switcher (English / हिन्दी / বাংলা) */}
          {!isDarkControlRoom && (
            <div className="relative flex items-center">
              <Globe
                className="w-4 h-4 text-navy/60 absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <select
                aria-label="Select language"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="min-h-[40px] pl-8 pr-2 py-1 rounded-xl border border-navy/15 bg-surface text-xs font-semibold text-navy cursor-pointer focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/30"
              >
                <option value="en">EN</option>
                <option value="hi">हिन्दी</option>
                <option value="bn">বাংলা</option>
              </select>
            </div>
          )}

          <Link
            to="/shelters"
            className={`hidden md:inline-flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold transition ${
              isDarkControlRoom
                ? 'text-white/85 hover:bg-white/10'
                : 'text-navy/80 hover:bg-surface hover:text-navy'
            }`}
          >
            {t.navShelters}
          </Link>

          <Link
            to="/safe"
            className={`hidden md:inline-flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold transition ${
              isDarkControlRoom
                ? 'text-safe hover:bg-white/10'
                : 'text-safe hover:bg-safe/10'
            }`}
          >
            {t.iAmSafe}
          </Link>

          {!isAuthenticated ? (
            <>
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center min-h-[44px] px-3.5 rounded-xl text-sm font-semibold text-navy hover:bg-surface"
              >
                {t.login}
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-teal text-white hover:bg-teal/90 shadow-sm"
              >
                {t.register}
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/dashboard"
                aria-label="Open Dashboard"
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-semibold transition ${
                  isDarkControlRoom
                    ? 'bg-teal/20 text-white border border-teal/50'
                    : 'text-navy hover:bg-surface'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                <span className="hidden lg:inline">Dashboard</span>
              </Link>

              {user?.role === 'admin' && (
                <Link
                  to="/admin/verify"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-semibold bg-teal/15 text-navy border border-teal/40 hover:bg-teal/25"
                >
                  <ShieldCheck className="w-4 h-4 text-teal" aria-hidden="true" />
                  <span className="hidden sm:inline">Admin</span>
                </Link>
              )}

              <Link
                to="/account"
                aria-label="Account Settings"
                className={`hidden md:inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-semibold transition ${
                  isDarkControlRoom
                    ? 'text-white/85 hover:bg-white/10'
                    : 'text-navy hover:bg-surface'
                }`}
              >
                <UserCog className="w-4 h-4" aria-hidden="true" />
                <span className="hidden lg:inline">Account</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-semibold transition ${
                  isDarkControlRoom
                    ? 'text-white/85 hover:bg-emergency/20 hover:text-white'
                    : 'text-navy/75 hover:bg-surface hover:text-emergency'
                }`}
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
