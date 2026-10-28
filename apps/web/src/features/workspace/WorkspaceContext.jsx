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
      setWorkspaces(data || []);

      // If no current workspace is selected or current is not in list, select first
      if (data && data.length > 0) {
        const savedWorkspaceId = localStorage.getItem('orbital_last_workspace_id');
        const matched = data.find((w) => w.id === savedWorkspaceId) || data[0];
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
    const newWorkspace = {
      ...data.workspace,
      role: data.membership.role,
      membershipId: data.membership.id,
    };
    if (data.team?.id) {
      localStorage.setItem(`orbital_last_team_${newWorkspace.id}`, data.team.id);
    }
    setWorkspaces((prev) => [newWorkspace, ...prev]);
    selectWorkspace(newWorkspace);
    return { ...newWorkspace, team: data.team };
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
