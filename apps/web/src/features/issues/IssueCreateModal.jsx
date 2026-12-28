import { createPortal } from "react-dom";
import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useCallback,
  Suspense,
} from "react";
import {
  X,
  Loader2,
  CircleDot,
  Flag,
  User,
  Folder,
  Tag,
  Users,
  Github,
} from "lucide-react";
import { api } from "../../lib/apiClient.js";
import { useIssues } from "./IssueContext.jsx";
import { assignableMembers } from "../../lib/access.js";
import { useTeam } from "../teams/TeamContext.jsx";
import { useWorkspace } from "../workspace/WorkspaceContext.jsx";
import { LabelSelector } from "../labels/LabelSelector.jsx";
import { LabelBadge } from "../labels/LabelBadge.jsx";
import { StatusPill } from "./StatusPill.jsx";
import { PriorityBadge } from "./PriorityBadge.jsx";
import { Pill } from "../../components/kibo-ui/index.js";
const RichDocumentEditor = React.lazy(() =>
  import("../../components/common/RichDocumentEditor.jsx")
);

export function IssueCreateModal({
  isOpen,
  onClose,
  defaultTeamId = null,
  defaultStatus = "",
  defaultProjectId = null,
  onCreated = null,
}) {
  const { createIssue } = useIssues() || {};
  const {
    teams = [],
    currentTeam,
    loading: teamsLoading = false,
    teamsReady,
    error: teamsError = null,
    fetchTeams,
  } = useTeam() || {};
  const isTeamsReady =
    teamsReady !== undefined ? Boolean(teamsReady) : !teamsLoading && !teamsError;
  const {
    currentWorkspace,
    workspaceMembers = [],
    workspaceLabels = [],
    workspaceProjects = [],
    fetchWorkspaceMembers,
    fetchWorkspaceLabels,
    fetchWorkspaceProjects,
  } = useWorkspace() || {};

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [chosenStatus, setStatus] = useState("");
  const [priority, setPriority] = useState("none");
  const [assigneeId, setAssigneeId] = useState("");
  const [selectedLabelIds, setSelectedLabelIds] = useState([]);
  const [ghInstallation, setGhInstallation] = useState(null);
  const [syncToGithub, setSyncToGithub] = useState(false);
  const [githubRepo, setGithubRepo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // An issue that was saved but could not be sent to GitHub.
  const [unsyncedIssue, setUnsyncedIssue] = useState(null);

  // Reset form when modal opens
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setTitle("");
      setDescription("");
      setError(null);
      setUnsyncedIssue(null);
      setLoading(false);
      setPriority("none");
      setStatus(defaultStatus);
      setAssigneeId("");
      setSelectedLabelIds([]);
      setProjectId(defaultProjectId || "");

      const initialTeamId =
        defaultTeamId ||
        currentTeam?.id ||
        currentTeam?._id ||
        (teams.length > 0 ? teams[0].id || teams[0]._id : "");
      setSelectedTeamId(initialTeamId);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, defaultTeamId, defaultStatus, defaultProjectId, currentTeam, teams]);

  // Sync defaultTeamId or fallback if selectedTeamId is still empty
  useEffect(() => {
    if (!isOpen) return;
    if (!selectedTeamId) {
      const initialTeamId =
        defaultTeamId ||
        currentTeam?.id ||
        currentTeam?._id ||
        (teams.length > 0 ? teams[0].id || teams[0]._id : "");
      if (initialTeamId) {
        setSelectedTeamId(initialTeamId);
      }
    } else if (
      isTeamsReady &&
      teams.length > 0 &&
      !teams.some((t) => (t.id || t._id) === selectedTeamId)
    ) {
      setSelectedTeamId(
        defaultTeamId && teams.some((t) => (t.id || t._id) === defaultTeamId)
          ? defaultTeamId
          : currentTeam?.id || currentTeam?._id || teams[0].id || teams[0]._id || ""
      );
    }
  }, [isOpen, defaultTeamId, currentTeam, teams, selectedTeamId, isTeamsReady]);

  useEffect(() => {
    if (!isOpen) return;
    if (defaultProjectId) {
      setProjectId(defaultProjectId);
    }
  }, [isOpen, defaultProjectId]);

  // Reset GitHub state whenever the active workspace changes
  useEffect(() => {
    setGhInstallation(null);
    setGithubRepo("");
    setSyncToGithub(false);
  }, [currentWorkspace?.id]);

  // Ensure workspace members, labels, projects, and GitHub config are loaded
  useEffect(() => {
    if (!isOpen || !currentWorkspace?.id) return;
    let cancelled = false;
    fetchWorkspaceMembers?.();
    fetchWorkspaceLabels?.();
    fetchWorkspaceProjects?.();
    api
      .get(`/workspaces/${currentWorkspace.id}/integrations/github`)
      .then((res) => {
        if (cancelled) return;
        const inst = res?.integration ?? res?.data?.integration ?? null;
        setGhInstallation(inst);
        const entries = Object.entries(inst?.repoMappings || {})
          .filter(([, cfg]) => cfg?.syncMode === "two_way")
          .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }));
        if (entries.length > 0) {
          setGithubRepo((prev) =>
            entries.some(([repo]) => repo === prev) ? prev : entries[0][0],
          );
          setSyncToGithub(inst?.settings?.publishDefault === "opt_out");
        } else {
          setGithubRepo("");
          setSyncToGithub(false);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setGhInstallation(null);
        setGithubRepo("");
        setSyncToGithub(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    currentWorkspace?.id,
    fetchWorkspaceMembers,
    fetchWorkspaceLabels,
    fetchWorkspaceProjects,
  ]);

  // Filter projects by selected team from cached workspace projects
  const filteredProjects = useMemo(() => {
    if (!selectedTeamId) return workspaceProjects;
    return workspaceProjects.filter((p) => {
      const pTeamId = p.teamId?.id || p.teamId?._id || p.teamId || p.team?.id;
      return !pTeamId || pTeamId === selectedTeamId;
    });
  }, [workspaceProjects, selectedTeamId]);

  // A project detail page can load before the workspace project cache.
  const missingDefaultProject = defaultProjectId && defaultTeamId === selectedTeamId &&
    !workspaceProjects.some((project) => (project.id || project._id) === defaultProjectId);

  // If selected project does not belong to the selected team, clear it
  useEffect(() => {
    if (projectId) {
      const projectStillValid = filteredProjects.some(
        (p) => (p.id || p._id) === projectId,
      );
      if (!projectStillValid && !(missingDefaultProject && projectId === defaultProjectId)) {
        setProjectId("");
      }
    }
  }, [filteredProjects, projectId, missingDefaultProject, defaultProjectId]);

  // Available statuses for active team
  const availableStatuses = useMemo(() => {
    const activeTeam =
      teams.find((t) => (t.id || t._id) === selectedTeamId) || currentTeam;
    return activeTeam?.statuses || [];
  }, [teams, selectedTeamId, currentTeam]);

  const status = availableStatuses.find((s) => s.name === chosenStatus)?.name
    || availableStatuses.find((s) => s.category === "unstarted")?.name
    || availableStatuses[0]?.name || "";

  // Lock background scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Label toggling helper
  const handleToggleLabel = (lblId) => {
    setSelectedLabelIds((prev) => {
      const targetId =
        typeof lblId === "object" ? lblId.id || lblId._id : lblId;
      const exists = prev.some(
        (l) => (typeof l === "object" ? l.id || l._id : l) === targetId,
      );
      if (exists) {
        return prev.filter(
          (l) => (typeof l === "object" ? l.id || l._id : l) !== targetId,
        );
      }
      return [...prev, targetId];
    });
  };

  const hasValidSelectedTeam = Boolean(
    selectedTeamId && teams.some((t) => (t.id || t._id) === selectedTeamId),
  );

  const handleSubmit = async (e) => {
    if (e) {
      e.preventDefault();
      // Ignore submissions from nested forms (e.g. inline create label form)
      if (
        e.target &&
        e.currentTarget &&
        e.target !== e.currentTarget &&
        e.target.tagName?.toLowerCase() === "form"
      ) {
        return;
      }
    }
    if (loading || unsyncedIssue) return;
    setError(null);

    if (!title.trim()) {
      setError("Issue title is required");
      return;
    }

    if (!isTeamsReady) {
      setError(
        teamsError
          ? "Teams could not be loaded. Retry loading teams before creating an issue."
          : "Teams are still loading. Wait a moment before creating an issue.",
      );
      return;
    }

    if (!hasValidSelectedTeam) {
      setError("Please select a team for this issue");
      return;
    }

    setLoading(true);
    try {
      let created = null;
      if (createIssue) {
        const isAdmin =
          currentWorkspace?.role === "owner" ||
          currentWorkspace?.role === "admin";
        const canPublish =
          ghInstallation &&
          (ghInstallation.settings?.publishPermission !== "admins" || isAdmin);
        created = await createIssue({
          teamId: selectedTeamId,
          title: title.trim(),
          description: description.trim(),
          status: status || undefined,
          priority,
          assigneeId: assigneeId || null,
          projectId: projectId || null,
          labelIds: selectedLabelIds.map((l) =>
            typeof l === "object" ? l.id || l._id : l,
          ),
          ...(canPublish && syncToGithub && githubRepo
            ? { syncToGithub: true, githubRepo }
            : {}),
        });
      }

      // Clear & close
      setTitle("");
      setDescription("");
      setProjectId("");
      setPriority("none");
      setAssigneeId("");
      setSelectedLabelIds([]);
      if (created?.githubSyncFailed) setUnsyncedIssue(created);
      else onClose();
      // Refresh failures must not invite a retry of an already successful POST.
      try {
        await onCreated?.(created);
      } catch (refreshError) {
        console.error("Issue created, but refreshing the view failed:", refreshError);
      }
    } catch (err) {
      setError(err.message || "Failed to create issue");
    } finally {
      setLoading(false);
    }
  };

  // Keyboard shortcut: Cmd+Enter / Ctrl+Enter to submit
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleSubmit]);

  if (!isOpen) return null;

  if (unsyncedIssue) {
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="unsynced-issue-title"
          aria-describedby="unsynced-issue-text"
          className="w-full max-w-md space-y-4 rounded-xl border border-border bg-surface p-6 shadow-xl"
        >
          <h2 id="unsynced-issue-title" className="text-sm font-medium text-text-primary">
            Issue <span className="font-mono tabular-nums">{unsyncedIssue.identifier}</span> created, but not sent to GitHub
          </h2>
          <p id="unsynced-issue-text" className="text-xs text-text-secondary">
            The issue is saved in Orbital. Open it and use the GitHub section to try again.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="h-8 rounded-md bg-accent px-4 text-xs font-medium text-on-accent transition-colors duration-150 ease-out hover:bg-accent-hover"
            >
              Close
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  const selectedTeam =
    teams.find((t) => (t.id || t._id) === selectedTeamId) || currentTeam;
  const selectedStatusObj = availableStatuses.find((s) => s.name === status);
  const selectedStatusCategory = selectedStatusObj?.category || "unstarted";

  return createPortal(
    <form
      onSubmit={handleSubmit}
      data-testid="issue-create-canvas"
      className="fixed inset-0 z-50 flex h-full w-full flex-col overflow-hidden bg-background text-text-primary"
    >
      {/* Top Header Bar */}
      <div className="h-14 border-b border-border px-4 md:px-6 flex items-center justify-between shrink-0 bg-surface/70 backdrop-blur-md">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          {/* Breadcrumb Hierarchy */}
          <div className="flex items-center gap-2 text-xs text-text-muted truncate">
            <span className="font-medium text-text-primary hover:text-text truncate max-w-[140px]">
              {selectedTeam?.name || "Team"}
            </span>
            <span className="opacity-40">/</span>
            <span>Issues</span>
            <span className="opacity-40">/</span>
            <h1 className="text-xs font-medium text-text-primary inline m-0 p-0">
              New issue
            </h1>
          </div>
        </div>

        {/* Right Header Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-border transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !title.trim() || !isTeamsReady || !hasValidSelectedTeam}
            className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-2 transition-colors disabled:opacity-50"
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
          <div className="h-4 w-px bg-border mx-1" />
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
            aria-label="Close modal"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-danger/10 border-b border-danger/20 text-xs text-danger shrink-0">
          {error}
        </div>
      )}

      {/* Two-Column Split Layout */}
      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-border">
        {/* Main Document Column (~75% on large screens) */}
        <div className="md:col-span-8 lg:col-span-9 h-full overflow-y-auto">
          <div className="max-w-4xl mx-auto w-full p-6 md:p-10 space-y-6">
            {/* Title Input */}
            <div>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue title..."
              aria-label="Issue title"
              className="w-full border-0 border-b border-transparent bg-transparent py-1 text-3xl font-semibold leading-tight text-text-primary transition-colors placeholder:text-text-muted focus:border-border focus:outline-none"
            />
            </div>

            {/* Description Section with TipTap Live Document Editor */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-text-muted">
                Description
              </label>
              <Suspense fallback={<div className="rounded-md border border-border bg-surface p-3 text-xs text-text-muted">Loading editor...</div>}>
                <RichDocumentEditor
                  content={description}
                  onChange={setDescription}
                  placeholder="Add a detailed description, reproduction steps, or context... (Supports # headings, **bold**, - lists, code blocks)"
                />
              </Suspense>
            </div>
          </div>
        </div>

        {/* Properties Sidebar Column (~25%) */}
        <div className="md:col-span-4 lg:col-span-3 p-6 space-y-6 bg-surface/30 text-xs overflow-y-auto h-full">
          <div className="space-y-6">
            <h3 className="text-xs font-medium text-text-muted mb-3">
              Properties
            </h3>

            {/* Team Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="issue-create-team-select"
                  className="flex items-center gap-2 text-[11px] font-medium text-text-muted"
                >
                  <Users className="h-3.5 w-3.5 text-text-muted" />
                  <span>Team</span>
                </label>
                {selectedTeam?.key && (
                  <Pill className="font-mono text-[10px] tabular-nums text-text-muted">
                    {selectedTeam.key}
                  </Pill>
                )}
              </div>
              <select
                id="issue-create-team-select"
                value={hasValidSelectedTeam ? selectedTeamId : ""}
                disabled={!isTeamsReady || teams.length === 0}
                onChange={(e) => {
                  const nextTeamId = e.target.value;
                  setSelectedTeamId(nextTeamId);
                  setStatus("");
                  // Keep only what the new team can use.
                  setSelectedLabelIds((prev) => prev.filter((label) => {
                    const labelId = typeof label === "object" ? label.id || label._id : label;
                    const teamId = workspaceLabels.find((l) => (l.id || l._id) === labelId)?.teamId;
                    return !teamId || teamId === nextTeamId;
                  }));
                  setAssigneeId((prev) =>
                    assignableMembers(workspaceMembers, nextTeamId)
                      .some((m) => (m.user?.id || m.id) === prev) ? prev : "");
                }}
                className="w-full h-8 px-3 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
              >
                {!isTeamsReady && !teamsError ? (
                  <option value="">Loading teams</option>
                ) : teamsError ? (
                  <option value="">Unable to load teams</option>
                ) : teams.length === 0 ? (
                  <option value="" disabled>
                    No teams available
                  </option>
                ) : (
                  teams.map((t) => {
                    const tId = t.id || t._id;
                    return (
                      <option key={tId} value={tId}>
                        {t.key ? `${t.key} • ` : ""}
                        {t.name}
                      </option>
                    );
                  })
                )}
              </select>
              {teamsError && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-danger">
                  <span className="truncate">{teamsError}</span>
                  <button
                    type="button"
                    onClick={() => fetchTeams?.({ forceRefresh: true })}
                    className="shrink-0 font-medium text-text-primary underline hover:text-accent"
                  >
                    Retry
                  </button>
                </div>
              )}
              {isTeamsReady && teams.length === 0 && (
                <p className="text-[11px] text-text-muted">
                  Create a team in this workspace before creating an issue.
                </p>
              )}
            </div>

            {/* Status Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="issue-create-status-select"
                  className="flex items-center gap-2 text-[11px] font-medium text-text-muted"
                >
                  <CircleDot className="h-3.5 w-3.5 text-text-muted" />
                  <span>Status</span>
                </label>
                {status && (
                  <StatusPill
                    status={status}
                    category={selectedStatusCategory}
                    size="sm"
                  />
                )}
              </div>
              <select
                id="issue-create-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full h-8 px-3 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
              >
                {availableStatuses.length === 0 ? (
                  <option value="">No status</option>
                ) : (
                  availableStatuses.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} {s.category ? `(${s.category})` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Priority Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="issue-create-priority-select"
                  className="flex items-center gap-2 text-[11px] font-medium text-text-muted"
                >
                  <Flag className="h-3.5 w-3.5 text-text-muted" />
                  <span>Priority</span>
                </label>
                <PriorityBadge priority={priority} showLabel />
              </div>
              <select
                id="issue-create-priority-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full h-8 px-3 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
              >
                <option value="none">No priority</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            {/* Assignee Picker */}
            <div className="space-y-2">
              <label
                htmlFor="issue-create-assignee-select"
                className="text-text-muted text-[11px] font-medium flex items-center gap-2"
              >
                <User className="w-3.5 h-3.5 text-accent" />
                <span>Assignee</span>
              </label>
              <select
                id="issue-create-assignee-select"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full h-8 px-3 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">Unassigned</option>
                {assignableMembers(workspaceMembers, selectedTeamId).map((m) => (
                  <option
                    key={m.user?.id || m.id || m._id}
                    value={m.user?.id || m.id || m._id}
                  >
                    {m.user?.name || m.name || m.user?.email || "Member"}
                  </option>
                ))}
              </select>
            </div>

            {/* Project Picker */}
            <div className="space-y-2">
              <label
                htmlFor="issue-create-project-select"
                className="text-text-muted text-[11px] font-medium flex items-center gap-2"
              >
                <Folder className="w-3.5 h-3.5 text-accent" />
                <span>Project</span>
              </label>
              <select
                id="issue-create-project-select"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full h-8 px-3 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">No project</option>
                {missingDefaultProject && <option value={defaultProjectId}>Current project</option>}
                {filteredProjects.map((p) => (
                  <option key={p.id || p._id} value={p.id || p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Labels Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-text-muted text-[11px] font-medium flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-accent" />
                  <span>Labels</span>
                </label>
                <LabelSelector
                  selectedLabelIds={selectedLabelIds}
                  teamId={selectedTeamId}
                  onToggleLabel={handleToggleLabel}
                />
              </div>
              <div className="flex flex-wrap gap-1 min-h-[24px] pt-1">
                {selectedLabelIds.length === 0 ? (
                  <span className="text-[11px] text-text-muted/60">
                    No labels
                  </span>
                ) : (
                  selectedLabelIds.map((lblId, idx) => {
                    const resolved =
                      typeof lblId === "object" && lblId.name
                        ? lblId
                        : workspaceLabels.find(
                            (l) =>
                              (l.id || l._id) ===
                              (lblId?.id || lblId?._id || lblId),
                          ) || lblId;
                    const idString =
                      resolved?.id ||
                      resolved?._id ||
                      (typeof lblId === "string" ? lblId : `lbl-${idx}`);
                    return (
                      <LabelBadge
                        key={idString}
                        label={resolved}
                        onRemove={() => handleToggleLabel(idString)}
                      />
                    );
                  })
                )}
              </div>
            </div>

            {/* Publish to GitHub */}
            {(() => {
              const twoWayRepos = Object.entries(
                ghInstallation?.repoMappings || {},
              )
                .filter(([, cfg]) => cfg?.syncMode === "two_way")
                .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }));
              const isAdmin =
                currentWorkspace?.role === "owner" ||
                currentWorkspace?.role === "admin";
              const canPublish =
                twoWayRepos.length > 0 &&
                (ghInstallation?.settings?.publishPermission !== "admins" ||
                  isAdmin);
              if (!canPublish) return null;

              return (
                <div className="space-y-2 border-t border-border pt-4">
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] font-medium text-text-secondary">
                    <span className="flex items-center gap-2">
                      <Github className="h-3.5 w-3.5 text-text-muted" />
                      <span>Publish to GitHub</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={syncToGithub}
                      onChange={(e) => setSyncToGithub(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-border bg-background accent-accent"
                    />
                  </label>
                  {syncToGithub && (
                    <select
                      aria-label="GitHub repository"
                      value={githubRepo}
                      onChange={(e) => setGithubRepo(e.target.value)}
                      className="h-8 w-full rounded-md border border-border bg-surface px-3 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
                    >
                      {twoWayRepos.map(([repo]) => (
                        <option key={repo} value={repo}>
                          {repo}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </form>,
    document.body,
  );
}

export default IssueCreateModal;
