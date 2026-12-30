import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from '../context/AuthContext.jsx';
import { createTapDeduplicator, extractPushTapRoute } from './notifications.js';

const PUSH_OPT_IN_PREFIX = 'orbital.pushOptIn.';
const PUSH_TOKEN_PREFIX = 'orbital.pushToken.';
const PUSH_PENDING_REMOVAL_KEY = 'orbital.pushPendingRemoval';
const ANDROID_CHANNEL_ID = 'default';
const CLEANUP_TIMEOUT_MS = 2500;

let queuePromise = Promise.resolve();
let opGen = 0;
const tapDeduplicator = createTapDeduplicator();
let lastTapUserId = null;

function enqueueOp(fn) {
  const next = queuePromise.then(fn, fn);
  queuePromise = next.catch(() => {});
  return next;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function getEasProjectId() {
  return Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId || null;
}

function getPushAvailability() {
  if (!Device.isDevice) {
    return {
      available: false,
      reason: 'Push notifications require a physical device.',
    };
  }
  const projectId = getEasProjectId();
  if (!projectId) {
    return {
      available: false,
      reason: 'Push notifications are unavailable because no EAS project ID is configured.',
    };
  }
  return { available: true, projectId, reason: null };
}

function optInKey(userId) {
  return `${PUSH_OPT_IN_PREFIX}${userId}`;
}

function tokenKey(userId) {
  return `${PUSH_TOKEN_PREFIX}${userId}`;
}

async function readStore(key) {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStore(key, value) {
  try {
    if (value === null || value === undefined || value === '') {
      await SecureStore.deleteItemAsync(key);
    } else {
      await SecureStore.setItemAsync(key, String(value));
    }
  } catch {
    // Ignore storage failures so notification state updates do not throw.
  }
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Default',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
  });
}

async function removeTokenFromApi({ apiClient, token, accessToken }) {
  if (!token || !apiClient) return;
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  await apiClient.delete('/notifications/push-token', {
    body: { token },
    headers,
    timeoutMs: CLEANUP_TIMEOUT_MS,
  });
}

