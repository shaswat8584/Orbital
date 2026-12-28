import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  User,
  Users,
  Edit2,
  Link2,
  Trash2,
  Plus,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { canDeleteRecord, isWorkspaceAdmin } from '../../lib/access.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  Status,
  StatusIndicator,
  StatusLabel,
  Pill,
  AvatarStack,
} from '../../components/kibo-ui/index.js';
import { InviteLinkPanel } from '../workspace/InviteLinkPanel.jsx';
import { ProjectModal, PROJECT_STATUS_OPTIONS } from './ProjectModal.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';

const ISSUE_STATUS_MAP = {
  backlog: 'backlog',
  todo: 'unstarted',
  unstarted: 'unstarted',
  in_progress: 'in_progress',
  started: 'started',
  done: 'completed',
  completed: 'completed',
  canceled: 'canceled',
};

export function ProjectDetailView({ refreshKey = 0, ...props }) {
  return <ProjectDetail key={`${props.projectId}:${refreshKey}`} {...props} />;
}

function ProjectDetail({ projectId, teamId, onBack, onOpenIssue, onCreateIssue }) {
  const { currentWorkspace, fetchWorkspaceProjects } = useWorkspace() || {};
  const { teams = [] } = useTeam() || {};
  const { user } = useAuth() || {};
  const [project, setProject] = useState(null);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [issueError, setIssueError] = useState(false);
  const [pagination, setPagination] = useState(null);
  const [error, setError] = useState(null);
  const [statusPending, setStatusPending] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const statusRequestIdRef = useRef(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showInvite, setShowInvite] = useState(false);

  const loadProjectDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/projects/${projectId}`);
      setProject(res?.project || res?.data?.project || (res && !Array.isArray(res) ? res : null));
    } catch (err) {
      setError(err.message || 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const loadProjectIssues = useCallback(async (page = 1) => {
    setIssuesLoading(true);
    setIssueError(false);
    try {
      const res = await api.get(`/projects/${projectId}/issues${page > 1 ? `?page=${page}` : ''}`);
      const rows = Array.isArray(res) ? res : res?.data;
      if (!Array.isArray(rows)) throw new Error('Invalid issue list');
      setIssues((prev) => page === 1 ? rows : [...prev, ...rows]);
      setPagination(res.pagination ?? null);
    } catch {
      setIssueError(true);
    } finally {
      setIssuesLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    setStatusError(null);
    loadProjectDetails();
    loadProjectIssues();
  }, [loadProjectDetails, loadProjectIssues]);

  const handleStatusChange = async (newStatus) => {
    if (!project || project.status === newStatus || statusPending) return;
    const requestId = ++statusRequestIdRef.current;
    setStatusPending(true);
    setStatusError(null);
    try {
      const pId = project.id || project._id;
      const res = await api.patch(`/projects/${pId}`, { status: newStatus });
      if (requestId !== statusRequestIdRef.current) return;
      const updated = res?.project || res?.data?.project || (res && !Array.isArray(res) ? res : null);
      if (updated) {
        setProject(updated);
      }
      if (fetchWorkspaceProjects) {
        try {
          await fetchWorkspaceProjects({ forceRefresh: true });
        } catch (refreshErr) {
          console.warn('Failed to refresh workspace projects cache:', refreshErr);
        }
      }
    } catch (err) {
      if (requestId !== statusRequestIdRef.current) return;
      setStatusError(err?.message || 'Failed to update project status');
    } finally {
      if (requestId === statusRequestIdRef.current) {
        setStatusPending(false);
      }
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm('Are you sure you want to delete this project? Associated issues will not be deleted, but will be unlinked.')) {
      return;
    }
    setIsDeleting(true);
    try {
      const pId = project.id || project._id;
      await api.delete(`/projects/${pId}`);
      if (onBack) onBack();
    } catch (err) {
      setError(err.message || 'Failed to delete project');
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-text-muted">
        <Loader2 className="w-6 h-6 animate-spin mb-3 text-accent" />
        <span className="text-xs">Loading project details...</span>
      </div>
    );
  }

  const projectTeamId = project?.teamId?.id || project?.teamId?._id || project?.teamId || project?.team?.id;
  const inOtherWorkspace = Boolean(
    project?.workspaceId && currentWorkspace?.id && project.workspaceId !== currentWorkspace.id
  );
  if (error || !project || inOtherWorkspace || (teamId && teamId !== projectTeamId)) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-4">
        <div className="w-10 h-10 rounded-full bg-danger/10 text-danger flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-text-primary">
          {error || 'Project not found'}
        </h3>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface border border-border text-xs text-text-secondary hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to projects</span>
        </button>
      </div>
    );
  }

  const canDelete = canDeleteRecord({
    workspace: currentWorkspace,
    team: teams.find((team) => team.id === projectTeamId),
    user,
    creator: project.createdBy || project.createdById,
  });
  const stats = project.stats || {
    totalIssues: 0,
    completedIssues: 0,
    startedIssues: 0,
    unstartedIssues: 0,
    backlogIssues: 0,
    progressPercentage: 0,
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-fade-in">
      {/* Top Navigation & Action Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to projects</span>
        </button>

        <div className="flex items-center gap-2">
          {isWorkspaceAdmin(currentWorkspace) && <button
            type="button"
            aria-expanded={showInvite}
            onClick={() => setShowInvite((shown) => !shown)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface border border-border hover:bg-surface-hover text-xs text-text-secondary hover:text-text-primary transition-colors"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Invite link</span>
          </button>}
          <button
            onClick={() => setIsEditModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface border border-border hover:bg-surface-hover text-xs text-text-secondary hover:text-text-primary transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          {canDelete && <button
            onClick={handleDeleteProject}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-danger/10 border border-danger/20 hover:bg-danger/20 text-xs text-danger transition-colors"
            title="Delete project"
          >
            {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            <span>Delete</span>
          </button>}
        </div>
      </div>

      {showInvite && (
        <InviteLinkPanel
          workspaceId={currentWorkspace.id}
          projectId={project.id || project._id}
          className="p-4 bg-surface border border-border rounded-lg"
        />
      )}

      {/* Main Project Header Card */}
      <div data-window="Project file" data-tint="sky" className="relative p-6 rounded-xl bg-surface border border-border shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {project.name}
          </h1>

          {/* Status selector */}
          <div className="flex items-center gap-2">
            <Status status={project.status}>
              <StatusIndicator />
              <StatusLabel>
                <select
                  aria-label="Project status"
                  value={project.status}
                  disabled={statusPending}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="bg-transparent text-xs font-medium text-inherit focus:outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {PROJECT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-surface text-text-primary">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </StatusLabel>
            </Status>
            {statusPending && <Loader2 className="w-3.5 h-3.5 animate-spin text-text-muted" />}
          </div>
        </div>

        {statusError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}

        {project.description && (
          <p className="text-xs text-text-secondary leading-relaxed max-w-3xl whitespace-pre-wrap">
            {project.description}
          </p>
        )}

        {/* Metadata row */}
        <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-text-muted border-t border-border/50">
          {/* Team */}
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-text-muted" />
            <span>Team</span>
            <Pill className="font-mono tabular-nums text-[11px] bg-background">
              {project.teamId?.key || 'Team'}
            </Pill>
            <span className="font-medium text-text-primary">
              {project.teamId?.name || 'Assigned team'}
            </span>
          </div>

          {/* Owner */}
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-text-muted" />
            <span>Lead</span>
            {project.ownerId ? (
              <div className="flex items-center gap-1.5">
                <AvatarStack items={[project.ownerId]} size="sm" />
                <span className="font-medium text-text-primary">{project.ownerId.name}</span>
              </div>
            ) : (
              <span className="text-text-secondary">Unassigned</span>
            )}
          </div>

          {/* Target date */}
          {project.targetDate && (
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-text-muted" />
              <span>Target</span>
              <Pill className="font-mono tabular-nums text-[11px] bg-background">
                {new Date(project.targetDate).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </Pill>
            </div>
          )}

          {/* Completed At if finished */}
          {project.completedAt && (
            <Status status="completed">
              <CheckCircle2 className="w-3 h-3" />
              <StatusLabel className="font-mono tabular-nums">
                Completed {new Date(project.completedAt).toLocaleDateString()}
              </StatusLabel>
            </Status>
          )}
        </div>
      </div>

      {/* Progress & Milestone Overview */}
      <div data-folder="Progress" data-tint="mint" className="p-5 rounded-xl bg-surface border border-border shadow-sm space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold">
          <div className="flex items-center gap-2 text-text-primary">
            <span>Overall progress</span>
            <span className="text-[11px] font-normal text-text-muted">
              (<span className="font-mono tabular-nums">{stats.completedIssues}</span> of <span className="font-mono tabular-nums">{stats.totalIssues}</span> issues completed)
            </span>
          </div>
          <span className="text-sm font-semibold font-mono tabular-nums text-accent">{stats.progressPercentage}%</span>
        </div>

        {/* Segmented Progress Bar */}
        <div className="h-2.5 w-full bg-background rounded-full overflow-hidden flex">
          {stats.totalIssues > 0 ? (
            <>
              {stats.completedIssues > 0 && (
                <div
                  style={{ width: `${(stats.completedIssues / stats.totalIssues) * 100}%` }}
                  className="bg-[#3FB950] transition-[width] duration-300 ease-out"
                  title={`Completed: ${stats.completedIssues}`}
                />
              )}
              {stats.startedIssues > 0 && (
                <div
                  style={{ width: `${(stats.startedIssues / stats.totalIssues) * 100}%` }}
                  className="bg-[#58A6FF] transition-[width] duration-300 ease-out"
                  title={`In progress: ${stats.startedIssues}`}
                />
              )}
              {stats.unstartedIssues > 0 && (
                <div
                  style={{ width: `${(stats.unstartedIssues / stats.totalIssues) * 100}%` }}
                  className="bg-[#8B949E] transition-[width] duration-300 ease-out"
                  title={`Todo: ${stats.unstartedIssues}`}
                />
              )}
              {stats.backlogIssues > 0 && (
                <div
                  style={{ width: `${(stats.backlogIssues / stats.totalIssues) * 100}%` }}
                  className="bg-[#6E7681] transition-[width] duration-300 ease-out"
                  title={`Backlog: ${stats.backlogIssues}`}
                />
              )}
            </>
          ) : (
            <div className="w-full bg-surface-hover" />
          )}
        </div>

        {/* Breakdown counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
          <div className="p-2.5 rounded-lg bg-background/50 border border-border/50 text-center">
            <span className="block text-xs font-medium text-text-muted">Completed</span>
            <span className="text-sm font-semibold font-mono tabular-nums text-[#3FB950]">{stats.completedIssues}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-background/50 border border-border/50 text-center">
            <span className="block text-xs font-medium text-text-muted">In progress</span>
            <span className="text-sm font-semibold font-mono tabular-nums text-[#58A6FF]">{stats.startedIssues}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-background/50 border border-border/50 text-center">
            <span className="block text-xs font-medium text-text-muted">Todo</span>
            <span className="text-sm font-semibold font-mono tabular-nums text-text-primary">{stats.unstartedIssues}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-background/50 border border-border/50 text-center">
            <span className="block text-xs font-medium text-text-muted">Backlog</span>
            <span className="text-sm font-semibold font-mono tabular-nums text-text-muted">{stats.backlogIssues}</span>
          </div>
        </div>
      </div>

      {/* Associated Issues Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">
              Associated issues (<span className="font-mono tabular-nums">{pagination?.total ?? project.stats?.totalIssues ?? issues.length}</span>)
            </h2>
            <p className="text-[11px] text-text-muted">
              Issues assigned to this project contributing toward progress
            </p>
          </div>

          <button
            onClick={() => {
              if (onCreateIssue) {
                onCreateIssue({
                  projectId: project.id || project._id,
                  teamId: project.teamId?.id || project.teamId?._id || project.teamId,
                });
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-on-accent text-xs font-medium hover:bg-accent/90 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add issue</span>
          </button>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>ID</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assignee</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {issuesLoading && !issues.length ? (
              <TableEmpty colSpan={4}>
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Loading issues...</span>
                </div>
              </TableEmpty>
            ) : issueError && !issues.length ? null : issues.length === 0 ? (
              <TableEmpty colSpan={4}>
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-text-muted mb-2">
                    <Clock className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-medium text-text-primary">No issues linked yet</h3>
                  <p className="text-[11px] text-text-muted max-w-sm mt-1 mb-3">
                    Add issues to this project to track implementation milestones and dynamic completion percentages.
                  </p>
                  <button
                    onClick={() => {
                      if (onCreateIssue) {
                        onCreateIssue({
                          projectId: project.id || project._id,
                          teamId: project.teamId?.id || project.teamId?._id || project.teamId,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-surface border border-border hover:bg-surface-hover text-xs text-text-secondary hover:text-text-primary transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create first issue for this project</span>
                  </button>
                </div>
              </TableEmpty>
            ) : (
              issues.map((issue) => {
                const statusKey = (issue.status || 'unstarted').toLowerCase().replace(/\s+/g, '_');
                const kiboStatus = ISSUE_STATUS_MAP[statusKey] || 'unstarted';
                return (
                  <TableRow
                    key={issue.id}
                    onClick={() => onOpenIssue && onOpenIssue(issue)}
                    className="cursor-pointer group"
                  >
                    <TableCell className="whitespace-nowrap">
                      <Pill className="font-mono tabular-nums text-[11px] bg-background text-text-muted">
                        {issue.identifier}
                      </Pill>
                    </TableCell>
                    <TableCell className="min-w-[200px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-text-primary group-hover:text-accent transition-colors truncate">
                          {issue.title}
                        </span>
                        {issue.labelIds && issue.labelIds.length > 0 && (
                          <div className="hidden sm:flex items-center gap-1 shrink-0">
                            {issue.labelIds.slice(0, 2).map((label) => (
                              <LabelBadge key={label.id || label._id} label={label} size="sm" />
                            ))}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Status status={kiboStatus}>
                        <StatusIndicator />
                        <StatusLabel className="capitalize">{issue.status}</StatusLabel>
                      </Status>
                    </TableCell>
                    <TableCell>
                      {issue.assigneeId ? (
                        <div className="flex items-center gap-2">
                          <AvatarStack items={[issue.assigneeId]} size="sm" />
                          <span className="text-text-secondary truncate max-w-[120px]">
                            {issue.assigneeId.name}
                          </span>
                        </div>
                      ) : (
                        <span className="text-text-muted">Unassigned</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        {(issueError || pagination?.page < pagination?.totalPages) && (
          <div className="flex items-center justify-center gap-3 text-xs">
            {issueError && <span role="alert">Could not load project issues. Try again.</span>}
            <button
              type="button"
              disabled={issuesLoading}
              onClick={() => loadProjectIssues((pagination?.page ?? 0) + 1)}
              className="h-8 rounded-md border border-border bg-surface px-3 text-text-primary transition-colors duration-150 ease-out hover:bg-surface-hover disabled:opacity-50"
            >
              {issuesLoading ? 'Loading issues' : issueError ? 'Retry' : 'Load more issues'}
            </button>
          </div>
        )}
      </div>

      {/* Edit Project Modal */}
      <ProjectModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        project={project}
        onSaved={(updated) => {
          setProject(updated);
        }}
      />
    </div>
  );
}

export default ProjectDetailView;
