import { Link, useLocation } from 'react-router-dom';
import { Home, Building2, Activity, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { getSavedGuestAlerts } from '../services/guestAlerts.js';

/**
 * Mobile bottom navigation for citizen pages: Home, Shelters, Status, Profile.
 */
export function BottomNav() {
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const { t } = useLanguage();

  const latestGuest = getSavedGuestAlerts()[0];
  const statusTarget = latestGuest?.alertId
    ? `/sos/${latestGuest.alertId}`
    : isAuthenticated
      ? '/dashboard'
      : '/safe';

  const profileTarget = isAuthenticated
    ? user?.role === 'admin'
      ? '/admin/verify'
      : '/account'
    : '/login';

  const items = [
    { to: '/', label: t.navHome, icon: Home, active: location.pathname === '/' },
    {
      to: '/shelters',
      label: t.navShelters,
      icon: Building2,
      active: location.pathname.startsWith('/shelters'),
    },
    {
      to: statusTarget,
      label: t.navStatus,
      icon: Activity,
      active:
        location.pathname.startsWith('/sos/') || location.pathname.startsWith('/safe'),
    },
    {
      to: profileTarget,
      label: t.navProfile,
      icon: User,
      active:
        location.pathname.startsWith('/account') ||
        location.pathname.startsWith('/login') ||
        location.pathname.startsWith('/register'),
    },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-navy/10 shadow-soft"
    >
      <div className="grid grid-cols-4 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              aria-current={item.active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition ${
                item.active ? 'text-teal' : 'text-navy/65 hover:text-navy'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
