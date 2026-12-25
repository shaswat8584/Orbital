import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';

const WorkspaceContext = createContext(null);
const EMPTY_ARRAY = Object.freeze([]);

const safeStorage = {
  getItem: (key) => {
    try {
      return typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(key)
        : null;
    } catch {
      return null;
    }
  },
  setItem: (key, val) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, val);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  },
};

function shouldForce(options) {
  if (typeof options === 'boolean') return options;
  if (options && typeof options === 'object') {
    return Boolean(options.forceRefresh || options.force);
  }
  return false;
}

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [currentWorkspace, setCurrentWorkspace] = useState(null);
  const [loading, setLoading] = useState(false);

  // Per-workspace data caches
  const [membersCache, setMembersCache] = useState({});
  const [labelsCache, setLabelsCache] = useState({});
  const [projectsCache, setProjectsCache] = useState({});
  const [teamsCache, setTeamsCache] = useState({});

  const membersCacheRef = useRef({});
  const labelsCacheRef = useRef({});
  const projectsCacheRef = useRef({});
  const teamsCacheRef = useRef({});
  const inFlightRef = useRef({});
  const requestSeqRef = useRef({});

  const fetchWorkspaces = useCallback(async () => {
    if (!user?.id) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      membersCacheRef.current = {};
      labelsCacheRef.current = {};
      projectsCacheRef.current = {};
      teamsCacheRef.current = {};
      inFlightRef.current = {};
      requestSeqRef.current = {};
      setMembersCache({});
      setLabelsCache({});
      setProjectsCache({});
      setTeamsCache({});
      return;
    }

    setLoading(true);
    try {
      const data = await api.get('/workspaces');
      const list = Array.isArray(data) ? data : data?.workspaces || data?.data || [];
      setWorkspaces(list);

      // Preserve currently selected workspace if still in list; fallback to saved ID, then first
      if (list && list.length > 0) {
        const savedWorkspaceId = safeStorage.getItem('orbital_last_workspace_id');
        setCurrentWorkspace((prev) => {
          if (prev?.id) {
            const existing = list.find((w) => w.id === prev.id);
            if (existing) return existing;
          }
          return list.find((w) => w.id === savedWorkspaceId) || list[0];
        });
      } else {
        setCurrentWorkspace(null);
      }
    } catch (err) {
      console.error('Failed to fetch workspaces:', err);
      setWorkspaces([]);
      setCurrentWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  const selectWorkspace = useCallback((workspace) => {
    setCurrentWorkspace(workspace);
    if (workspace?.id) {
      safeStorage.setItem('orbital_last_workspace_id', workspace.id);
    }
  }, []);

  const createWorkspace = useCallback(async ({ name, slug }) => {
    const data = await api.post('/workspaces', { name, slug });
    const ws = data?.workspace || data;
    const membership = data?.membership || {};
    const team = data?.team;
    const newWorkspace = {
      ...ws,
      role: membership.role || 'owner',
      membershipId: membership.id || null,
    };
    if (team?.id) {
      safeStorage.setItem(`orbital_last_team_${newWorkspace.id}`, team.id);
    }
    setWorkspaces((prev) => [newWorkspace, ...prev]);
    selectWorkspace(newWorkspace);
    return { ...newWorkspace, team };
  }, [selectWorkspace]);

  const fetchWorkspaceMembers = useCallback(async (options) => {
    const wsId =
      (options && typeof options === 'object' && options.workspaceId) ||
      currentWorkspace?.id;
    if (!wsId) return EMPTY_ARRAY;

    const force = shouldForce(options);

    if (!force && membersCacheRef.current[wsId]) {
      return membersCacheRef.current[wsId];
    }

    const flightKey = `members_${wsId}`;
    const forceKey = `${flightKey}_force`;

    if (!force && inFlightRef.current[flightKey]) {
      return inFlightRef.current[flightKey];
    }
    if (force && inFlightRef.current[forceKey]) {
      return inFlightRef.current[forceKey];
    }

    const seq = (requestSeqRef.current[flightKey] || 0) + 1;
    requestSeqRef.current[flightKey] = seq;

    const promise = (async () => {
      try {
        const res = await api.get(`/workspaces/${wsId}/members`);
        const list = Array.isArray(res) ? res : res?.members || res?.data || [];
        if (requestSeqRef.current[flightKey] === seq) {
          membersCacheRef.current[wsId] = list;
          setMembersCache((prev) => ({ ...prev, [wsId]: list }));
        }
        return list;
      } catch (err) {
        console.error('Failed to fetch workspace members:', err);
        return membersCacheRef.current[wsId] || EMPTY_ARRAY;
      } finally {
        if (inFlightRef.current[flightKey] === promise) {
          delete inFlightRef.current[flightKey];
        }
        if (inFlightRef.current[forceKey] === promise) {
          delete inFlightRef.current[forceKey];
        }
      }
    })();

    if (force) {
      inFlightRef.current[forceKey] = promise;
    }
    inFlightRef.current[flightKey] = promise;
    return promise;
  }, [currentWorkspace?.id]);

  const fetchWorkspaceLabels = useCallback(async (options) => {
    const wsId =
      (options && typeof options === 'object' && options.workspaceId) ||
      currentWorkspace?.id;
    if (!wsId) return EMPTY_ARRAY;

    const force = shouldForce(options);
    const teamId = options && typeof options === 'object' ? options.teamId : null;

    const filterLabels = (list) => {
      if (!teamId || !Array.isArray(list)) return list || EMPTY_ARRAY;
      return list.filter((l) => !l.teamId || l.teamId === teamId);
    };

    if (!force && labelsCacheRef.current[wsId]) {
      return filterLabels(labelsCacheRef.current[wsId]);
    }

    const flightKey = `labels_${wsId}`;
    const forceKey = `${flightKey}_force`;

    if (!force && inFlightRef.current[flightKey]) {
      const allLabels = await inFlightRef.current[flightKey];
      return filterLabels(allLabels);
    }
    if (force && inFlightRef.current[forceKey]) {
      const allLabels = await inFlightRef.current[forceKey];
      return filterLabels(allLabels);
    }

    const seq = (requestSeqRef.current[flightKey] || 0) + 1;
    requestSeqRef.current[flightKey] = seq;

    const promise = (async () => {
      try {
        const res = await api.get(`/workspaces/${wsId}/labels`);
        const list = Array.isArray(res) ? res : res?.labels || res?.data || [];
        if (requestSeqRef.current[flightKey] === seq) {
          labelsCacheRef.current[wsId] = list;
          setLabelsCache((prev) => ({ ...prev, [wsId]: list }));
        }
        return list;
      } catch (err) {
        console.error('Failed to fetch workspace labels:', err);
        return labelsCacheRef.current[wsId] || EMPTY_ARRAY;
      } finally {
        if (inFlightRef.current[flightKey] === promise) {
          delete inFlightRef.current[flightKey];
        }
        if (inFlightRef.current[forceKey] === promise) {
          delete inFlightRef.current[forceKey];
        }
      }
    })();

    if (force) {
      inFlightRef.current[forceKey] = promise;
    }
    inFlightRef.current[flightKey] = promise;

    const allLabels = await promise;
    return filterLabels(allLabels);
  }, [currentWorkspace?.id]);

  const fetchWorkspaceProjects = useCallback(async (options) => {
    const wsId =
      (options && typeof options === 'object' && options.workspaceId) ||
      currentWorkspace?.id;
    if (!wsId) return EMPTY_ARRAY;

    const force = shouldForce(options);
    const teamId = options && typeof options === 'object' ? options.teamId : null;

    const filterProjects = (list) => {
      if (!teamId || !Array.isArray(list)) return list || EMPTY_ARRAY;
      return list.filter((p) => {
        const pTeamId = p.teamId?.id || p.teamId?._id || p.teamId || p.team?.id;
        return !pTeamId || pTeamId === teamId;
      });
    };

    if (!force && projectsCacheRef.current[wsId]) {
      return filterProjects(projectsCacheRef.current[wsId]);
    }

    const flightKey = `projects_${wsId}`;
    const forceKey = `${flightKey}_force`;

    if (!force && inFlightRef.current[flightKey]) {
      const allProjects = await inFlightRef.current[flightKey];
      return filterProjects(allProjects);
    }
    if (force && inFlightRef.current[forceKey]) {
      const allProjects = await inFlightRef.current[forceKey];
      return filterProjects(allProjects);
    }

    const seq = (requestSeqRef.current[flightKey] || 0) + 1;
    requestSeqRef.current[flightKey] = seq;

    const promise = (async () => {
      try {
        const res = await api.get(`/workspaces/${wsId}/projects`);
        const list = Array.isArray(res) ? res : res?.projects || res?.data || [];
        if (requestSeqRef.current[flightKey] === seq) {
          projectsCacheRef.current[wsId] = list;
          setProjectsCache((prev) => ({ ...prev, [wsId]: list }));
        }
        return list;
      } catch (err) {
        console.error('Failed to fetch workspace projects:', err);
        return projectsCacheRef.current[wsId] || EMPTY_ARRAY;
      } finally {
        if (inFlightRef.current[flightKey] === promise) {
          delete inFlightRef.current[flightKey];
        }
        if (inFlightRef.current[forceKey] === promise) {
          delete inFlightRef.current[forceKey];
        }
      }
    })();

    if (force) {
      inFlightRef.current[forceKey] = promise;
    }
    inFlightRef.current[flightKey] = promise;

    const allProjects = await promise;
    return filterProjects(allProjects);
  }, [currentWorkspace?.id]);

  const fetchWorkspaceTeams = useCallback(async (options) => {
    const wsId =
      (options && typeof options === 'object' && options.workspaceId) ||
      currentWorkspace?.id;
    if (!wsId) return EMPTY_ARRAY;

    const force = shouldForce(options);

    if (!force && teamsCacheRef.current[wsId]) {
      return teamsCacheRef.current[wsId];
    }

    const flightKey = `teams_${wsId}`;
    const forceKey = `${flightKey}_force`;

    if (!force && inFlightRef.current[flightKey]) {
      return inFlightRef.current[flightKey];
    }
    if (force && inFlightRef.current[forceKey]) {
      return inFlightRef.current[forceKey];
    }

    const seq = (requestSeqRef.current[flightKey] || 0) + 1;
    requestSeqRef.current[flightKey] = seq;

    const promise = (async () => {
      try {
        const res = await api.get(`/workspaces/${wsId}/teams`);
        const list = Array.isArray(res) ? res : res?.teams || res?.data || [];
        if (requestSeqRef.current[flightKey] === seq) {
          teamsCacheRef.current[wsId] = list;
          setTeamsCache((prev) => ({ ...prev, [wsId]: list }));
        }
        return list;
      } catch (err) {
        console.error('Failed to fetch workspace teams:', err);
        return teamsCacheRef.current[wsId] || EMPTY_ARRAY;
      } finally {
        if (inFlightRef.current[flightKey] === promise) {
          delete inFlightRef.current[flightKey];
        }
        if (inFlightRef.current[forceKey] === promise) {
          delete inFlightRef.current[forceKey];
        }
      }
    })();

    if (force) {
      inFlightRef.current[forceKey] = promise;
    }
    inFlightRef.current[flightKey] = promise;
    return promise;
  }, [currentWorkspace?.id]);

  const invalidateWorkspaceMembers = useCallback((wsId = currentWorkspace?.id) => {
    if (wsId) {
      delete membersCacheRef.current[wsId];
      setMembersCache((prev) => {
        const next = { ...prev };
        delete next[wsId];
        return next;
      });
    }
  }, [currentWorkspace?.id]);

  const invalidateWorkspaceLabels = useCallback((wsId = currentWorkspace?.id) => {
    if (wsId) {
      delete labelsCacheRef.current[wsId];
      setLabelsCache((prev) => {
        const next = { ...prev };
        delete next[wsId];
        return next;
      });
    }
  }, [currentWorkspace?.id]);

  const invalidateWorkspaceProjects = useCallback((wsId = currentWorkspace?.id) => {
    if (wsId) {
      delete projectsCacheRef.current[wsId];
      setProjectsCache((prev) => {
        const next = { ...prev };
        delete next[wsId];
        return next;
      });
    }
  }, [currentWorkspace?.id]);

  const invalidateWorkspaceTeams = useCallback((wsId = currentWorkspace?.id) => {
    if (wsId) {
      delete teamsCacheRef.current[wsId];
      setTeamsCache((prev) => {
        const next = { ...prev };
        delete next[wsId];
        return next;
      });
    }
  }, [currentWorkspace?.id]);

  const invalidateWorkspaceData = useCallback((wsId = currentWorkspace?.id) => {
    invalidateWorkspaceMembers(wsId);
    invalidateWorkspaceLabels(wsId);
    invalidateWorkspaceProjects(wsId);
    invalidateWorkspaceTeams(wsId);
  }, [
    currentWorkspace?.id,
    invalidateWorkspaceMembers,
    invalidateWorkspaceLabels,
    invalidateWorkspaceProjects,
    invalidateWorkspaceTeams,
  ]);

  // Eagerly prefetch static workspace data whenever active workspace changes
  useEffect(() => {
    if (currentWorkspace?.id) {
      fetchWorkspaceMembers();
      fetchWorkspaceLabels();
      fetchWorkspaceProjects();
      fetchWorkspaceTeams();
    }
  }, [
    currentWorkspace?.id,
    fetchWorkspaceMembers,
    fetchWorkspaceLabels,
    fetchWorkspaceProjects,
    fetchWorkspaceTeams,
  ]);

  const currentWsId = currentWorkspace?.id;
  const workspaceMembers = (currentWsId && membersCache[currentWsId]) || EMPTY_ARRAY;
  const workspaceLabels = (currentWsId && labelsCache[currentWsId]) || EMPTY_ARRAY;
  const workspaceProjects = (currentWsId && projectsCache[currentWsId]) || EMPTY_ARRAY;
  const workspaceTeams = (currentWsId && teamsCache[currentWsId]) || EMPTY_ARRAY;

  const value = useMemo(
    () => ({
      workspaces,
      currentWorkspace,
      loading,
      selectWorkspace,
      createWorkspace,
      fetchWorkspaces,
      workspaceMembers,
      workspaceLabels,
      workspaceProjects,
      workspaceTeams,
      fetchWorkspaceMembers,
      fetchWorkspaceLabels,
      fetchWorkspaceProjects,
      fetchWorkspaceTeams,
      invalidateWorkspaceMembers,
      invalidateWorkspaceLabels,
      invalidateWorkspaceProjects,
      invalidateWorkspaceTeams,
      invalidateWorkspaceData,
    }),
    [
      workspaces,
      currentWorkspace,
      loading,
      selectWorkspace,
      createWorkspace,
      fetchWorkspaces,
      workspaceMembers,
      workspaceLabels,
      workspaceProjects,
      workspaceTeams,
      fetchWorkspaceMembers,
      fetchWorkspaceLabels,
      fetchWorkspaceProjects,
      fetchWorkspaceTeams,
      invalidateWorkspaceMembers,
      invalidateWorkspaceLabels,
      invalidateWorkspaceProjects,
      invalidateWorkspaceTeams,
      invalidateWorkspaceData,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}
