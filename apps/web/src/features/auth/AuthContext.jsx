import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../lib/apiClient.js';
import { applyTheme } from '../../lib/utils.js';
import supabase from '../../lib/supabaseClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [signOutFailed, setSignOutFailed] = useState(false);

  const authSeqRef = useRef(0);

  const checkAuth = useCallback(async () => {
    const seq = ++authSeqRef.current;
    try {
      const data = await api.get('/auth/me');
      if (seq !== authSeqRef.current) return null;
      setUser(data.user);
      setSignOutFailed(false);
      if (data.user?.preferences?.theme) {
        applyTheme(data.user.preferences.theme);
      }
      return data.user;
    } catch (err) {
      if (seq !== authSeqRef.current) return null;
      // A network or server failure does not mean the person signed out.
      if (err?.status === 401) setUser(null);
      return null;
    } finally {
      if (seq === authSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();

    // Listen to Supabase auth events
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (session) {
          // getSession runs inside checkAuth. Let the auth event finish before it resolves.
          void checkAuth();
        }
      } else if (event === 'SIGNED_OUT') {
        authSeqRef.current += 1;
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [checkAuth]);

  const login = async (email, password) => {
    const result = await supabase.auth.signInWithPassword({ email, password }).catch(() => null);
    if (result && !result.error) {
      const syncedUser = await checkAuth();
      return syncedUser || result.data.user;
    }
    // Try legacy credentials once, allowing a rejected login to reach the form.
    const apiData = await api.post('/auth/login', { email, password });
    setUser(apiData.user);
    return apiData.user;
  };

  const register = async (name, email, password) => {
    const result = await supabase.auth
      .signUp({ email, password, options: { data: { name } } })
      .catch(() => null);
    if (result && !result.error) {
      // Without a session the address still has to be confirmed.
      if (!result.data.session) return { requiresEmailConfirmation: true };
      const syncedUser = await checkAuth();
      return { user: syncedUser || result.data.user };
    }
    // Deployments that sign up through the API.
    const apiData = await api.post('/auth/register', { name, email, password });
    if (apiData.requiresEmailConfirmation) return { requiresEmailConfirmation: true };
    setUser(apiData.user);
    return { user: apiData.user };
  };

  const signInWithOAuth = async (provider) => {
    // Social sign-in replaces browser history. Keep the picker out of the provider URL.
    try {
      const from = location.state?.from;
      if (from) sessionStorage.setItem('orbital_oauth_return', JSON.stringify({ from, expires: Date.now() + 600000 }));
      else sessionStorage.removeItem('orbital_oauth_return');
    } catch { /* Storage can be disabled. Sign-in can still proceed. */ }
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
    const { data, error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      throw error;
    }
    return data;
  };

  const logout = async () => {
    authSeqRef.current += 1;
    // Supabase clears this browser even when its server is unreachable, but the API session
    // lives in a cookie that only the API can remove. Report it, or a reload signs back in.
    const [, apiResult] = await Promise.allSettled([
      supabase.auth.signOut(),
      api.post('/auth/logout'),
    ]);
    setSignOutFailed(apiResult.status === 'rejected');
    setUser(null);
    setLoading(false);
  };

  const updateProfile = async (updates) => {
    const data = await api.patch('/auth/me', updates);
    setUser(data.user);
    if (updates.preferences?.theme) {
      applyTheme(updates.preferences.theme);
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
        signOutFailed,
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
