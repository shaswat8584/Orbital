import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { useFonts } from 'expo-font';
import { PixelifySans_400Regular } from '@expo-google-fonts/pixelify-sans/400Regular';
import { PixelifySans_500Medium } from '@expo-google-fonts/pixelify-sans/500Medium';
import { PixelifySans_600SemiBold } from '@expo-google-fonts/pixelify-sans/600SemiBold';
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ThemedSplash } from '../components/ThemedSplash.jsx';
import { AuthProvider, useAuth } from '../context/AuthContext.jsx';
import { WorkspaceProvider, useWorkspace } from '../context/WorkspaceContext.jsx';
import { useNotificationTapListener, usePushLogoutCleanup } from '../lib/pushNotifications.js';
import {
  QUERY_CACHE_GC_TIME,
  asyncStoragePersister,
  queryClient,
  useAppStateFocusManager,
} from '../lib/queryClient.js';
import {
  ThemeProvider,
  minTouchTarget,
  normalizeThemeMode,
  radii,
  spacing,
  useTheme,
} from '../lib/theme.js';

const LAST_THEME_KEY = 'orbital.lastTheme';
const PERSIST_OPTIONS = {
  persister: asyncStoragePersister,
  maxAge: QUERY_CACHE_GC_TIME,
};

function AuthStack() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
    </Stack>
  );
}

function AppStack() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { workspacesLoaded } = useWorkspace();
  const router = useRouter();

  const handleNotificationNavigate = useCallback(
    (route) => {
      if (route) {
        router.push(route);
      }
    },
    [router]
  );

  usePushLogoutCleanup();

  useNotificationTapListener({
    userId: user?.id ?? null,
    workspacesLoaded,
    onNavigate: handleNotificationNavigate,
  });

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="overview" />
      <Stack.Screen name="issues/new" />
      <Stack.Screen name="issues/[id]" />
      <Stack.Screen name="workspaces/new" />
      <Stack.Screen name="workspaces/settings" />
      <Stack.Screen name="teams/index" />
      <Stack.Screen name="teams/[id]" />
      <Stack.Screen name="projects/index" />
      <Stack.Screen name="projects/[id]" />
      <Stack.Screen name="labels/index" />
      <Stack.Screen name="integrations/github" />
      <Stack.Screen name="integrations/api-keys" />
      <Stack.Screen name="account/delete" />
    </Stack>
  );
}

function RootNavigator() {
  const { colors, resolvedScheme } = useTheme();
  const {
    session,
    user,
    bootstrapping,
    profileLoading,
    profileError,
    profileUnauthorized,
    signingOut,
    signOutError,
    configError,
    retryProfile,
    signOut,
  } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const inAuthGroup = segments[0] === 'login' || segments[0] === 'register';

  useEffect(() => {
    if (bootstrapping || signingOut) return;

    if (!session && !inAuthGroup) {
      router.replace('/login');
    } else if (session && user && inAuthGroup) {
      router.replace('/(tabs)/home');
    }
  }, [bootstrapping, inAuthGroup, router, session, signingOut, user]);

  const statusBar = <StatusBar style={resolvedScheme === 'light' ? 'dark' : 'light'} />;

  if (bootstrapping) {
    return (
      <>
        {statusBar}
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={[styles.mutedText, { color: colors.textSecondary }]}>Loading session</Text>
        </View>
      </>
    );
  }

  if (signOutError) {
    return (
      <>
        {statusBar}
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Sign out failed</Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{signOutError}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={signOut}
              style={[styles.primaryButton, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.primaryButtonText, { color: colors.onAccent }]}>Retry sign out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }

  if (signingOut) {
    return (
      <>
        {statusBar}
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={[styles.mutedText, { color: colors.textSecondary }]}>Signing out</Text>
        </View>
      </>
    );
  }

  if (session && !user && configError) {
    return (
      <>
        {statusBar}
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Configuration required</Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{configError}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={signOut}
              style={[
                styles.secondaryButton,
                { backgroundColor: colors.surfaceHover, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>Sign out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }

  // Never fall through to tabs while a session lacks a verified Orbital profile.
  if (session && !user) {
    return (
      <>
        {statusBar}
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          {profileLoading || !profileError ? (
            <>
              <ActivityIndicator color={colors.accent} size="small" />
              <Text style={[styles.mutedText, { color: colors.textSecondary }]}>
                Loading Orbital profile
              </Text>
            </>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                {profileUnauthorized ? 'Session expired' : 'Unable to load profile'}
              </Text>
              <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{profileError}</Text>
              <View style={styles.actions}>
                {!profileUnauthorized ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={retryProfile}
                    style={[styles.primaryButton, { backgroundColor: colors.accent }]}
                  >
                    <Text style={[styles.primaryButtonText, { color: colors.onAccent }]}>Retry</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={signOut}
                  style={
                    profileUnauthorized
                      ? [styles.primaryButton, { backgroundColor: colors.accent }]
                      : [
                        styles.secondaryButton,
                        { backgroundColor: colors.surfaceHover, borderColor: colors.border },
                      ]
                  }
                >
                  <Text
                    style={
                      profileUnauthorized
                        ? [styles.primaryButtonText, { color: colors.onAccent }]
                        : [styles.secondaryButtonText, { color: colors.textPrimary }]
                    }
                  >
                    {profileUnauthorized ? 'Sign in again' : 'Sign out'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </>
    );
  }

  // Key by user.id so token refreshes preserve workspace state while account switches discard it.
  if (session && user?.id) {
    return (
      <>
        {statusBar}
        <WorkspaceProvider key={user.id}>
          <AppStack />
        </WorkspaceProvider>
      </>
    );
  }

  return (
    <>
      {statusBar}
      <AuthStack />
    </>
  );
}

function ThemedRoot({ fontsReady }) {
  const { user, bootstrapping } = useAuth();
  const [savedTheme, setSavedTheme] = useState(() => {
    try {
      const stored = SecureStore.getItem(LAST_THEME_KEY);
      return stored ? normalizeThemeMode(stored) : 'dark';
    } catch {
      return 'dark';
    }
  });

  const userTheme = user?.preferences?.theme;

  useEffect(() => {
    if (!userTheme) return;
    const normalized = normalizeThemeMode(userTheme);
    setSavedTheme(normalized);
    SecureStore.setItemAsync(LAST_THEME_KEY, normalized).catch(() => {});
  }, [userTheme]);

  const [minSplashDone, setMinSplashDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinSplashDone(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  const splashReady = fontsReady && !bootstrapping && minSplashDone;

  return (
    <ThemeProvider mode={userTheme ?? savedTheme}>
      <View style={styles.root}>
        {fontsReady ? <RootNavigator /> : null}
        <ThemedSplash ready={splashReady} />
      </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useAppStateFocusManager();

  const [fontsLoaded, fontError] = useFonts({
    PixelifySans_400Regular,
    PixelifySans_500Medium,
    PixelifySans_600SemiBold,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={PERSIST_OPTIONS}>
        <AuthProvider>
          <ThemedRoot fontsReady={fontsReady} />
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  mutedText: {
    fontSize: 14,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryButton: {
    flex: 1,
    minHeight: minTouchTarget,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  secondaryButton: {
    flex: 1,
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
