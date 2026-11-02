import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/apiClient.js';
import supabase from '../../lib/supabaseClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      if (data.user?.preferences?.theme) {
        document.documentElement.setAttribute('data-theme', data.user.preferences.theme);
      }
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();

    // Listen to Supabase auth events
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (session) {
          await checkAuth();
        }
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [checkAuth]);

  const login = async (email, password) => {
    try {
      // 1. Authenticate with Supabase Auth
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        // Fall back to Express API endpoint if Supabase client returns an error
        const apiData = await api.post('/auth/login', { email, password });
        setUser(apiData.user);
        return apiData.user;
      }

      // 2. Fetch synchronized user profile from backend
      const syncedUser = await checkAuth();
      return syncedUser || data.user;
    } catch {
      // Fallback
      const apiData = await api.post('/auth/login', { email, password });
      setUser(apiData.user);
      return apiData.user;
    }
  };

  const register = async (name, email, password) => {
    try {
      // 1. Register with Supabase Auth
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name },
        },
      });

      if (error) {
        const apiData = await api.post('/auth/register', { name, email, password });
        setUser(apiData.user);
        return apiData.user;
      }

      // 2. Fetch synchronized profile
      const syncedUser = await checkAuth();
      return syncedUser || data.user;
    } catch {
      const apiData = await api.post('/auth/register', { name, email, password });
      setUser(apiData.user);
      return apiData.user;
    }
  };

  const signInWithOAuth = async (provider) => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw error;
    return data;
  };

  const resetPassword = async (email) => {
    const cleanEmail = email?.trim();
    try {
      const { data, error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        return await api.post('/auth/forgot-password', { email: cleanEmail }).catch(() => {
          throw error;
        });
      }
      return data;
    } catch (err) {
      // Attempt backend fallback if available
      try {
        return await api.post('/auth/forgot-password', { email: cleanEmail });
      } catch {
        throw err;
      }
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
      await api.post('/auth/logout').catch(() => {});
    } finally {
      setUser(null);
    }
  };

  const updateProfile = async (updates) => {
    const data = await api.patch('/auth/me', updates);
    setUser(data.user);
    if (updates.preferences?.theme) {
      document.documentElement.setAttribute('data-theme', updates.preferences.theme);
    }
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        resetPassword,
        signInWithOAuth,
        updateProfile,
        checkAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
