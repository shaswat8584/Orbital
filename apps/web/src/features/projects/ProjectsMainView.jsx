import React, { useState, useEffect, useCallback, useRef } from 'react';
import { listWorkspaceProjects } from './listWorkspaceProjects.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useIssues } from '../issues/IssueContext.jsx';
import { ProjectListView } from './ProjectListView.jsx';
import { ProjectDetailView } from './ProjectDetailView.jsx';
import { ProjectModal } from './ProjectModal.jsx';
import { IssueCreateModal } from '../issues/IssueCreateModal.jsx';
import { useParams, useNavigate } from 'react-router-dom';

export function ProjectsMainView() {
  const { workspaceSlug, teamKey, teamId, projectId } = useParams();
  const navigate = useNavigate();
  const { currentWorkspace, fetchWorkspaceProjects } = useWorkspace();
  const { teams, loading: teamsLoading, error: teamsError, fetchTeams } = useTeam();
  const { fetchIssues } = useIssues();
  const resolvedTeamParam = teamKey || teamId;
  const routeTeam = resolvedTeamParam && teams.find(
    (team) => team.key?.toUpperCase() === resolvedTeamParam.toUpperCase() || team.id === resolvedTeamParam
  );
  const [refreshKey, setRefreshKey] = useState(0);

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const latestRequest = useRef(0);
  const [notice, setNotice] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isIssueCreateModalOpen, setIsIssueCreateModalOpen] = useState(false);
  const [issueCreateDefaults, setIssueCreateDefaults] = useState(null);

  const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
  const baseProjectPath = resolvedTeamParam
    ? `/${wsSlug}/team/${resolvedTeamParam}/projects`
    : `/${wsSlug}/projects`;

  const loadProjects = useCallback(async ({ forceRefresh = false } = {}) => {
    if (!currentWorkspace?.id) {
      setLoading(false);
      return;
    }
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = fetchWorkspaceProjects
        ? await fetchWorkspaceProjects({ forceRefresh, throwOnError: true })
        : await listWorkspaceProjects(currentWorkspace.id);
      if (request !== latestRequest.current) return;
      setProjects(Array.isArray(res) ? res : res?.projects || res?.data || []);
    } catch (err) {
      if (request === latestRequest.current) setLoadError(err.message || 'Unable to load projects.');
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [currentWorkspace?.id, fetchWorkspaceProjects]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleOpenIssue = (issue) => {
    navigate(`/${wsSlug}/issues/${issue.identifier || issue.id}`);
  };

  const handleCreateIssueForProject = (defaults) => {
    setIssueCreateDefaults(defaults);
    setIsIssueCreateModalOpen(true);
  };

  if (resolvedTeamParam && !routeTeam) {
    if (teamsLoading) return <p role="status" className="p-4 text-xs text-text-muted">Loading team</p>;
    return (
      <div role="alert" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-xs">
        <span>{teamsError ? 'Could not load teams. Check your connection.' : 'Team not found in this workspace.'}</span>
        <button
          type="button"
          onClick={() => teamsError ? fetchTeams({ forceRefresh: true }) : navigate(`/${wsSlug}/projects`)}
          className="h-8 rounded-md border border-border px-3 font-medium transition-colors duration-150 ease-out hover:bg-surface-hover"
        >
          {teamsError ? 'Retry' : 'View all projects'}
        </button>
      </div>
    );
  }

  return (
    <div>
      {notice && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs text-text-secondary"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-text-muted hover:text-text-primary transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}

      {projectId ? (
        <ProjectDetailView
          projectId={projectId}
          teamId={routeTeam?.id}
          refreshKey={refreshKey}
          onBack={() => {
            navigate(baseProjectPath);
            loadProjects({ forceRefresh: true });
          }}
          onOpenIssue={handleOpenIssue}
          onCreateIssue={handleCreateIssueForProject}
        />
      ) : (
        <ProjectListView
          projects={projects}
          loading={loading}
          error={loadError}
          onRetry={() => loadProjects({ forceRefresh: true })}
          teams={teams}
          selectedTeamId={routeTeam?.id || selectedTeamId}
          onSelectTeamId={(id) => {
            if (!routeTeam) return setSelectedTeamId(id);
            const team = teams.find((item) => item.id === id);
            setSelectedTeamId('');
            navigate(team ? `/${wsSlug}/team/${team.key || team.id}/projects` : `/${wsSlug}/projects`);
          }}
          selectedStatus={selectedStatus}
          onSelectStatus={setSelectedStatus}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenProject={(id) => {
            navigate(`${baseProjectPath}/${id}`);
          }}
          onNewProject={() => setIsCreateModalOpen(true)}
        />
      )}

      {/* New Project Modal */}
      <ProjectModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaved={(newProj) => {
          const newId = newProj?.id || newProj?._id;
          if (newId) {
            setNotice(null);
            setProjects((prev) => [
              newProj,
              ...prev.filter((p) => (p.id || p._id) !== newId),
            ]);
            const createdTeamId = newProj.teamId?.id || newProj.teamId?._id || newProj.teamId;
            const destination = routeTeam && createdTeamId !== routeTeam.id ? `/${wsSlug}/projects` : baseProjectPath;
            navigate(`${destination}/${newId}`);
          } else {
            setNotice('Project created, but its details could not be opened. Refreshing project list.');
            loadProjects({ forceRefresh: true });
          }
        }}
      />

      {/* Issue Create Modal */}
      <IssueCreateModal
        isOpen={isIssueCreateModalOpen}
        onClose={() => {
          setIsIssueCreateModalOpen(false);
          setIssueCreateDefaults(null);
        }}
        defaultTeamId={issueCreateDefaults?.teamId}
        defaultProjectId={issueCreateDefaults?.projectId}
        onCreated={() => {
          loadProjects({ forceRefresh: true });
          setRefreshKey((key) => key + 1);
          fetchIssues();
        }}
      />
    </div>
  );
}

export default ProjectsMainView;
