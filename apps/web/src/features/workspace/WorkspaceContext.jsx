import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [currentWorkspace, setCurrentWorkspace] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      return;
    }

    setLoading(true);
    try {
      const data = await api.get('/workspaces');
      const list = Array.isArray(data) ? data : data?.workspaces || data?.data || [];
      setWorkspaces(list);

      // If no current workspace is selected or current is not in list, select first
      if (list && list.length > 0) {
        const savedWorkspaceId = localStorage.getItem('orbital_last_workspace_id');
        const matched = list.find((w) => w.id === savedWorkspaceId) || list[0];
        setCurrentWorkspace(matched);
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
  }, [user]);

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  const selectWorkspace = (workspace) => {
    setCurrentWorkspace(workspace);
    if (workspace?.id) {
      localStorage.setItem('orbital_last_workspace_id', workspace.id);
    }
  };

  const createWorkspace = async ({ name, slug }) => {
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
      localStorage.setItem(`orbital_last_team_${newWorkspace.id}`, team.id);
    }
    setWorkspaces((prev) => [newWorkspace, ...prev]);
    selectWorkspace(newWorkspace);
    return { ...newWorkspace, team };
  };

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        currentWorkspace,
        loading,
        selectWorkspace,
        createWorkspace,
        fetchWorkspaces,
      }}
    >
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
