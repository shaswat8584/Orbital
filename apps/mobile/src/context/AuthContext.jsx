import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as Linking from 'expo-linking';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { attachAutoRefreshListener, supabase, supabaseConfigError } from '../lib/supabase.js';
import { createApiClient } from '../lib/apiClient.js';
import { createAuthSequence } from '../lib/authSequence.js';
import { clearQueryCache } from '../lib/queryClient.js';

const AuthContext = createContext(null);

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || '';
const PASSWORD_RESET_URL = process.env.EXPO_PUBLIC_PASSWORD_RESET_URL || undefined;
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

if (GOOGLE_WEB_CLIENT_ID) {
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
  });
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [profileUnauthorized, setProfileUnauthorized] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(null);
  const [oauthError, setOauthError] = useState(null);

  const clearOAuthError = useCallback(() => {
    setOauthError(null);
  }, []);

  const sequenceRef = useRef(null);
  if (!sequenceRef.current) {
    sequenceRef.current = createAuthSequence();
  }

  const sessionRef = useRef(null);
  const userRef = useRef(null);
  const profileLoadingRef = useRef(false);
  const profileErrorRef = useRef(null);
  const signingOutRef = useRef(false);
  const signOutPromiseRef = useRef(null);
  const lastLoadedTokenRef = useRef(null);
  const beforeSignOutRef = useRef(new Set());

  const setUserSync = useCallback((next) => {
    userRef.current = next;
    setUser(next);
  }, []);

  const updateUser = useCallback(
    (nextUser) => {
      if (!nextUser?.id || !userRef.current?.id || nextUser.id !== userRef.current.id) {
        return;
      }
      setUserSync(nextUser);
    },
    [setUserSync]
  );

  const registerBeforeSignOut = useCallback((fn) => {
    if (typeof fn !== 'function') {
      return () => {};
    }
    beforeSignOutRef.current.add(fn);
    return () => {
      beforeSignOutRef.current.delete(fn);
    };
  }, []);

  const setProfileLoadingSync = useCallback((next) => {
    profileLoadingRef.current = next;
    setProfileLoading(next);
  }, []);

  const setProfileErrorSync = useCallback((next) => {
    profileErrorRef.current = next;
    setProfileError(next);
  }, []);

  const configError = useMemo(() => {
    const missing = [];
    if (!API_BASE_URL) missing.push('EXPO_PUBLIC_API_URL');
    if (supabaseConfigError) {
      return API_BASE_URL
        ? supabaseConfigError
        : `${supabaseConfigError} Also missing: EXPO_PUBLIC_API_URL.`;
    }
    if (missing.length > 0) return `Missing required configuration: ${missing.join(', ')}.`;
    return null;
  }, []);

  const apiClient = useMemo(
    () =>
      createApiClient({
        baseUrl: API_BASE_URL,
        getAccessToken: async () => {
          if (sessionRef.current?.access_token) {
            return sessionRef.current.access_token;
          }
          if (!supabase) return null;
          const { data } = await supabase.auth.getSession();
          return data?.session?.access_token ?? null;
        },
      }),
    []
  );

  const loadProfile = useCallback(
    async (activeSession, reservedRequestId = null) => {
      const userId = activeSession?.user?.id;
      const seq = sequenceRef.current;

      if (!userId || !API_BASE_URL || signingOutRef.current) {
        if (reservedRequestId !== null) {
          seq.applyIfCurrent(reservedRequestId, () => {
            setProfileLoadingSync(false);
          });
        }
        return;
      }

      const requestId =
        reservedRequestId !== null ? reservedRequestId : seq.beginProfileLoad(userId);

      // Guard before starting the network request in case logout/switch fired before a deferred timer.
      if (!seq.isProfileCurrent(requestId)) {
        return;
      }

      setProfileLoadingSync(true);
      setProfileErrorSync(null);
      setProfileUnauthorized(false);

      try {
        const result = await apiClient.get('/auth/me', {
          headers: activeSession.access_token
            ? { Authorization: `Bearer ${activeSession.access_token}` }
            : undefined,
        });

        seq.applyIfCurrent(requestId, () => {
          const loadedUser = result?.user ?? null;
          if (!loadedUser?.id || (loadedUser.id !== userId && loadedUser.authId !== userId)) {
            setUserSync(null);
            setProfileUnauthorized(false);
            setProfileErrorSync('Received an invalid profile response. Try again.');
            return;
          }
          setUserSync(loadedUser);
          setProfileErrorSync(null);
          setProfileUnauthorized(false);
        });
      } catch (err) {
        seq.applyIfCurrent(requestId, () => {
          if (err?.status === 401) {
            setUserSync(null);
            setProfileUnauthorized(true);
            setProfileErrorSync('Your session expired. Sign in again to continue.');
          } else {
            setProfileUnauthorized(false);
            setProfileErrorSync(err?.message || 'Unable to load your Orbital profile.');
          }
        });
      } finally {
        seq.applyIfCurrent(requestId, () => {
          setProfileLoadingSync(false);
        });
      }
    },
    [apiClient, setProfileErrorSync, setProfileLoadingSync, setUserSync]
  );

  useEffect(() => {
    const detachAppState = attachAutoRefreshListener();
    const seq = sequenceRef.current;

    if (!supabase) {
      setBootstrapping(false);
      return () => {
        detachAppState();
        seq.invalidateAll();
      };
    }

    const bootstrapToken = seq.beginBootstrap();

    const applySession = (nextSession, { fromEvent = false } = {}) => {
      // Never resurrect a session while sign-out cleanup is in progress or failed.
      if (signingOutRef.current && nextSession) {
        return;
      }

      const nextUserId = nextSession?.user?.id ?? null;
      const nextToken = nextSession?.access_token ?? null;
      const prevUserId = sessionRef.current?.user?.id ?? null;
      const prevToken = sessionRef.current?.access_token ?? null;

      sessionRef.current = nextSession ?? null;
      setSession(nextSession ?? null);

      if (!nextSession) {
        lastLoadedTokenRef.current = null;
        seq.invalidateProfile();
        setUserSync(null);
        setProfileErrorSync(null);
        setProfileUnauthorized(false);
        setProfileLoadingSync(false);
        return;
      }

      const identityChanged = prevUserId !== nextUserId;
      const tokenChanged = prevToken !== nextToken;

      if (identityChanged) {
        if (prevUserId && nextUserId && prevUserId !== nextUserId) {
          clearQueryCache();
        }
        setUserSync(null);
        setProfileErrorSync(null);
        setProfileUnauthorized(false);
      }

      if (fromEvent && !identityChanged && lastLoadedTokenRef.current === nextToken) {
        return;
      }

      const needsReload =
        identityChanged ||
        !lastLoadedTokenRef.current ||
        (tokenChanged && (profileLoadingRef.current || profileErrorRef.current || !userRef.current));

      lastLoadedTokenRef.current = nextToken;

      if (needsReload && API_BASE_URL) {
        // Reserve the sequence ID synchronously before scheduling so logout invalidates even unstarted timers.
        const requestId = seq.beginProfileLoad(nextUserId);
        setProfileLoadingSync(true);
        setProfileErrorSync(null);
        setProfileUnauthorized(false);
        setTimeout(() => {
          loadProfile(nextSession, requestId);
        }, 0);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      seq.markAuthEvent(nextSession?.user?.id ?? null);
      applySession(nextSession, { fromEvent: true });
      setBootstrapping(false);
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        const nextSession = data?.session ?? null;
        if (!seq.shouldApplyBootstrap(bootstrapToken, nextSession?.user?.id ?? null)) {
          return;
        }
        applySession(nextSession);
        setBootstrapping(false);
      })
      .catch(() => {
        if (!seq.shouldApplyBootstrap(bootstrapToken, null)) {
          return;
        }
        setBootstrapping(false);
      });

    return () => {
      detachAppState();
      subscription.unsubscribe();
      seq.invalidateAll();
    };
  }, [loadProfile, setProfileErrorSync, setProfileLoadingSync, setUserSync]);

  const signIn = useCallback(
    async ({ email, password }) => {
      if (!supabase) {
        return { error: configError || 'Supabase is not configured.' };
      }
      if (signOutPromiseRef.current) {
        const logoutResult = await signOutPromiseRef.current;
        if (logoutResult?.error) {
          return { error: logoutResult.error };
        }
      }
      if (signingOutRef.current) {
        return { error: signOutError || 'Sign out must complete before signing in again.' };
      }
      setSignOutError(null);
      setOauthError(null);
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        return { error: error.message || 'Unable to sign in.' };
      }
      return { error: null };
    },
    [configError, signOutError]
  );

  const signUp = useCallback(
    async ({ name, email, password }) => {
      if (!supabase) {
        return {
          error: configError || 'Supabase is not configured.',
          requiresEmailConfirmation: false,
        };
      }
      if (signOutPromiseRef.current) {
        const logoutResult = await signOutPromiseRef.current;
        if (logoutResult?.error) {
          return { error: logoutResult.error, requiresEmailConfirmation: false };
        }
      }
      if (signingOutRef.current) {
        return {
          error: signOutError || 'Sign out must complete before creating an account.',
          requiresEmailConfirmation: false,
        };
      }
      setOauthError(null);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { name: name.trim() },
        },
      });
      if (error) {
        return {
          error: error.message || 'Unable to create account.',
          requiresEmailConfirmation: false,
        };
      }
      return {
        error: null,
        requiresEmailConfirmation: !data?.session,
      };
    },
    [configError, signOutError]
  );

  const resetPassword = useCallback(
    async (email) => {
      if (!supabase) {
        return { error: configError || 'Supabase is not configured.' };
      }
      const options = PASSWORD_RESET_URL ? { redirectTo: PASSWORD_RESET_URL } : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        options
      );
      if (error) {
        return { error: error.message || 'Unable to send password reset email.' };
      }
      return { error: null };
    },
    [configError]
  );

  const handleOAuthUrl = useCallback(async (url) => {
    if (!supabase || !url || signingOutRef.current) return;
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      // Ignore unrelated deep links.
      return;
    }

    const hash = parsed.hash ? parsed.hash.slice(1) : '';
    const hashParams = hash ? new URLSearchParams(hash) : null;

    const urlError = parsed.searchParams.get('error') || hashParams?.get('error');
    const urlErrorDescription =
      parsed.searchParams.get('error_description') || hashParams?.get('error_description');
    if (urlError || urlErrorDescription) {
      const rawMessage = urlErrorDescription || urlError;
      const cleaned = String(rawMessage).replace(/\+/g, ' ').trim();
      setOauthError(cleaned || 'Sign in was cancelled or failed. Try again.');
      return;
    }

    const code = parsed.searchParams.get('code');
    if (code) {
      setOauthError(null);
      try {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          setOauthError(error.message || 'Unable to complete sign in. Try again.');
        }
      } catch (err) {
        setOauthError(err?.message || 'Unable to complete sign in. Try again.');
      }
      return;
    }

    if (hashParams) {
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');
      if (accessToken && refreshToken) {
        setOauthError(null);
        try {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            setOauthError(error.message || 'Unable to complete sign in. Try again.');
          }
        } catch (err) {
          setOauthError(err?.message || 'Unable to complete sign in. Try again.');
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;
    Linking.getInitialURL().then((url) => {
      if (url) handleOAuthUrl(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => handleOAuthUrl(url));
    return () => sub.remove();
  }, [handleOAuthUrl]);

  const signInWithOAuth = useCallback(
    async (provider) => {
      if (!supabase) {
        return { error: configError || 'Supabase is not configured.' };
      }
      if (signOutError) {
        return { error: 'Finish signing out before starting a new session.' };
      }
      setOauthError(null);

      // Use native Android/iOS account picker for Google when configured.
      if (provider === 'google' && GOOGLE_WEB_CLIENT_ID) {
        try {
          await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
          const response = await GoogleSignin.signIn();
          if (isCancelledResponse && isCancelledResponse(response)) {
            return { error: null };
          }
          const idToken = response?.data?.idToken ?? response?.idToken ?? null;
          if (!idToken) {
            return { error: 'Google sign in did not return an ID token. Try again.' };
          }
          const { error } = await supabase.auth.signInWithIdToken({
            provider: 'google',
            token: idToken,
          });
          if (error) {
            return { error: error.message || 'Unable to sign in with Google.' };
          }
          return { error: null };
        } catch (err) {
          if (isErrorWithCode && isErrorWithCode(err)) {
            if (err.code === statusCodes.SIGN_IN_CANCELLED) {
              return { error: null };
            }
            if (err.code === statusCodes.IN_PROGRESS) {
              return { error: null };
            }
            if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
              return { error: 'Google Play Services is not available on this device.' };
            }
          }
          return { error: err?.message || 'Unable to sign in with Google.' };
        }
      }

      const redirectTo = Linking.createURL('login');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });
      if (error) {
        return { error: error.message || `Unable to sign in with ${provider}.` };
      }
      if (!data?.url) {
        return { error: `Unable to start ${provider} sign in.` };
      }
      try {
        await Linking.openURL(data.url);
      } catch {
        return {
          error: `Unable to open browser for ${provider} sign in. Check that a browser is installed and try again.`,
        };
      }
      return { error: null };
    },
    [configError, signOutError]
  );

  const signOut = useCallback(async () => {
    if (signOutPromiseRef.current) {
      return signOutPromiseRef.current;
    }

    const outgoing = {
      userId: userRef.current?.id ?? sessionRef.current?.user?.id ?? null,
      accessToken: sessionRef.current?.access_token ?? null,
      apiClient,
    };

    const seq = sequenceRef.current;
    seq.invalidateAll();
    signingOutRef.current = true;
    setSigningOut(true);
    lastLoadedTokenRef.current = null;
    setUserSync(null);
    setProfileErrorSync(null);
    setProfileUnauthorized(false);
    setProfileLoadingSync(false);
    setSignOutError(null);

    const runBeforeSignOutHooks = async () => {
      const hooks = Array.from(beforeSignOutRef.current);
      if (hooks.length === 0) return;

      let timeoutId;
      try {
        const cleanupPromise = Promise.allSettled(
          hooks.map((fn) => Promise.resolve().then(() => fn(outgoing)))
        );
        const timeoutPromise = new Promise((resolve) => {
          timeoutId = setTimeout(resolve, 2500);
        });
        await Promise.race([cleanupPromise, timeoutPromise]);
      } catch {
        // Best-effort cleanup; never block sign-out.
      } finally {
        clearTimeout(timeoutId);
      }
    };

    if (!supabase) {
      await runBeforeSignOutHooks();
      await clearQueryCache();
      sessionRef.current = null;
      setSession(null);
      signingOutRef.current = false;
      setSigningOut(false);
      return { error: null };
    }

    const work = (async () => {
      await runBeforeSignOutHooks();
      try {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) {
          const message = error.message || 'Unable to clear the local session.';
          setSignOutError(message);
          return { error: message };
        }
        await clearQueryCache();
        sessionRef.current = null;
        setSession(null);
        signingOutRef.current = false;
        setSigningOut(false);
        return { error: null };
      } catch (error) {
        const message = error?.message || 'Unable to clear the local session.';
        setSignOutError(message);
        return { error: message };
      }
    })();

    signOutPromiseRef.current = work;
    try {
      return await work;
    } finally {
      if (signOutPromiseRef.current === work) {
        signOutPromiseRef.current = null;
      }
    }
  }, [apiClient, setProfileErrorSync, setProfileLoadingSync, setUserSync]);

  const retryProfile = useCallback(async () => {
    if (sessionRef.current && !signingOutRef.current) {
      await loadProfile(sessionRef.current);
    }
  }, [loadProfile]);

  const value = useMemo(
    () => ({
      session,
      user,
      bootstrapping,
      profileLoading,
      profileError,
      profileUnauthorized,
      signingOut,
      signOutError,
      oauthError,
      clearOAuthError,
      configError,
      apiClient,
      signIn,
      signUp,
      signInWithOAuth,
      resetPassword,
      signOut,
      retryProfile,
      updateUser,
      registerBeforeSignOut,
    }),
    [
      session,
      user,
      bootstrapping,
      profileLoading,
      profileError,
      profileUnauthorized,
      signingOut,
      signOutError,
      oauthError,
      clearOAuthError,
      configError,
      apiClient,
      signIn,
      signUp,
      signInWithOAuth,
      resetPassword,
      signOut,
      retryProfile,
      updateUser,
      registerBeforeSignOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
