import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Calendar,
  User,
  Users,
  Edit2,
  Trash2,
  Plus,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { ProjectModal, PROJECT_STATUS_OPTIONS } from './ProjectModal.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';

export function ProjectDetailView({ projectId, onBack, onOpenIssue, onCreateIssue }) {
  const [project, setProject] = useState(null);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const loadProjectIssues = useCallback(async () => {
    setIssuesLoading(true);
    try {
      const res = await api.get(`/projects/${projectId}/issues`);
      setIssues(Array.isArray(res) ? res : res?.data || []);
    } catch (err) {
      console.error('Failed to load project issues:', err);
      setIssues([]);
    } finally {
      setIssuesLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProjectDetails();
    loadProjectIssues();
  }, [loadProjectDetails, loadProjectIssues]);

  const handleStatusChange = async (newStatus) => {
    if (!project || project.status === newStatus) return;
    try {
      const pId = project.id || project._id;
      const res = await api.patch(`/projects/${pId}`, { status: newStatus });
      setProject(res?.project || res?.data?.project || (res && !Array.isArray(res) ? res : null));
    } catch (err) {
      console.error('Failed to update status:', err);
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

  if (error || !project) {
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
          <span>Back to Projects</span>
        </button>
      </div>
    );
  }

  const stats = project.stats || {
    totalIssues: 0,
    completedIssues: 0,
    startedIssues: 0,
    unstartedIssues: 0,
    backlogIssues: 0,
    progressPercentage: 0,
  };

  const statusConfig = PROJECT_STATUS_OPTIONS.find((s) => s.value === project.status) || {
    label: project.status,
    color: '#8B7CFF',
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
          <span>Back to Projects</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsEditModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface border border-border hover:bg-surface-hover text-xs text-text-secondary hover:text-text-primary transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          <button
            onClick={handleDeleteProject}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-danger/10 border border-danger/20 hover:bg-danger/20 text-xs text-danger transition-colors"
            title="Delete project"
          >
            {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Main Project Header Card */}
      <div className="p-6 rounded-xl bg-surface border border-border shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {project.name}
          </h1>

          {/* Status selector */}
          <div className="flex items-center gap-2">
            <select
              value={project.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="h-7 px-2.5 rounded-full text-xs font-medium border capitalize bg-surface focus:outline-none transition-colors"
              style={{
                borderColor: `${statusConfig.color}40`,
                backgroundColor: `${statusConfig.color}15`,
                color: statusConfig.color,
              }}
            >
              {PROJECT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-surface text-text-primary">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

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
            <span>Team:</span>
            <span className="font-medium text-text-primary">
              {project.teamId?.name || 'Assigned Team'}{' '}
              <span className="font-mono tabular-nums">({project.teamId?.key})</span>
            </span>
          </div>

          {/* Owner */}
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-text-muted" />
            <span>Lead:</span>
            <span className="font-medium text-text-primary">
              {project.ownerId?.name || 'Unassigned'}
            </span>
          </div>

          {/* Target date */}
          {project.targetDate && (
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-accent" />
              <span>Target:</span>
              <span className="font-medium font-mono tabular-nums text-text-primary">
                {new Date(project.targetDate).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          )}

          {/* Completed At if finished */}
          {project.completedAt && (
            <div className="flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Completed on <span className="font-mono tabular-nums">{new Date(project.completedAt).toLocaleDateString()}</span></span>
            </div>
          )}
        </div>
      </div>

      {/* Progress & Milestone Overview */}
      <div className="p-5 rounded-xl bg-surface border border-border shadow-sm space-y-3">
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
              Associated issues (<span className="font-mono tabular-nums">{issues.length}</span>)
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent/90 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add issue</span>
          </button>
        </div>

        {issuesLoading ? (
          <div className="p-8 text-center text-text-muted text-xs">
            <Loader2 className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
            <span>Loading issues...</span>
          </div>
        ) : issues.length === 0 ? (
          <div className="p-10 text-center rounded-xl bg-surface/30 border border-dashed border-border">
            <div className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-text-muted mx-auto mb-2">
              <Clock className="w-4 h-4" />
            </div>
            <h3 className="text-xs font-semibold text-text-primary">No issues linked yet</h3>
            <p className="text-[11px] text-text-muted max-w-sm mx-auto mt-1 mb-3">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface border border-border hover:bg-surface-hover text-xs text-text-secondary hover:text-text-primary transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create first issue for this project</span>
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden bg-surface divide-y divide-border/60">
            {issues.map((issue) => (
              <div
                key={issue.id}
                onClick={() => onOpenIssue && onOpenIssue(issue)}
                className="flex items-center justify-between p-3 hover:bg-surface-hover cursor-pointer transition-colors group text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-text-muted font-medium text-[11px] shrink-0">
                    {issue.identifier}
                  </span>
                  <span className="font-medium text-text-primary truncate">
                    {issue.title}
                  </span>
                  {/* Labels if any */}
                  {issue.labelIds && issue.labelIds.length > 0 && (
                    <div className="hidden sm:flex items-center gap-1">
                      {issue.labelIds.slice(0, 2).map((label) => (
                        <LabelBadge key={label.id || label._id} label={label} size="sm" />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 text-text-muted text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-surface border border-border capitalize">
                    {issue.status}
                  </span>
                  {issue.assigneeId ? (
                    <div className="w-5 h-5 rounded bg-surface border border-border text-text-primary flex items-center justify-center text-[11px] font-mono font-medium shrink-0 tabular-nums">
                      {issue.assigneeId.name?.[0] || 'U'}
                    </div>
                  ) : (
                    <span className="text-text-muted">Unassigned</span>
                  )}
                </div>
              </div>
            ))}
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