export function usePushLogoutCleanup() {
  const { apiClient, session, registerBeforeSignOut } = useAuth();
  const accessToken = session?.access_token ?? null;

  useEffect(() => {
    if (!apiClient || !accessToken) return undefined;
    let cancelled = false;

    (async () => {
      const pendingToken = await readStore(PUSH_PENDING_REMOVAL_KEY);
      if (cancelled || !pendingToken) return;
      try {
        await removeTokenFromApi({ apiClient, token: pendingToken, accessToken });
        await writeStore(PUSH_PENDING_REMOVAL_KEY, null);
      } catch {
        // Keep pending removal key so a future boot can retry.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken, apiClient]);

  useEffect(() => {
    if (!registerBeforeSignOut) return undefined;

    return registerBeforeSignOut(async (outgoing) => {
      opGen += 1;
      tapDeduplicator.clear();
      lastTapUserId = null;

      const targetUserId = outgoing?.userId ?? null;
      const outgoingAccessToken = outgoing?.accessToken ?? null;
      const client = outgoing?.apiClient ?? apiClient;
      const storedToken = targetUserId ? await readStore(tokenKey(targetUserId)) : null;

      if (storedToken && outgoingAccessToken && client) {
        try {
          await removeTokenFromApi({
            apiClient: client,
            token: storedToken,
            accessToken: outgoingAccessToken,
          });
          await Promise.all([
            writeStore(tokenKey(targetUserId), null),
            writeStore(PUSH_PENDING_REMOVAL_KEY, null),
          ]);
        } catch {
          await writeStore(PUSH_PENDING_REMOVAL_KEY, storedToken);
        }
      } else if (storedToken) {
        await writeStore(PUSH_PENDING_REMOVAL_KEY, storedToken);
      } else if (targetUserId) {
        await writeStore(tokenKey(targetUserId), null);
      }
    });
  }, [apiClient, registerBeforeSignOut]);
}

export function usePushStatus() {
  const { user, session, apiClient } = useAuth();
  const userId = user?.id ?? null;

  const [status, setStatus] = useState('idle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const tokenRef = useRef(null);
  const userIdRef = useRef(userId);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const safeSet = useCallback((setter, value) => {
    if (mountedRef.current) {
      setter(value);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    tokenRef.current = null;

    if (!userId) {
      setStatus('idle');
      setError(null);
      setBusy(false);
      return undefined;
    }

    const availability = getPushAvailability();
    if (!availability.available) {
      setStatus('unavailable');
      setError(availability.reason);
      return undefined;
    }

    (async () => {
      setError(null);
      const [savedOptIn, savedToken, permission] = await Promise.all([
        readStore(optInKey(userId)),
        readStore(tokenKey(userId)),
        Notifications.getPermissionsAsync().catch(() => null),
      ]);

      if (cancelled || userIdRef.current !== userId) return;

      tokenRef.current = savedToken || null;

      if (permission?.status === 'denied' && savedOptIn === '1') {
        setStatus('denied');
        return;
      }

      if (savedOptIn === '1' && permission?.status === 'granted' && savedToken) {
        setStatus('enabled');
        return;
      }

      if (savedOptIn === '0') {
        setStatus('disabled');
        return;
      }

      setStatus('idle');
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const enable = useCallback(() => {
    const myGen = ++opGen;
    return enqueueOp(async () => {
      const activeUserId = userIdRef.current;
      if (!activeUserId || myGen !== opGen) {
        return { enabled: false, status: 'idle' };
      }

      const availability = getPushAvailability();
      if (!availability.available) {
        safeSet(setStatus, 'unavailable');
        safeSet(setError, availability.reason);
        return { enabled: false, status: 'unavailable' };
      }

      safeSet(setBusy, true);
      safeSet(setError, null);

      try {
        await ensureAndroidChannel();
        if (myGen !== opGen || userIdRef.current !== activeUserId) {
          return { enabled: false, status: 'idle' };
        }

        const currentPerm = await Notifications.getPermissionsAsync();
        let finalStatus = currentPerm.status;
        if (finalStatus !== 'granted') {
          const requested = await Notifications.requestPermissionsAsync();
          finalStatus = requested.status;
        }

        if (myGen !== opGen || userIdRef.current !== activeUserId) {
          return { enabled: false, status: 'idle' };
        }

        if (finalStatus !== 'granted') {
          await writeStore(optInKey(activeUserId), '0');
          if (myGen === opGen && userIdRef.current === activeUserId) {
            safeSet(setStatus, 'denied');
            safeSet(
              setError,
              'Notifications are turned off in system settings. Enable them to receive issue alerts.'
            );
          }
          return { enabled: false, status: 'denied' };
        }

        const tokenResult = await Notifications.getExpoPushTokenAsync({
          projectId: availability.projectId,
        });
        const token = tokenResult?.data;
        if (!token) {
          throw new Error('Could not obtain a push notification token.');
        }

        if (myGen !== opGen || userIdRef.current !== activeUserId) {
          return { enabled: false, status: 'idle' };
        }

        const headers = session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined;
        await apiClient.post(
          '/notifications/push-token',
          { token, platform: Platform.OS },
          { headers }
        );

        if (myGen !== opGen || userIdRef.current !== activeUserId) {
          return { enabled: false, status: 'idle' };
        }

        tokenRef.current = token;
        await Promise.all([
          writeStore(optInKey(activeUserId), '1'),
          writeStore(tokenKey(activeUserId), token),
          writeStore(PUSH_PENDING_REMOVAL_KEY, null),
        ]);

        if (myGen === opGen && userIdRef.current === activeUserId) {
          safeSet(setStatus, 'enabled');
          safeSet(setError, null);
        }
        return { enabled: true, status: 'enabled' };
      } catch (err) {
        if (myGen === opGen && userIdRef.current === activeUserId) {
          safeSet(setStatus, 'error');
          safeSet(setError, err?.message || 'Unable to enable push notifications.');
        }
        return { enabled: false, status: 'error' };
      } finally {
        if (myGen === opGen) {
          safeSet(setBusy, false);
        }
      }
    });
  }, [apiClient, safeSet, session?.access_token]);

  const disable = useCallback(() => {
    const myGen = ++opGen;
    return enqueueOp(async () => {
      const activeUserId = userIdRef.current;
      if (!activeUserId || myGen !== opGen) {
        return { enabled: false, status: 'idle' };
      }

      safeSet(setBusy, true);
      safeSet(setError, null);

      try {
        const existingToken =
          tokenRef.current || (await readStore(tokenKey(activeUserId)));

        if (existingToken) {
          await removeTokenFromApi({
            apiClient,
            token: existingToken,
            accessToken: session?.access_token ?? null,
          });
        }

        if (myGen !== opGen || userIdRef.current !== activeUserId) {
          return { enabled: false, status: 'idle' };
        }

        tokenRef.current = null;
        await Promise.all([
          writeStore(optInKey(activeUserId), '0'),
          writeStore(tokenKey(activeUserId), null),
          writeStore(PUSH_PENDING_REMOVAL_KEY, null),
        ]);

        if (myGen === opGen && userIdRef.current === activeUserId) {
          safeSet(setStatus, 'disabled');
          safeSet(setError, null);
        }
        return { enabled: false, status: 'disabled' };
      } catch (err) {
        if (myGen === opGen && userIdRef.current === activeUserId) {
          safeSet(setStatus, 'error');
          safeSet(
            setError,
            err?.message || 'Unable to disable push notifications. Try again.'
          );
        }
        return { enabled: false, status: 'error' };
      } finally {
        if (myGen === opGen) {
          safeSet(setBusy, false);
        }
      }
    });
  }, [apiClient, safeSet, session?.access_token]);

  return {
    status,
    enabled: status === 'enabled',
    busy,
    error,
    enable,
    disable,
  };
}

export function useNotificationTapListener({ userId, workspacesLoaded, onNavigate }) {
  const pendingTapRef = useRef(null);
  const readyRef = useRef(false);
  const onNavigateRef = useRef(onNavigate);

  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  const consumeTap = useCallback((extracted) => {
    if (!extracted) return;
    if (tapDeduplicator.shouldHandle(extracted.notificationId)) {
      Notifications.clearLastNotificationResponseAsync?.().catch?.(() => {});
      onNavigateRef.current?.(extracted.route);
    }
  }, []);

  useEffect(() => {
    readyRef.current = Boolean(userId && workspacesLoaded);
    if (readyRef.current && pendingTapRef.current) {
      const pending = pendingTapRef.current;
      pendingTapRef.current = null;
      consumeTap(pending);
    }
  }, [consumeTap, userId, workspacesLoaded]);

  useEffect(() => {
    if (!userId) {
      if (lastTapUserId !== null) {
        tapDeduplicator.clear();
        lastTapUserId = null;
      }
      pendingTapRef.current = null;
      return;
    }

    if (lastTapUserId && lastTapUserId !== userId) {
      tapDeduplicator.clear();
      pendingTapRef.current = null;
    }
    lastTapUserId = userId;
  }, [userId]);

  useEffect(() => {
    let active = true;

    const handleResponse = (response) => {
      if (!active || !response) return;
      const extracted = extractPushTapRoute(response);
      if (!extracted) return;

      if (!readyRef.current) {
        pendingTapRef.current = extracted;
        return;
      }

      consumeTap(extracted);
    };

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          handleResponse(response);
        }
      })
      .catch(() => {});

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);

    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, [consumeTap]);
}
