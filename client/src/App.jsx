import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { OfflineProvider } from './context/OfflineContext.jsx';
import { LanguageProvider } from './context/LanguageContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { BottomNav } from './components/BottomNav.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { Home } from './pages/Home.jsx';
import { Login } from './pages/Login.jsx';
import { AdminLogin } from './pages/AdminLogin.jsx';
import { ForgotPassword } from './pages/ForgotPassword.jsx';
import { Register } from './pages/Register.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { ResponderDashboard } from './pages/ResponderDashboard.jsx';
import { AlertStatus } from './pages/AlertStatus.jsx';
import { AdminVerify } from './pages/AdminVerify.jsx';
import { AccountSettings } from './pages/AccountSettings.jsx';
import { Shelters } from './pages/Shelters.jsx';
import { SafeCheckIn } from './pages/SafeCheckIn.jsx';
import { RESPONDER_ROLES } from './constants/roles.js';

function RoleDashboardRouter() {
  const { user } = useAuth();
  if (user && RESPONDER_ROLES.includes(user.role)) {
    return <ResponderDashboard />;
  }
  return <Dashboard />;
}

function AppShell() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  const hideBottomNav =
    location.pathname === '/admin/login' ||
    (isAuthenticated &&
      user &&
      RESPONDER_ROLES.includes(user.role) &&
      location.pathname === '/dashboard');

  return (
    <div className="min-h-screen flex flex-col bg-surface text-navy">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/sos/:id" element={<AlertStatus />} />
          <Route path="/shelters" element={<Shelters />} />
          <Route path="/safe" element={<SafeCheckIn />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute requireVerified>
                <RoleDashboardRouter />
              </ProtectedRoute>
            }
          />
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountSettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/verify"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminVerify />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!hideBottomNav && <BottomNav />}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <OfflineProvider>
              <BrowserRouter>
                <AppShell />
              </BrowserRouter>
            </OfflineProvider>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}
