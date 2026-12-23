import { Navigate, useLocation, Link } from 'react-router-dom';
import { Clock, XCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { RESPONDER_ROLES, OTP_REQUIRED_ROLES } from '../constants/roles.js';
import { OtpVerificationGate } from './OtpVerificationGate.jsx';

export function ProtectedRoute({
  children,
  allowedRoles,
  requireVerified = false,
}) {
  const { user, loading, isAuthenticated, refreshUser } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 space-y-4">
        <div className="h-8 w-48 mx-auto rounded-xl bg-navy/10 skeleton-box" />
        <div className="h-32 w-full rounded-card bg-white border border-navy/10 skeleton-box" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const isAdminOnly =
      Array.isArray(allowedRoles) &&
      allowedRoles.length === 1 &&
      allowedRoles[0] === 'admin';
    return (
      <Navigate
        to={isAdminOnly ? '/admin/login' : '/login'}
        state={{ from: location }}
        replace
      />
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-lg mx-auto mt-14 px-4">
        <div className="p-8 bg-white border border-navy/10 rounded-card text-center shadow-card space-y-3">
          <XCircle className="w-12 h-12 text-emergency mx-auto" aria-hidden="true" />
          <h2 className="text-xl font-bold text-navy">Access Restricted</h2>
          <p className="text-base text-navy/75">
            Your role (<strong>{user.role}</strong>) does not have permission to view this
            page.
          </p>
        </div>
      </div>
    );
  }

  if (
    requireVerified &&
    OTP_REQUIRED_ROLES.includes(user.role) &&
    (!user.emailVerified || !user.phoneVerified)
  ) {
    return <OtpVerificationGate />;
  }

  if (
    requireVerified &&
    RESPONDER_ROLES.includes(user.role) &&
    (!user.isVerified || user.verificationStatus !== 'approved')
  ) {
    const isRejected = user.verificationStatus === 'rejected';
    return (
      <div className="max-w-lg mx-auto mt-14 px-4">
        <div className="p-8 bg-white border border-amber rounded-card text-center shadow-card space-y-4">
          {isRejected ? (
            <XCircle className="w-12 h-12 text-emergency mx-auto" aria-hidden="true" />
          ) : (
            <Clock className="w-12 h-12 text-amber mx-auto" aria-hidden="true" />
          )}
          <h2 className="text-xl font-bold text-navy">
            {isRejected ? 'Account Rejected' : 'Pending Admin Verification'}
          </h2>
          <p className="text-base text-navy/75">
            {isRejected
              ? 'An admin rejected this responder account.'
              : 'For safety, responder and donor accounts cannot receive live SOS alerts until an Admin approves them.'}
          </p>
          {user.verificationNote && (
            <p className="text-sm text-navy/80 bg-surface rounded-xl p-3 border border-navy/10">
              Admin note: {user.verificationNote}
            </p>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={refreshUser}
              className="min-h-[48px] inline-flex items-center gap-2 text-base font-semibold bg-teal hover:bg-teal/90 text-white px-5 rounded-xl"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Check Status Again
            </button>
            <Link
              to="/account"
              className="min-h-[48px] inline-flex items-center text-base font-semibold border border-navy/20 hover:bg-surface text-navy px-5 rounded-xl"
            >
              Edit Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
