import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

const TeamContext = createContext(null);

export function TeamProvider({ children }) {
  const { currentWorkspace, fetchWorkspaceTeams, invalidateWorkspaceTeams } = useWorkspace() || {};
  const [teams, setTeams] = useState([]);
  const [currentTeam, setCurrentTeam] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchTeams = useCallback(async (options) => {
    if (!currentWorkspace?.id) {
      setTeams([]);
      setCurrentTeam(null);
      return;
    }

    setLoading(true);
    try {
      let list;
      if (fetchWorkspaceTeams) {
        list = await fetchWorkspaceTeams(options);
      } else {
        const data = await api.get(`/workspaces/${currentWorkspace.id}/teams`);
        list = Array.isArray(data) ? data : data?.teams || data?.data || [];
      }
      setTeams(Array.isArray(list) ? list : []);

      // Retain or select first team
      if (list && list.length > 0) {
        let lastTeamId = null;
        try {
          lastTeamId = typeof window !== 'undefined' && window.localStorage
            ? window.localStorage.getItem(`orbital_last_team_${currentWorkspace.id}`)
            : null;
        } catch {
          // Ignore
        }
        const matched = list.find((t) => t.id === lastTeamId) || list[0];
        setCurrentTeam(matched);
      } else {
        setCurrentTeam(null);
      }
    } catch (err) {
      console.error('Failed to fetch teams:', err);
      setTeams([]);
      setCurrentTeam(null);
    } finally {
      setLoading(false);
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
    const newTeam = data?.team || data;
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
      const refreshed = data?.team || data;
      if (refreshed?.id) {
        setCurrentTeam(refreshed);
        setTeams((prev) => prev.map((t) => (t.id === refreshed.id ? refreshed : t)));
      }
    } catch (err) {
      console.error('Failed to refresh current team:', err);
    }
  }, [currentTeam?.id]);

  const deleteTeam = useCallback(async (teamId) => {
    await api.delete(`/teams/${teamId}`);
    setTeams((prev) => prev.filter((t) => t.id !== teamId));
    if (currentTeam?.id === teamId) {
      setCurrentTeam(null);
    }
    invalidateWorkspaceTeams?.();
    await fetchTeams({ forceRefresh: true });
  }, [currentTeam?.id, fetchTeams, invalidateWorkspaceTeams]);

  return (
    <TeamContext.Provider
      value={{
        teams,
        currentTeam,
        loading,
        selectTeam,
        createTeam,
        deleteTeam,
        fetchTeams,
        refreshCurrentTeam,
      }}
    >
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
