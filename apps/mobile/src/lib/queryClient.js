import { useEffect } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, focusManager } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';

export const ISSUES_STALE_TIME = 30_000;
export const METADATA_STALE_TIME = 5 * 60 * 1000;
export const QUERY_CACHE_GC_TIME = 24 * 60 * 60 * 1000;
export const QUERY_CACHE_KEY = 'orbital.queryCache.v1';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: ISSUES_STALE_TIME,
      gcTime: QUERY_CACHE_GC_TIME,
      retry: 1,
    },
  },
});

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: QUERY_CACHE_KEY,
});

export const queryKeys = {
  issuesRoot: (workspaceId) => ['issues', workspaceId ?? null],
  issues: (workspaceId, filters = {}) => [
    'issues',
    workspaceId ?? null,
    {
      scope: filters.scope ?? 'my',
      teamId: filters.teamId ?? null,
      status: filters.status ?? null,
      priority: filters.priority ?? null,
      q: filters.q ?? '',
    },
  ],
  teams: (workspaceId) => ['teams', workspaceId ?? null],
  members: (workspaceId) => ['members', workspaceId ?? null],
  labels: (workspaceId) => ['labels', workspaceId ?? null],
  projects: (workspaceId) => ['projects', workspaceId ?? null],
};

export async function clearQueryCache() {
  queryClient.clear();
  try {
    await AsyncStorage.removeItem(QUERY_CACHE_KEY);
  } catch {
    // Best-effort cleanup; never block sign-out.
  }
}

export function useAppStateFocusManager() {
  useEffect(() => {
    focusManager.setFocused(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (status) => {
      focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);
}
