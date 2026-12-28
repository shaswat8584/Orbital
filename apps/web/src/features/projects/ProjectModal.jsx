import React, { useState, useEffect } from "react";
import { X, FolderKanban, Loader2, Calendar } from "lucide-react";
import { api } from "../../lib/apiClient.js";
import { useWorkspace } from "../workspace/WorkspaceContext.jsx";
import { assignableMembers } from "../../lib/access.js";
import { useTeam } from "../teams/TeamContext.jsx";

export const PROJECT_STATUS_OPTIONS = [
  { value: "planned", label: "Planned", color: "#8B949E" },
  { value: "in_progress", label: "In Progress", color: "#58A6FF" },
  { value: "completed", label: "Completed", color: "#3FB950" },
  { value: "canceled", label: "Canceled", color: "#F85149" },
];

export function ProjectModal({ isOpen, onClose, project = null, onSaved }) {
  if (!isOpen) return null;
  return (
    <ProjectForm
      key={project?.id || project?._id || "new"}
      project={project}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function ProjectForm({ project, onClose, onSaved }) {
  const {
    currentWorkspace,
    workspaceMembers = [],
    fetchWorkspaceMembers,
    fetchWorkspaceProjects,
  } = useWorkspace() || {};
  const { teams = [], currentTeam, teamsReady, loading: teamsLoading, error: teamsError, fetchTeams } = useTeam();

  const [name, setName] = useState(project?.name || "");
  const [description, setDescription] = useState(project?.description || "");
  const [teamId, setTeamId] = useState(project?.teamId?.id || project?.teamId?._id || project?.teamId || "");
  const [ownerId, setOwnerId] = useState(project?.ownerId?.id || project?.ownerId?._id || project?.ownerId || "");
  const [status, setStatus] = useState(project?.status || "planned");
  const [targetDate, setTargetDate] = useState(() =>
    project?.targetDate ? new Date(project.targetDate).toISOString().split("T")[0] : ""
  );
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const isEditing = Boolean(project?.id || project?._id);

  const canSelectTeam = !teamsError && !teamsLoading && teamsReady !== false && teams.length > 0;
  const hasValidTeam = canSelectTeam && teams.some((team) => (team.id || team._id) === teamId);

  useEffect(() => {
    if (!teamId && canSelectTeam) {
      const selected = teams.find((team) => (team.id || team._id) === currentTeam?.id) || teams[0];
      setTeamId(selected.id || selected._id);
    }
  }, [teams, currentTeam, teamId, canSelectTeam]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Lock background scroll when open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Load workspace members for owner assignment (cached in context)
  useEffect(() => {
    if (!currentWorkspace?.id) return;
    if (fetchWorkspaceMembers) {
      fetchWorkspaceMembers()
        .then((res) => setMembers(Array.isArray(res) ? res : []))
        .catch((err) => console.error("Failed to load workspace members:", err));
    } else {
      api
        .get(`/workspaces/${currentWorkspace.id}/members`)
        .then((res) => setMembers(Array.isArray(res) ? res : res?.data || []))
        .catch((err) => console.error("Failed to load workspace members:", err));
    }
  }, [currentWorkspace?.id, fetchWorkspaceMembers]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || !hasValidTeam) return;
    if (!name.trim()) {
      setError("Project name is required");
      return;
    }

    setLoading(true);
    setError(null);

    const payload = {
      name: name.trim(),
      description: description.trim(),
      teamId,
      ownerId: ownerId || null,
      status,
      targetDate: targetDate ? new Date(targetDate).toISOString() : null,
    };

    try {
      let savedProject;
      if (isEditing) {
        const pId = project.id || project._id;
        const res = await api.patch(`/projects/${pId}`, payload);
        savedProject = res?.data?.project || res?.project;
      } else {
        const res = await api.post(
          `/workspaces/${currentWorkspace.id}/projects`,
          payload,
        );
        savedProject = res?.data?.project || res?.project;
      }

      if (fetchWorkspaceProjects) {
        try {
          await fetchWorkspaceProjects({ forceRefresh: true });
        } catch (refreshErr) {
          console.warn("Failed to refresh workspace projects cache:", refreshErr);
        }
      }

      if (onSaved) {
        onSaved(savedProject);
      }
      onClose();
    } catch (err) {
      setError(err.message || "Failed to save project");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 dark:bg-black/60 backdrop-blur-sm transition-opacity"
    >
      <div className="w-full max-w-lg bg-surface border border-border rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface/50">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-accent/15 border border-accent/30 text-accent flex items-center justify-center">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-medium text-text-primary">
                {isEditing ? "Edit project" : "Create project"}
              </h2>
              <p className="text-[11px] text-text-muted">
                {isEditing
                  ? "Update project settings and targets"
                  : "Define an initiative for your team"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-4 overflow-y-auto flex-1"
        >
          {error && (
            <div className="p-2.5 rounded bg-danger/10 border border-danger/20 text-xs text-danger">
              {error}
            </div>
          )}

          {/* Project Name */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-text-secondary">
              Project name <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mobile App Redesign, Performance Q4"
              className="w-full h-8 px-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
              autoFocus
            />
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-text-secondary">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of goals, scope, and deliverables..."
              className="w-full p-2.5 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent resize-none leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Team */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-text-secondary">
                Team <span className="text-danger">*</span>
              </label>
              <select
                aria-label="Team"
                disabled={!canSelectTeam}
                value={hasValidTeam ? teamId : ""}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                {!hasValidTeam && <option value="" disabled>Select a team</option>}
                {teams.map((t) => (
                  <option key={t.id || t._id} value={t.id || t._id}>
                    {t.name} ({t.key})
                  </option>
                ))}
              </select>
              {teamsError ? (
                <div role="alert" className="flex items-center gap-2 text-xs text-danger">
                  Could not load teams.
                  <button
                    type="button"
                    onClick={() => fetchTeams({ forceRefresh: true })}
                    className="text-text-secondary transition-colors duration-150 ease-out hover:text-text-primary"
                  >
                    Retry
                  </button>
                </div>
              ) : !canSelectTeam && (
                <p className="text-xs text-text-muted">
                  {teamsLoading || teamsReady === false ? "Loading teams" : "Create a team before saving a project."}
                </p>
              )}
            </div>

            {/* Status */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-text-secondary">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                {PROJECT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Owner */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-text-secondary">
                Project owner
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">No owner assigned</option>
                {assignableMembers(workspaceMembers.length > 0 ? workspaceMembers : members, teamId, ownerId).map((m) => (
                  <option key={m.user?.id || m.id} value={m.user?.id || m.id}>
                    {m.user?.name || m.name || m.user?.email || 'Member'}
                  </option>
                ))}
              </select>
            </div>

            {/* Target Date */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-text-secondary items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-text-muted" />
                <span>Target date</span>
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !hasValidTeam}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent text-on-accent text-xs font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors shadow-sm"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isEditing ? "Save changes" : "Create project"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ProjectModal;
