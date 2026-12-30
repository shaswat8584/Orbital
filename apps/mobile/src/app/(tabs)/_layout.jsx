import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Bell, CircleDot, Home, Search, Settings } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { NotchTabBar } from '../../components/NotchTabBar.jsx';
import { useTheme } from '../../lib/theme.js';

const InboxBadgeContext = createContext(null);

export function useInboxBadge() {
  const ctx = useContext(InboxBadgeContext);
  if (!ctx) {
    throw new Error('useInboxBadge must be used inside TabsLayout');
  }
  return ctx;
}

function parseUnreadCount(envelope) {
  const raw =
    envelope?.unreadCount ??
    envelope?.pagination?.total ??
    envelope?.meta?.unreadCount;
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) {
    return Math.floor(num);
  }
  return 0;
}

function AuthenticatedTabs() {
  const { apiClient } = useAuth();
  const { workspaceId } = useWorkspace();
  const { colors, isSky, isRetro, fonts } = useTheme();

  const [unreadCount, setUnreadCount] = useState(0);
  const badgeGenRef = useRef(0);
  const workspaceIdRef = useRef(workspaceId);

  useEffect(() => {
    workspaceIdRef.current = workspaceId;
  }, [workspaceId]);

  const refreshUnreadCount = useCallback(
    async (targetWorkspaceId) => {
      const wsId = targetWorkspaceId ?? workspaceIdRef.current;
      const gen = (badgeGenRef.current += 1);
      if (!wsId) {
        setUnreadCount(0);
        return;
      }

      try {
        const envelope = await apiClient.requestEnvelope(
          `/workspaces/${encodeURIComponent(wsId)}/notifications?unreadOnly=true&page=1&limit=1`
        );
        if (gen !== badgeGenRef.current || wsId !== workspaceIdRef.current) return;
        setUnreadCount(parseUnreadCount(envelope));
      } catch {
        // Keep last known badge count on transient polling errors.
      }
    },
    [apiClient]
  );

  useEffect(() => {
    badgeGenRef.current += 1;
    setUnreadCount(0);
    if (workspaceId) {
      refreshUnreadCount(workspaceId);
    }
    return () => {
      badgeGenRef.current += 1;
    };
  }, [refreshUnreadCount, workspaceId]);

  const badgeValue = useMemo(
    () => ({
      unreadCount,
      setUnreadCount,
      refreshUnreadCount,
    }),
    [unreadCount, refreshUnreadCount]
  );

  const badgeLabel =
    unreadCount > 0 ? (unreadCount > 99 ? '99+' : unreadCount) : undefined;

  return (
    <InboxBadgeContext.Provider value={badgeValue}>
      <Tabs
        initialRouteName="home"
        tabBar={(props) => <NotchTabBar {...props} />}
        screenOptions={{
          headerStyle: {
            backgroundColor: isRetro
              ? colors.headerBg
              : isSky
                ? colors.background
                : colors.surface,
            borderBottomColor: isRetro ? colors.ink : 'transparent',
            borderBottomWidth: isRetro ? 2 : 0,
          },
          headerTintColor: colors.textPrimary,
          headerTitleStyle: {
            fontSize: isRetro ? 20 : isSky ? 18 : 16,
            fontWeight: isRetro ? '400' : isSky ? '700' : '600',
            fontFamily: fonts.heading,
            letterSpacing: isSky ? -0.3 : 0,
          },
          headerShadowVisible: false,
          sceneStyle: {
            backgroundColor: colors.background,
            paddingBottom: 72,
          },
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => (
              <Home color={color} size={Math.min(size, 18)} strokeWidth={1.75} />
            ),
          }}
        />
        <Tabs.Screen
          name="index"
          options={{
            title: 'Issues',
            tabBarIcon: ({ color, size }) => (
              <CircleDot color={color} size={Math.min(size, 18)} strokeWidth={1.75} />
            ),
          }}
        />
        <Tabs.Screen
          name="inbox"
          options={{
            title: 'Inbox',
            tabBarBadge: badgeLabel,
            tabBarBadgeStyle: {
              backgroundColor: isRetro || isSky ? colors.accentFill : colors.accent,
              color: colors.onAccent,
              fontSize: 11,
              fontWeight: '600',
              minWidth: 18,
              height: 18,
              lineHeight: 16,
              borderColor: isRetro ? colors.ink : 'transparent',
              borderWidth: isRetro ? 1 : 0,
            },
            tabBarIcon: ({ color, size }) => (
              <Bell color={color} size={Math.min(size, 18)} strokeWidth={1.75} />
            ),
          }}
        />
        <Tabs.Screen
          name="search"
          options={{
            title: 'Search',
            tabBarIcon: ({ color, size }) => (
              <Search color={color} size={Math.min(size, 18)} strokeWidth={1.75} />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color, size }) => (
              <Settings color={color} size={Math.min(size, 18)} strokeWidth={1.75} />
            ),
          }}
        />
      </Tabs>
    </InboxBadgeContext.Provider>
  );
}

export default function TabsLayout() {
  const { session, user, bootstrapping, signingOut, signOutError } = useAuth();

  if (bootstrapping || signingOut || signOutError) {
    return null;
  }

  if (!session || !user) {
    return <Redirect href="/login" />;
  }

  return <AuthenticatedTabs />;
}
