import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

const TeamContext = createContext(null);

export function TeamProvider({ children }) {
  const { currentWorkspace, fetchWorkspaceTeams, invalidateWorkspaceTeams } = useWorkspace() || {};
  const [teams, setTeams] = useState([]);
  const [currentTeam, setCurrentTeam] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = useState(null);
  const [error, setError] = useState(null);
  const requestIdRef = useRef(0);
  const loadedWorkspaceIdRef = useRef(null);

  const fetchTeams = useCallback(async (options) => {
    const requestId = ++requestIdRef.current;
    const targetWorkspaceId = currentWorkspace?.id || null;

    if (!targetWorkspaceId) {
      setTeams([]);
      setCurrentTeam(null);
      setLoadedWorkspaceId(null);
      loadedWorkspaceIdRef.current = null;
      setError(null);
      setLoading(false);
      return;
    }

    // Clear stale teams immediately when switching to a different workspace,
    // while keeping cached teams visible during same-workspace refresh.
    if (loadedWorkspaceIdRef.current !== targetWorkspaceId) {
      setTeams([]);
      setCurrentTeam(null);
    }

    setLoading(true);
    setError(null);
    try {
      let list;
      if (fetchWorkspaceTeams) {
        list = await fetchWorkspaceTeams({ ...options, throwOnError: true });
      } else {
        const data = await api.get(`/workspaces/${targetWorkspaceId}/teams`);
        list = Array.isArray(data) ? data : data?.teams || data?.data || [];
      }
      if (requestId !== requestIdRef.current) return;

      const resolved = Array.isArray(list) ? list : [];
      setTeams(resolved);
      setLoadedWorkspaceId(targetWorkspaceId);
      loadedWorkspaceIdRef.current = targetWorkspaceId;

      // Retain or select first team
      if (resolved.length > 0) {
        let lastTeamId = null;
        try {
          lastTeamId = typeof window !== 'undefined' && window.localStorage
            ? window.localStorage.getItem(`orbital_last_team_${targetWorkspaceId}`)
            : null;
        } catch {
          // Ignore
        }
        const matched = resolved.find((t) => t.id === lastTeamId) || resolved[0];
        setCurrentTeam((prev) => {
          if (prev?.id) {
            const existing = resolved.find((t) => t.id === prev.id);
            if (existing) return existing;
          }
          return matched;
        });
      } else {
        setCurrentTeam(null);
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error('Failed to fetch teams:', err);
      setError(err?.message || 'Failed to load teams.');
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentWorkspace?.id, fetchWorkspaceTeams]);

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  const selectTeam = useCallback((team) => {
    setCurrentTeam(team);
    if (team?.id && currentWorkspace?.id) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(`orbital_last_team_${currentWorkspace.id}`, team.id);
        }
      } catch {
        // Ignore
      }
    }
  }, [currentWorkspace?.id]);

  const createTeam = useCallback(async ({ name, key, description }) => {
    const data = await api.post(`/workspaces/${currentWorkspace.id}/teams`, {
      name,
      key,
      description,
    });
    const newTeam = data?.team ? { ...data.team, userRole: data.membership?.role } : data;
    if (newTeam) {
      setTeams((prev) => [...prev, newTeam]);
      invalidateWorkspaceTeams?.();
      selectTeam(newTeam);
    }
    return newTeam;
  }, [currentWorkspace?.id, selectTeam, invalidateWorkspaceTeams]);

  const refreshCurrentTeam = useCallback(async () => {
    if (!currentTeam?.id) return;
    try {
      const data = await api.get(`/teams/${currentTeam.id}`);
      const refreshed = data?.team ? { ...data.team, userRole: data.userRole } : data;
      if (refreshed?.id) {
        invalidateWorkspaceTeams?.();
        setCurrentTeam(refreshed);
        setTeams((prev) => prev.map((t) => (t.id === refreshed.id ? refreshed : t)));
      }
    } catch (err) {
      console.error('Failed to refresh current team:', err);
    }
  }, [currentTeam?.id, invalidateWorkspaceTeams]);

  const deleteTeam = useCallback(async (teamId) => {
    await api.delete(`/teams/${teamId}`);
    setTeams((prev) => prev.filter((t) => t.id !== teamId));
    if (currentTeam?.id === teamId) {
      setCurrentTeam(null);
    }
    invalidateWorkspaceTeams?.();
    await fetchTeams({ forceRefresh: true });
  }, [currentTeam?.id, fetchTeams, invalidateWorkspaceTeams]);

  const effectiveLoading =
    loading ||
    Boolean(currentWorkspace?.id && loadedWorkspaceId !== currentWorkspace.id && !error);
  const teamsReady =
    Boolean(currentWorkspace?.id) &&
    !effectiveLoading &&
    loadedWorkspaceId === currentWorkspace.id &&
    !error;

  const value = useMemo(
    () => ({
      teams,
      currentTeam,
      loading: effectiveLoading,
      teamsReady,
      error,
      selectTeam,
      createTeam,
      deleteTeam,
      fetchTeams,
      refreshCurrentTeam,
    }),
    [
      teams,
      currentTeam,
      effectiveLoading,
      teamsReady,
      error,
      selectTeam,
      createTeam,
      deleteTeam,
      fetchTeams,
      refreshCurrentTeam,
    ]
  );

  return (
    <TeamContext.Provider value={value}>
      {children}
    </TeamContext.Provider>
  );
}

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used within a TeamProvider');
  }
  return context;
}
