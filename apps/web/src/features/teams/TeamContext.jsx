import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

const TeamContext = createContext(null);

export function TeamProvider({ children }) {
  const { currentWorkspace } = useWorkspace();
  const [teams, setTeams] = useState([]);
  const [currentTeam, setCurrentTeam] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchTeams = useCallback(async () => {
    if (!currentWorkspace?.id) {
      setTeams([]);
      setCurrentTeam(null);
      return;
    }

    setLoading(true);
    try {
      const data = await api.get(`/workspaces/${currentWorkspace.id}/teams`);
      const list = Array.isArray(data) ? data : data?.teams || data?.data || [];
      setTeams(list);

      // Retain or select first team
      if (list && list.length > 0) {
        const lastTeamId = localStorage.getItem(`orbital_last_team_${currentWorkspace.id}`);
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
  }, [currentWorkspace?.id]);

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  const selectTeam = useCallback((team) => {
    setCurrentTeam(team);
    if (team?.id && currentWorkspace?.id) {
      localStorage.setItem(`orbital_last_team_${currentWorkspace.id}`, team.id);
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
      selectTeam(newTeam);
    }
    return newTeam;
  }, [currentWorkspace?.id, selectTeam]);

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
    await fetchTeams();
  }, [currentTeam?.id, fetchTeams]);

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
