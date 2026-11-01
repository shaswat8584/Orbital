import { createPortal } from 'react-dom';
import React, { useState, useEffect, useMemo } from 'react';
import { X, Loader2, Plus } from 'lucide-react';
import { useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';
import { LabelSelector } from '../labels/LabelSelector.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';

export function IssueCreateModal({
  isOpen,
  onClose,
  defaultTeamId = null,
  defaultProjectId = null,
  onCreated = null,
}) {
  const { createIssue } = useIssues();
  const { teams, currentTeam } = useTeam();
  const { currentWorkspace } = useWorkspace();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState([]);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('none');
  const [assigneeId, setAssigneeId] = useState('');
  const [selectedLabelIds, setSelectedLabelIds] = useState([]);
  const [allLabels, setAllLabels] = useState([]);
  const [workspaceMembers, setWorkspaceMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Sync selected team and project
  useEffect(() => {
    if (defaultTeamId) {
      setSelectedTeamId(defaultTeamId);
    } else if (currentTeam?.id) {
      setSelectedTeamId(currentTeam.id);
    } else if (teams.length > 0) {
      setSelectedTeamId(teams[0].id);
    }
  }, [currentTeam?.id, teams, defaultTeamId]);

  useEffect(() => {
    if (defaultProjectId) {
      setProjectId(defaultProjectId);
    }
  }, [defaultProjectId]);

  // Load workspace members, labels, and projects
  useEffect(() => {
    if (isOpen && currentWorkspace?.id) {
      api
        .get(`/workspaces/${currentWorkspace.id}/members`)
        .then((members) => setWorkspaceMembers(Array.isArray(members) ? members : []))
        .catch((err) => console.error('Failed to load members:', err));

      api
        .get(`/workspaces/${currentWorkspace.id}/labels`)
        .then((res) => setAllLabels(Array.isArray(res) ? res : res?.data || []))
        .catch((err) => console.error('Failed to load labels:', err));

      const projUrl = selectedTeamId
        ? `/workspaces/${currentWorkspace.id}/projects?teamId=${selectedTeamId}`
        : `/workspaces/${currentWorkspace.id}/projects`;
      api
        .get(projUrl)
        .then((res) => setProjects(Array.isArray(res) ? res : res?.data || []))
        .catch((err) => console.error('Failed to load projects:', err));
    }
  }, [isOpen, currentWorkspace?.id, selectedTeamId]);

  const availableStatuses = useMemo(() => {
    const activeTeam = teams.find((t) => t.id === selectedTeamId) || currentTeam;
    return activeTeam?.statuses || [];
  }, [teams, selectedTeamId, currentTeam]);

  // Reset status when team changes
  useEffect(() => {
    if (availableStatuses.length > 0) {
      const defaultStatus =
        availableStatuses.find((s) => s.category === 'unstarted') || availableStatuses[0];
      setStatus(defaultStatus.name);
    }
  }, [selectedTeamId, availableStatuses]);

  // Lock background scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Issue title is required');
      return;
    }

    if (!selectedTeamId) {
      setError('Please select a team for this issue');
      return;
    }

    setLoading(true);
    try {
      await createIssue({
        teamId: selectedTeamId,
        title: title.trim(),
        description: description.trim(),
        status: status || undefined,
        priority,
        assigneeId: assigneeId || null,
        projectId: projectId || null,
        labelIds: selectedLabelIds,
      });

      if (onCreated) {
        onCreated();
      }

      // Clear & close
      setTitle('');
      setDescription('');
      setProjectId('');
      setPriority('none');
      setAssigneeId('');
      setSelectedLabelIds([]);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create issue');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/70 backdrop-blur-sm transition-all"
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-xl p-6 shadow-2xl relative animate-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
          <div className="w-7 h-7 rounded bg-accent/15 border border-accent/30 flex items-center justify-center text-accent text-xs font-semibold">
            <Plus className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-text-primary">New Issue</h2>
            <p className="text-[11px] text-text-muted">Create a tracked issue for your team.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title Input */}
          <div>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue title..."
              className="w-full text-base font-medium px-3 py-2 rounded-md bg-background border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            />
          </div>

          {/* Description Editor */}
          <div>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add description or context..."
              className="w-full p-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none font-sans"
            />
          </div>

          {/* Meta Fields Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {/* Team Picker */}
            <div>
              <label className="block text-[10px] font-semibold text-text-muted uppercase mb-1">
                Team
              </label>
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="w-full h-8 px-2 rounded bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.key} • {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Picker */}
            <div>
              <label className="block text-[10px] font-semibold text-text-muted uppercase mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full h-8 px-2 rounded bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
              >
                {availableStatuses.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority Picker */}
            <div>
              <label className="block text-[10px] font-semibold text-text-muted uppercase mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full h-8 px-2 rounded bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
              >
                <option value="none">No priority</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            {/* Assignee Picker */}
            <div>
              <label className="block text-[10px] font-semibold text-text-muted uppercase mb-1">
                Assignee
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full h-8 px-2 rounded bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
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
            <div>
              <label className="block text-[10px] font-semibold text-text-muted uppercase mb-1">
                Project
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full h-8 px-2 rounded bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">No Project</option>
                {projects.map((p) => (
                  <option key={p.id || p._id} value={p.id || p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Labels Selection */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <LabelSelector
              selectedLabelIds={selectedLabelIds}
              teamId={selectedTeamId}
              onToggleLabel={(lblId) => {
                setSelectedLabelIds((prev) =>
                  prev.includes(lblId) ? prev.filter((id) => id !== lblId) : [...prev, lblId]
                );
              }}
            />
            {selectedLabelIds.map((lblId) => {
              const labelObj = allLabels.find((l) => (l.id || l._id) === lblId);
              if (!labelObj) return null;
              return (
                <LabelBadge
                  key={lblId}
                  label={labelObj}
                  onRemove={() =>
                    setSelectedLabelIds((prev) => prev.filter((id) => id !== lblId))
                  }
                />
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-border flex items-center justify-end">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-border transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !title.trim()}
                className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <span>Create issue</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export default IssueCreateModal;
