import React, { useEffect } from 'react';
import { useParams, Outlet, Navigate } from 'react-router-dom';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';

/**
 * Synchronizes route parameters (:workspaceSlug and :teamKey)
 * with the global WorkspaceContext and TeamContext state.
 */
export function WorkspaceRouteSync() {
  const { workspaceSlug, teamKey, teamId } = useParams();
  const { workspaces, currentWorkspace, selectWorkspace, loading: wsLoading } = useWorkspace();
  const { teams, teamsReady, currentTeam, selectTeam } = useTeam();

  const workspaceReady = currentWorkspace?.slug === workspaceSlug;
  const resolvedTeamKey = workspaceReady && teamsReady ? teamKey || teamId : null;

  // 1. Sync workspace from :workspaceSlug
  useEffect(() => {
    if (workspaceSlug && workspaces && workspaces.length > 0) {
      if (currentWorkspace?.slug !== workspaceSlug) {
        const matched = workspaces.find((w) => w.slug === workspaceSlug);
        if (matched) {
          selectWorkspace(matched);
        }
      }
    }
  }, [workspaceSlug, workspaces, currentWorkspace?.slug, selectWorkspace]);

  // 2. Sync team from :teamKey or :teamId
  useEffect(() => {
    if (resolvedTeamKey && teams && teams.length > 0) {
      const normalizedParam = resolvedTeamKey.toUpperCase();
      const currentKey = currentTeam?.key?.toUpperCase();
      const currentId = currentTeam?.id;

      if (currentKey !== normalizedParam && currentId !== resolvedTeamKey) {
        const matched = teams.find(
          (t) => t.key?.toUpperCase() === normalizedParam || t.id === resolvedTeamKey
        );
        if (matched) {
          selectTeam(matched);
        }
      }
    }
  }, [resolvedTeamKey, teams, currentTeam, selectTeam]);

  // If workspaces are loaded and the workspaceSlug is not found, fallback to first workspace
  if (!wsLoading && workspaces.length > 0 && workspaceSlug) {
    const exists = workspaces.some((w) => w.slug === workspaceSlug);
    if (!exists) {
      const fallback = currentWorkspace?.slug || workspaces[0].slug;
      return <Navigate to={`/${fallback}`} replace />;
    }
  }

  if (workspaces.length && !workspaceReady) return null;
  return <Outlet key={currentWorkspace?.id} />;
}

export default WorkspaceRouteSync;
