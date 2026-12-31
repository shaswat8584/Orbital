import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from './AuthContext.jsx';
import { createWorkspaceSequence } from '../lib/workspaceSequence.js';
import { idOf } from '../lib/issues.js';
import { METADATA_STALE_TIME, queryClient, queryKeys } from '../lib/queryClient.js';

const WorkspaceContext = createContext(null);

const EMPTY_ERRORS = {
  workspaces: null,
  teams: null,
  members: null,
  labels: null,
  projects: null,
};

const WORKSPACE_RESOURCES = ['teams', 'members', 'labels', 'projects'];
const PROJECTS_PAGE_LIMIT = 100;

function workspacePreferenceKey(userId) {
  return `orbital.activeWorkspace.${userId}`;
}

async function readSavedWorkspaceId(userId) {
  if (!userId) return null;
  try {
    return await SecureStore.getItemAsync(workspacePreferenceKey(userId));
  } catch {
    return null;
  }
}

async function writeSavedWorkspaceId(userId, workspaceId) {
  if (!userId) return;
  try {
    const key = workspacePreferenceKey(userId);
    if (workspaceId) {
      await SecureStore.setItemAsync(key, workspaceId);
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // Ignore preference persistence errors so workspace switching still succeeds.
  }
}

export function WorkspaceProvider({ children }) {
  const { user, session, apiClient } = useAuth();
  const userId = idOf(user);

  const sequenceRef = useRef(null);
  if (!sequenceRef.current) {
    sequenceRef.current = createWorkspaceSequence(WORKSPACE_RESOURCES);
  }

  const workspaceLoadIdRef = useRef(0);
  const workspaceIdRef = useRef(null);
  const loadedWorkspaceIdRef = useRef(null);

  const [workspaces, setWorkspaces] = useState([]);
  const [workspaceId, setWorkspaceId] = useState(null);
  const [teams, setTeams] = useState([]);
  const [members, setMembers] = useState([]);
  const [labels, setLabels] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [workspacesLoaded, setWorkspacesLoaded] = useState(false);
  const [teamsReady, setTeamsReady] = useState(false);
  const [fetchError, setFetchError] = useState(EMPTY_ERRORS);

  const setResourceError = useCallback((resource, message) => {
    setFetchError((prev) => {
      if (prev[resource] === message) return prev;
      return { ...prev, [resource]: message };
    });
  }, []);

  const clearWorkspaceData = useCallback(() => {
    setTeams([]);
    setMembers([]);
    setLabels([]);
    setProjects([]);
    setTeamsReady(false);
    setFetchError((prev) => ({
      ...prev,
      teams: null,
      members: null,
      labels: null,
      projects: null,
    }));
  }, []);

  const loadTeams = useCallback(
    async (targetWorkspaceId) => {
      const seq = sequenceRef.current;
      const handle = seq.beginResource('teams');
      setResourceError('teams', null);
      setTeamsReady(false);

      try {
        const data = await queryClient.fetchQuery({
          queryKey: queryKeys.teams(targetWorkspaceId),
          queryFn: async () => {
            const result = await apiClient.get(`/workspaces/${targetWorkspaceId}/teams`);
            return Array.isArray(result) ? result : [];
          },
          staleTime: METADATA_STALE_TIME,
        });
        if (!seq.isCurrent('teams', handle)) return;
        setTeams(Array.isArray(data) ? data : []);
        setTeamsReady(true);
      } catch (err) {
        if (!seq.isCurrent('teams', handle)) return;
        setTeamsReady(false);
        setResourceError('teams', err?.message || 'Unable to load teams.');
      }
    },
    [apiClient, setResourceError]
  );

  const loadMembers = useCallback(
    async (targetWorkspaceId) => {
      const seq = sequenceRef.current;
      const handle = seq.beginResource('members');
      setResourceError('members', null);

      try {
        const data = await queryClient.fetchQuery({
          queryKey: queryKeys.members(targetWorkspaceId),
          queryFn: async () => {
            const result = await apiClient.get(`/workspaces/${targetWorkspaceId}/members`);
            return Array.isArray(result) ? result : [];
          },
          staleTime: METADATA_STALE_TIME,
        });
        if (!seq.isCurrent('members', handle)) return;
        setMembers(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!seq.isCurrent('members', handle)) return;
        setResourceError('members', err?.message || 'Unable to load members.');
      }
    },
    [apiClient, setResourceError]
  );

  const loadLabels = useCallback(
    async (targetWorkspaceId) => {
      const seq = sequenceRef.current;
      const handle = seq.beginResource('labels');
      setResourceError('labels', null);

      try {
        const data = await queryClient.fetchQuery({
          queryKey: queryKeys.labels(targetWorkspaceId),
          queryFn: async () => {
            const result = await apiClient.get(`/workspaces/${targetWorkspaceId}/labels`);
            return Array.isArray(result) ? result : [];
          },
          staleTime: METADATA_STALE_TIME,
        });
        if (!seq.isCurrent('labels', handle)) return;
        setLabels(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!seq.isCurrent('labels', handle)) return;
        setResourceError('labels', err?.message || 'Unable to load labels.');
      }
    },
    [apiClient, setResourceError]
  );

  const loadProjects = useCallback(
    async (targetWorkspaceId) => {
      const seq = sequenceRef.current;
      const handle = seq.beginResource('projects');
      setResourceError('projects', null);

      try {
        const allProjects = await queryClient.fetchQuery({
          queryKey: queryKeys.projects(targetWorkspaceId),
          queryFn: async () => {
            const collected = [];
            let page = 1;
            let totalPages = 1;

            while (page <= totalPages) {
              const envelope = await apiClient.requestEnvelope(
                `/workspaces/${targetWorkspaceId}/projects?page=${page}&limit=${PROJECTS_PAGE_LIMIT}`
              );
              const items = Array.isArray(envelope?.data) ? envelope.data : [];
              collected.push(...items);

              const reportedTotalPages = Number(envelope?.pagination?.totalPages);
              totalPages =
                Number.isFinite(reportedTotalPages) && reportedTotalPages >= 1
                  ? reportedTotalPages
                  : 1;
              page += 1;
            }

            return collected;
          },
          staleTime: METADATA_STALE_TIME,
        });

        if (!seq.isCurrent('projects', handle)) return;
        setProjects(Array.isArray(allProjects) ? allProjects : []);
      } catch (err) {
        if (!seq.isCurrent('projects', handle)) return;
        setResourceError('projects', err?.message || 'Unable to load projects.');
      }
    },
    [apiClient, setResourceError]
  );

  const loadAllWorkspaceResources = useCallback(
    (targetWorkspaceId) => {
      if (!targetWorkspaceId) return;
      loadTeams(targetWorkspaceId);
      loadMembers(targetWorkspaceId);
      loadLabels(targetWorkspaceId);
      loadProjects(targetWorkspaceId);
    },
    [loadTeams, loadMembers, loadLabels, loadProjects]
  );

  const persistWorkspacePreference = useCallback(
    (nextWorkspaceId) => {
      if (!userId) return;
      sequenceRef.current.serializeWrite(() => writeSavedWorkspaceId(userId, nextWorkspaceId));
    },
    [userId]
  );

  const switchWorkspace = useCallback(
    (nextWorkspaceId) => {
      const normalizedId = idOf(nextWorkspaceId);
      if (!normalizedId) return;

      sequenceRef.current.switchWorkspace();
      workspaceIdRef.current = normalizedId;
      loadedWorkspaceIdRef.current = normalizedId;
      setWorkspaceId(normalizedId);
      clearWorkspaceData();
      persistWorkspacePreference(normalizedId);
      loadAllWorkspaceResources(normalizedId);
    },
    [clearWorkspaceData, loadAllWorkspaceResources, persistWorkspacePreference]
  );

  const loadWorkspaces = useCallback(async () => {
    if (!session || !userId) {
      workspaceLoadIdRef.current += 1;
      sequenceRef.current.invalidateAll();
      workspaceIdRef.current = null;
      loadedWorkspaceIdRef.current = null;
      setWorkspaces([]);
      setWorkspaceId(null);
      setLoadingWorkspaces(false);
      setWorkspacesLoaded(false);
      setTeams([]);
      setMembers([]);
      setLabels([]);
      setProjects([]);
      setTeamsReady(false);
      setFetchError(EMPTY_ERRORS);
      return;
    }

    const requestId = (workspaceLoadIdRef.current += 1);
    setLoadingWorkspaces(true);
    setResourceError('workspaces', null);

    try {
      const [list, savedId] = await Promise.all([
        apiClient.get('/workspaces'),
        readSavedWorkspaceId(userId),
      ]);
      if (requestId !== workspaceLoadIdRef.current) return;

      const items = Array.isArray(list) ? list : [];
      setWorkspaces(items);
      setWorkspacesLoaded(true);

      if (items.length === 0) {
        sequenceRef.current.switchWorkspace();
        workspaceIdRef.current = null;
        loadedWorkspaceIdRef.current = null;
        setWorkspaceId(null);
        clearWorkspaceData();
        persistWorkspacePreference(null);
        return;
      }

      const liveId = workspaceIdRef.current;
      const liveMatched = liveId ? items.find((item) => idOf(item) === liveId) : null;
      const savedMatched = savedId ? items.find((item) => idOf(item) === savedId) : null;
      const nextWorkspaceId = idOf(liveMatched || savedMatched || items[0]);
      const workspaceChanged = nextWorkspaceId !== liveId;
      const shouldLoadResources =
        workspaceChanged || loadedWorkspaceIdRef.current !== nextWorkspaceId;

      if (workspaceChanged) {
        sequenceRef.current.switchWorkspace();
        workspaceIdRef.current = nextWorkspaceId;
        setWorkspaceId(nextWorkspaceId);
        clearWorkspaceData();
      }

      if (nextWorkspaceId && nextWorkspaceId !== savedId) {
        persistWorkspacePreference(nextWorkspaceId);
      }

      if (shouldLoadResources) {
        loadedWorkspaceIdRef.current = nextWorkspaceId;
        loadAllWorkspaceResources(nextWorkspaceId);
      }
    } catch (err) {
      if (requestId !== workspaceLoadIdRef.current) return;
      setResourceError('workspaces', err?.message || 'Unable to load workspaces.');
    } finally {
      if (requestId === workspaceLoadIdRef.current) {
        setLoadingWorkspaces(false);
      }
    }
  }, [
    apiClient,
    clearWorkspaceData,
    loadAllWorkspaceResources,
    persistWorkspacePreference,
    session,
    setResourceError,
    userId,
  ]);

  useEffect(() => {
    const seq = sequenceRef.current;
    loadWorkspaces();
    return () => {
      workspaceLoadIdRef.current += 1;
      loadedWorkspaceIdRef.current = null;
      seq.invalidateAll();
    };
  }, [loadWorkspaces]);

  const retry = useCallback(
    (resource) => {
      if (resource === 'workspaces') {
        loadWorkspaces();
        return;
      }

      const activeId = workspaceIdRef.current;
      if (!activeId) return;

      if (!resource) {
        WORKSPACE_RESOURCES.forEach((key) => {
          queryClient.invalidateQueries({ queryKey: queryKeys[key](activeId), refetchType: 'none' });
        });
        loadAllWorkspaceResources(activeId);
        return;
      }

      if (resource === 'teams') {
        queryClient.invalidateQueries({ queryKey: queryKeys.teams(activeId), refetchType: 'none' });
        loadTeams(activeId);
      } else if (resource === 'members') {
        queryClient.invalidateQueries({ queryKey: queryKeys.members(activeId), refetchType: 'none' });
        loadMembers(activeId);
      } else if (resource === 'labels') {
        queryClient.invalidateQueries({ queryKey: queryKeys.labels(activeId), refetchType: 'none' });
        loadLabels(activeId);
      } else if (resource === 'projects') {
        queryClient.invalidateQueries({ queryKey: queryKeys.projects(activeId), refetchType: 'none' });
        loadProjects(activeId);
      }
    },
    [loadAllWorkspaceResources, loadLabels, loadMembers, loadProjects, loadTeams, loadWorkspaces]
  );

  const workspace = useMemo(
    () => workspaces.find((item) => idOf(item) === workspaceId) || null,
    [workspaceId, workspaces]
  );

  const value = useMemo(
    () => ({
      workspaces,
      workspaceId,
      workspace,
      teams,
      members,
      labels,
      projects,
      loadingWorkspaces,
      workspacesLoaded,
      teamsReady,
      fetchError,
      retry,
      switchWorkspace,
    }),
    [
      workspaces,
      workspaceId,
      workspace,
      teams,
      members,
      labels,
      projects,
      loadingWorkspaces,
      workspacesLoaded,
      teamsReady,
      fetchError,
      retry,
      switchWorkspace,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
