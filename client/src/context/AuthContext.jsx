import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadCurrentUser = useCallback(async () => {
    const token = localStorage.getItem('bugtrack_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const data = await authApi.me();
      setUser(data.user);
    } catch {
      localStorage.removeItem('bugtrack_token');
      queryClient.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [queryClient]);

  useEffect(() => {
    loadCurrentUser();
  }, [loadCurrentUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      localStorage.removeItem('bugtrack_token');
      queryClient.clear();
      setUser(null);
    };
    window.addEventListener('bugtrack:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('bugtrack:unauthorized', handleUnauthorized);
  }, [queryClient]);

  const login = async (credentials) => {
    const data = await authApi.login(credentials);
    queryClient.clear();
    localStorage.setItem('bugtrack_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await authApi.register(payload);
    if (data.token && !data.pendingApproval) {
      queryClient.clear();
      localStorage.setItem('bugtrack_token', data.token);
      setUser(data.user);
    }
    return data;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if server logout fails
    } finally {
      localStorage.removeItem('bugtrack_token');
      queryClient.clear();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshUser: loadCurrentUser,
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
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
