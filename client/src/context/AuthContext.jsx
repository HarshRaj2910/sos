import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authApi } from '../api/authApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('lifelink_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('lifelink_token')));

  const saveSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem('lifelink_token', nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('lifelink_token');
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const stored = localStorage.getItem('lifelink_token');
    if (!stored) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const data = await authApi.getMe();
      setUser(data.user);
      return data.user;
    } catch {
      logout();
      return null;
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (email, password) => {
      const data = await authApi.login({ email, password });
      saveSession(data.token, data.user);
      return data;
    },
    [saveSession]
  );

  const adminLogin = useCallback(
    async (email, password, adminCode) => {
      const data = await authApi.adminLogin({ email, password, adminCode });
      saveSession(data.token, data.user);
      return data;
    },
    [saveSession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await authApi.register(payload);
      saveSession(data.token, data.user);
      return data;
    },
    [saveSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        adminLogin,
        register,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
