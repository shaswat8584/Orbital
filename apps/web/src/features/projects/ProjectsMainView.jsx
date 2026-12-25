import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/apiClient.js';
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
  const { teams } = useTeam();
  const { refreshIssues } = useIssues();
  const resolvedTeamParam = teamKey || teamId;

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Sync selectedTeamId when accessed from a team-scoped route (e.g. /:workspaceSlug/team/:teamKey/projects/all)
  useEffect(() => {
    if (resolvedTeamParam && teams && teams.length > 0) {
      const normalized = resolvedTeamParam.toUpperCase();
      const matched = teams.find(
        (t) => t.key?.toUpperCase() === normalized || t.id === resolvedTeamParam
      );
      if (matched) {
        setSelectedTeamId(matched.id);
      }
    }
  }, [resolvedTeamParam, teams]);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isIssueCreateModalOpen, setIsIssueCreateModalOpen] = useState(false);
  const [issueCreateDefaults, setIssueCreateDefaults] = useState(null);

  const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
  const baseProjectPath = resolvedTeamParam
    ? `/${wsSlug}/team/${resolvedTeamParam}/projects`
    : `/${wsSlug}/projects`;

  const loadProjects = useCallback(async ({ forceRefresh = false } = {}) => {
    if (!currentWorkspace?.id) return;
    setLoading(true);
    try {
      if (fetchWorkspaceProjects) {
        const res = await fetchWorkspaceProjects(forceRefresh ? { forceRefresh: true } : undefined);
        setProjects(Array.isArray(res) ? res : []);
      } else {
        const res = await api.get(`/workspaces/${currentWorkspace.id}/projects`);
        setProjects(Array.isArray(res) ? res : res?.data || []);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      setProjects([]);
    } finally {
      setLoading(false);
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
          teams={teams}
          selectedTeamId={selectedTeamId}
          onSelectTeamId={setSelectedTeamId}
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
            navigate(`${baseProjectPath}/${newId}`);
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
          refreshIssues();
        }}
      />
    </div>
  );
}

export default ProjectsMainView;
