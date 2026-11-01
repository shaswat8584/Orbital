import React, { useState, useEffect } from 'react';
import { X, Trash2, Loader2, Check, Link2 } from 'lucide-react';
import { useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';
import { LabelSelector } from '../labels/LabelSelector.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';
import { IssueActivityTimeline } from '../comments/IssueActivityTimeline.jsx';

export function IssueDetailModal({ issue, onClose }) {
  const { updateIssue, deleteIssue } = useIssues();
  const { teams } = useTeam();
  const { currentWorkspace } = useWorkspace();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('none');
  const [assigneeId, setAssigneeId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState([]);
  const [labels, setLabels] = useState([]);
  const [workspaceMembers, setWorkspaceMembers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (issue) {
      setTitle(issue.title);
      setDescription(issue.description || '');
      setStatus(issue.status);
      setPriority(issue.priority);
      const rawAssignee =
        issue.assigneeId?.id ||
        issue.assigneeId?._id ||
        (typeof issue.assigneeId === 'string' ? issue.assigneeId : '') ||
        issue.assignee?.id ||
        '';
      setAssigneeId(rawAssignee);
      const rawProject =
        issue.projectId?.id ||
        issue.projectId?._id ||
        (typeof issue.projectId === 'string' ? issue.projectId : '') ||
        issue.projectId ||
        '';
      setProjectId(rawProject);
      setLabels(issue.labelIds || []);
    }
  }, [issue]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Lock background scroll when open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Load workspace members
  useEffect(() => {
    if (currentWorkspace?.id) {
      api
        .get(`/workspaces/${currentWorkspace.id}/members`)
        .then((members) => setWorkspaceMembers(Array.isArray(members) ? members : []))
        .catch((err) => console.error('Failed to load members:', err));
    }
  }, [currentWorkspace?.id]);

  // Load projects for issue team
  const issueTeamId = issue?.teamId?.id || issue?.teamId?._id || issue?.teamId;
  useEffect(() => {
    if (currentWorkspace?.id && issueTeamId) {
      api
        .get(`/workspaces/${currentWorkspace.id}/projects?teamId=${issueTeamId}`)
        .then((res) => setProjects(Array.isArray(res) ? res : res?.data || []))
        .catch((err) => console.error('Failed to load team projects:', err));
    }
  }, [currentWorkspace?.id, issueTeamId]);

  if (!issue) return null;

  const team = teams.find((t) => t.id === (issue.teamId?.id || issue.teamId?._id || issue.teamId));
  const availableStatuses = team?.statuses || [];

  const handleFieldUpdate = async (field, value) => {
    setSaving(true);
    setError(null);
    try {
      await updateIssue(issue.id, { [field]: value });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      setError(err.message || 'Failed to update field');
    } finally {
      setSaving(false);
    }
  };

  const handleTitleBlur = () => {
    if (title.trim() && title.trim() !== issue.title) {
      handleFieldUpdate('title', title.trim());
    }
  };

  const handleDescBlur = () => {
    if (description.trim() !== (issue.description || '')) {
      handleFieldUpdate('description', description.trim());
    }
  };

  const handleToggleLabel = async (lblId) => {
    const currentIds = labels.map((l) => l.id || l._id || l);
    const nextIds = currentIds.includes(lblId)
      ? currentIds.filter((id) => id !== lblId)
      : [...currentIds, lblId];
    await handleFieldUpdate('labelIds', nextIds);
  };

  const handleDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete ${issue.identifier}?`)) return;
    setDeleting(true);
    try {
      await deleteIssue(issue.id);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to delete issue');
      setDeleting(false);
    }
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}/issues/${issue.identifier || issue.id}`;
    if (window.navigator?.clipboard?.writeText) {
      window.navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 dark:bg-black/60 backdrop-blur-sm transition-all"
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl relative animate-in zoom-in-95 duration-150 overflow-hidden">
        {/* Top Header */}
        <div className="h-12 border-b border-border px-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-accent/15 text-accent border border-accent/30">
                {issue.identifier}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded text-text-muted hover:text-text-primary hover:bg-surface-hover border border-transparent hover:border-border transition-all"
                title="Copy issue link"
                aria-label="Copy issue link"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3 h-3 text-success" />
                    <span className="text-success text-[10px] font-medium">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3 h-3 opacity-70" />
                    <span className="text-[10px]">Copy link</span>
                  </>
                )}
              </button>
            </div>
            <span className="text-xs text-text-muted">{team?.name || 'Issue Details'}</span>
            {saving && (
              <span className="flex items-center gap-1 text-[11px] text-text-muted">
                <Loader2 className="w-3 h-3 animate-spin text-accent" />
                <span>Saving...</span>
              </span>
            )}
            {saveSuccess && (
              <span className="flex items-center gap-1 text-[11px] text-success">
                <Check className="w-3 h-3" />
                <span>Saved</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
              title="Delete issue"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-2.5 bg-danger/10 border-b border-danger/20 text-xs text-danger shrink-0">
            {error}
          </div>
        )}

        {/* Content Body: Two Columns */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">
          {/* Main Column (Title & Description) */}
          <div className="md:col-span-2 p-6 space-y-4">
            <div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleTitleBlur}
                placeholder="Issue title..."
                className="w-full text-lg font-semibold bg-transparent border-0 border-b border-transparent focus:border-border text-text-primary focus:outline-none py-1 placeholder:text-text-muted transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-2">
                Description
              </label>
              <textarea
                rows={8}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={handleDescBlur}
                placeholder="Add a detailed description, reproduction steps, or context..."
                className="w-full p-3 rounded-md bg-background/50 border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none font-sans transition-colors"
              />
            </div>

            {/* Discussion & System Activity Timeline */}
            <IssueActivityTimeline issueId={issue.id} />
          </div>

          {/* Properties Sidebar Column */}
          <div className="p-6 space-y-5 bg-background/30 text-xs">
            <div>
              <h3 className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-3">
                Properties
              </h3>

              {/* Status Picker */}
              <div className="space-y-1.5 mb-3">
                <label className="text-text-secondary text-[11px]">Status</label>
                <select
                  value={status}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStatus(val);
                    handleFieldUpdate('status', val);
                  }}
                  className="w-full h-8 px-2.5 rounded bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
                >
                  {availableStatuses.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.category})
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority Picker */}
              <div className="space-y-1.5 mb-3">
                <label className="text-text-secondary text-[11px]">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPriority(val);
                    handleFieldUpdate('priority', val);
                  }}
                  className="w-full h-8 px-2.5 rounded bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
                >
                  <option value="none">No priority</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              {/* Assignee Picker */}
              <div className="space-y-1.5 mb-3">
                <label className="text-text-secondary text-[11px]">Assignee</label>
                <select
                  value={assigneeId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAssigneeId(val);
                    handleFieldUpdate('assigneeId', val || null);
                  }}
                  className="w-full h-8 px-2.5 rounded bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="">Unassigned</option>
                  {workspaceMembers.map((m) => (
                    <option key={m.user?.id} value={m.user?.id}>
                      {m.user?.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Project Picker */}
              <div className="space-y-1.5 mb-3">
                <label className="text-text-secondary text-[11px]">Project</label>
                <select
                  value={projectId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProjectId(val);
                    handleFieldUpdate('projectId', val || null);
                  }}
                  className="w-full h-8 px-2.5 rounded bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="">No Project</option>
                  {projects.map((p) => (
                    <option key={p.id || p._id} value={p.id || p._id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Labels Picker */}
              <div className="space-y-1.5 mb-3">
                <div className="flex items-center justify-between">
                  <label className="text-text-secondary text-[11px]">Labels</label>
                  <LabelSelector
                    selectedLabelIds={labels.map((l) => l.id || l._id || l)}
                    teamId={issue.teamId?.id || issue.teamId?._id || issue.teamId}
                    onToggleLabel={handleToggleLabel}
                  />
                </div>
                <div className="flex flex-wrap gap-1 min-h-[22px]">
                  {labels.length === 0 ? (
                    <span className="text-[11px] text-text-muted/60 italic">No labels</span>
                  ) : (
                    labels.map((lbl) => (
                      <LabelBadge
                        key={lbl.id || lbl._id}
                        label={lbl}
                        onRemove={() => handleToggleLabel(lbl.id || lbl._id)}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-4 space-y-2 text-[11px] text-text-muted">
              <div className="flex items-center justify-between">
                <span>Created:</span>
                <span>{new Date(issue.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Created by:</span>
                <span className="text-text-secondary">{issue.creatorId?.name || 'User'}</span>
              </div>
              {issue.completedAt && (
                <div className="flex items-center justify-between text-success">
                  <span>Completed:</span>
                  <span>{new Date(issue.completedAt).toLocaleDateString()}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default IssueDetailModal;
