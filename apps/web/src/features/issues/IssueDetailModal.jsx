import { createPortal } from 'react-dom';
import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import {
  X,
  Trash2,
  Loader2,
  Check,
  Link2,
  ChevronUp,
  ChevronDown,
  CircleDot,
  Flag,
  User,
  Folder,
  Tag,
  Github,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useIssues } from './IssueContext.jsx';
import { canDeleteRecord, assignableMembers } from '../../lib/access.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { LabelSelector } from '../labels/LabelSelector.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';
import { IssueActivityTimeline } from '../comments/IssueActivityTimeline.jsx';
import { AcceptanceCriteriaList } from './AcceptanceCriteriaList.jsx';
import { StatusPill } from './StatusPill.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { AvatarStack, Pill, Status, StatusIndicator, StatusLabel } from '../../components/kibo-ui/index.js';
const RichDocumentEditor = React.lazy(() =>
  import('../../components/common/RichDocumentEditor.jsx')
);

export function IssueDetailModal(props) {
  return props.issue ? <IssueDetails key={props.issue.id || props.issue._id} {...props} /> : null;
}

function IssueDetails({
  issue,
  onClose,
  issues = [],
  onNavigateIssue = null,
}) {
  const { updateIssue, deleteIssue, issues: contextIssues = [] } = useIssues() || {};
  const { user } = useAuth() || {};
  const { teams = [] } = useTeam() || {};
  const {
    currentWorkspace,
    workspaceMembers = [],
    workspaceLabels = [],
    workspaceProjects = [],
    fetchWorkspaceMembers,
    fetchWorkspaceLabels,
    fetchWorkspaceProjects,
  } = useWorkspace() || {};

  const issueId = issue?.id || issue?._id;
  const [titleDraft, setTitle] = useState(null);
  const [descriptionDraft, setDescription] = useState(null);
  const title = titleDraft ?? issue.title ?? '';
  const description = descriptionDraft ?? issue.description ?? '';
  const [criteriaSaving, setCriteriaSaving] = useState(false);
  const pendingSaves = useRef(0);
  const [status, setStatus] = useState(issue?.status || '');
  const [priority, setPriority] = useState(issue?.priority || 'none');
  const [assigneeId, setAssigneeId] = useState(
    issue?.assigneeId?.id ||
    issue?.assigneeId?._id ||
    (typeof issue?.assigneeId === 'string' ? issue?.assigneeId : '') ||
    issue?.assignee?.id ||
    ''
  );
  const [projectId, setProjectId] = useState(
    issue?.projectId?.id ||
    issue?.projectId?._id ||
    (typeof issue?.projectId === 'string' ? issue?.projectId : '') ||
    issue?.projectId ||
    ''
  );
  const [labels, setLabels] = useState(issue?.labelIds || []);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [ghLinks, setGhLinks] = useState(issue?.links || []);
  const [ghInstallation, setGhInstallation] = useState(null);
  const [pushRepo, setPushRepo] = useState('');
  const [ghBusy, setGhBusy] = useState(false);
  const [ghError, setGhError] = useState(null);
  const [error, setError] = useState(null);
  const copyTimerRef = useRef(null);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Issues navigation list
  const issueList = issues && issues.length > 0 ? issues : (contextIssues || []);
  const currentIndex = issueList.findIndex(
    (i) => i.id === issue?.id || (i.identifier && i.identifier === issue?.identifier)
  );
  const hasNav = issueList.length > 1 && currentIndex !== -1;
  const prevIssue = hasNav && currentIndex > 0 ? issueList[currentIndex - 1] : null;
  const nextIssue = hasNav && currentIndex < issueList.length - 1 ? issueList[currentIndex + 1] : null;

  const navigateTo = (targetIssue) => {
    if (!targetIssue) return;
    if (onNavigateIssue) {
      onNavigateIssue(targetIssue);
    }
  };

  useEffect(() => {
    if (!saving) {
      setStatus(issue.status || '');
      setPriority(issue.priority || 'none');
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
  }, [issue, saving]);

  // Close on Escape key (standard dialog behavior)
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

  // Filter projects by issue team from cached workspace projects
  const issueTeamId = issue?.teamId?.id || issue?.teamId?._id || issue?.teamId;
  const filteredProjects = useMemo(() => {
    if (!issueTeamId) return workspaceProjects;
    return workspaceProjects.filter((p) => {
      const pId = p.id || p._id;
      if (projectId && pId === projectId) return true;
      const pTeamId = p.teamId?.id || p.teamId?._id || p.teamId || p.team?.id;
      return !pTeamId || pTeamId === issueTeamId;
    });
  }, [workspaceProjects, issueTeamId, projectId]);

  // Reset GitHub state whenever the active workspace changes
  useEffect(() => {
    setGhInstallation(null);
    setPushRepo('');
  }, [currentWorkspace?.id]);

  // Ensure workspace members, labels, projects, and GitHub links are loaded
  useEffect(() => {
    if (!issue || !currentWorkspace?.id) return;
    let cancelled = false;
    fetchWorkspaceMembers?.();
    fetchWorkspaceLabels?.();
    fetchWorkspaceProjects?.();
    setGhLinks(issue.links || []);
    setGhError(null);
    api
      .get(`/issues/${issueId}/links`)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.links || res?.data || [];
        setGhLinks(list);
      })
      .catch(() => {});
    api
      .get(`/workspaces/${currentWorkspace.id}/integrations/github`)
      .then((res) => {
        if (cancelled) return;
        const inst = res?.integration ?? res?.data?.integration ?? null;
        setGhInstallation(inst);
        const repos = Object.entries(inst?.repoMappings || {})
          .filter(([, mapping]) => (mapping?.syncMode || 'two_way') === 'two_way')
          .map(([repo]) => repo)
          .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
        setPushRepo((prev) => (repos.includes(prev) ? prev : repos[0] || ''));
      })
      .catch(() => {
        if (cancelled) return;
        setGhInstallation(null);
        setPushRepo('');
      });
    return () => {
      cancelled = true;
    };
  }, [issue, currentWorkspace?.id, fetchWorkspaceMembers, fetchWorkspaceLabels, fetchWorkspaceProjects]);

  if (!issue) return null;

  const team = teams.find(
    (t) => t.id === (issue.teamId?.id || issue.teamId?._id || issue.teamId)
  );
  const availableStatuses = team?.statuses || [];
  const canDelete = canDeleteRecord({
    workspace: currentWorkspace, team, user, creator: issue.creatorId,
  });
  const pushableRepos = Object.entries(ghInstallation?.repoMappings || {})
    .filter(([, mapping]) => (mapping?.syncMode || 'two_way') === 'two_way')
    .map(([repo]) => repo)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  const handleFieldUpdate = async (field, value) => {
    pendingSaves.current += 1;
    setSaveSuccess(false);
    setSaving(true);
    setError(null);
    try {
      await updateIssue(issueId, { [field]: value });
      if (field === 'description') setDescription(current => current === value ? null : current);
      if (field === 'title') setTitle(current => current?.trim() === value ? null : current);
      setSaveSuccess(true);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setSaveSuccess(false), 2000);
      return true;
    } catch (err) {
      setError(err.message || 'Could not save changes. Try again.');
      return false;
    } finally {
      pendingSaves.current -= 1;
      if (!pendingSaves.current) setSaving(false);
    }
  };

  const handleTitleBlur = () => {
    if (titleDraft !== null && title.trim() && (saving || title.trim() !== issue.title)) {
      handleFieldUpdate('title', title.trim());
    }
  };

  const handleToggleLabel = async (lblId) => {
    const currentIds = labels.map((l) => l.id || l._id || l);
    const nextIds = currentIds.includes(lblId)
      ? currentIds.filter((id) => id !== lblId)
      : [...currentIds, lblId];
    setLabels(nextIds);
    await handleFieldUpdate('labelIds', nextIds);
  };

  const handleDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete ${issue.identifier}?`)) return;
    setDeleting(true);
    try {
      if (deleteIssue) {
        await deleteIssue(issueId);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to delete issue');
      setDeleting(false);
    }
  };

  const handleCopyLink = () => {
    const slug = currentWorkspace?.slug;
    const path = slug
      ? `/${slug}/issues/${issue.identifier || issueId}`
      : `/issues/${issue.identifier || issueId}`;
    const url = `${window.location.origin}${path}`;
    if (window.navigator?.clipboard?.writeText) {
      Promise.resolve(window.navigator.clipboard.writeText(url))
        .then(() => {
          setCopiedLink(true);
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
          copyTimerRef.current = setTimeout(() => setCopiedLink(false), 2000);
        })
        .catch(() => {});
    }
  };

  const handlePushToGithub = async () => {
    if (!issueId || !pushRepo) return;
    setGhBusy(true);
    setGhError(null);
    try {
      const res = await api.post(`/issues/${issueId}/links/github`, {
        repoFullName: pushRepo,
      });
      const link = res?.link || res?.data?.link || res;
      if (link) {
        setGhLinks((prev) => [
          ...prev.filter((l) => l.externalId !== link.externalId),
          link,
        ]);
      }
    } catch (err) {
      setGhError(err.message || 'Failed to push issue to GitHub.');
    } finally {
      setGhBusy(false);
    }
  };

  const handleRetryGithubSync = async () => {
    if (!issueId) return;
    setGhBusy(true);
    setGhError(null);
    try {
      const res = await api.post(`/issues/${issueId}/links/github/retry`);
      const link = res?.link || res?.data?.link || res;
      if (link) {
        setGhLinks((prev) =>
          prev.map((l) =>
            l.id === link.id
              ? link
              : l
          )
        );
      }
    } catch (err) {
      setGhError(err.message || 'Retry failed.');
    } finally {
      setGhBusy(false);
    }
  };

  const selectedStatusObj = availableStatuses.find((s) => s.name === status);
  const selectedStatusCategory =
    selectedStatusObj?.category || issue.statusCategory || 'unstarted';
  const selectedAssigneeMember = workspaceMembers.find(
    (m) => (m.user?.id || m.id) === assigneeId
  );
  const selectedAssignee =
    selectedAssigneeMember?.user ||
    selectedAssigneeMember ||
    (assigneeId ? issue.assigneeId || issue.assignee : null);

  return createPortal(
    <div
      role="dialog" aria-modal="true" aria-label="Issue details"
      className="fixed inset-0 z-50 flex h-full w-full flex-col overflow-hidden bg-background text-text-primary"
    >
      {/* Top Header Bar */}
      <div className="h-14 border-b border-border px-4 md:px-6 flex items-center justify-between shrink-0 bg-surface/70 backdrop-blur-md">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          {/* Breadcrumb Hierarchy */}
          <div className="flex items-center gap-1.5 text-xs text-text-muted truncate">
            <span className="font-medium text-text-primary hover:text-text truncate max-w-[140px]">
              {team?.name || 'Workspace'}
            </span>
            <span className="opacity-40">/</span>
            <span>Issues</span>
            <span className="opacity-40">/</span>
          </div>

          {/* Identifier Badge & Copy Link */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Pill className="bg-surface font-mono text-xs font-medium tabular-nums text-text-primary">
              {issue.identifier}
            </Pill>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded text-text-muted hover:text-text-primary hover:bg-surface-hover border border-transparent hover:border-border transition-colors"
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

          {/* Saving / Saved Status */}
          {saving && (
            <span className="flex items-center gap-1 text-[11px] text-text-muted shrink-0">
              <Loader2 className="w-3 h-3 animate-spin text-accent" />
              <span>Saving...</span>
            </span>
          )}
          {saveSuccess && !saving && !error && (
            <span className="flex items-center gap-1 text-[11px] text-success shrink-0">
              <Check className="w-3 h-3" />
              <span>Saved</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Issue Navigation (Linear layout: "4 / 47" with Up/Down buttons) */}
          {hasNav && (
            <div className="flex items-center gap-1 mr-2 border-r border-border pr-2 md:pr-3">
              <span className="text-xs text-text-muted font-mono tabular-nums mr-1.5 select-none">
                {currentIndex + 1} / {issueList.length}
              </span>
              <button
                type="button"
                onClick={() => navigateTo(prevIssue)}
                disabled={!prevIssue}
                className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                title="Previous issue"
                aria-label="Previous issue"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo(nextIssue)}
                disabled={!nextIssue}
                className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                title="Next issue"
                aria-label="Next issue"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}

          {canDelete && <button
            onClick={handleDelete}
            disabled={deleting}
            className="p-2 rounded text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
            title="Delete issue"
          >
            <Trash2 className="w-4 h-4" />
          </button>}
          <button
            onClick={onClose}
            className="p-2 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-danger/10 border-b border-danger/20 text-xs text-danger shrink-0">
          {error}
        </div>
      )}

      {/* Content Body: Two Full-Height Columns */}
      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-border">
        {/* Main Document Column (~75% on large screens) */}
        <div className="md:col-span-8 lg:col-span-9 h-full overflow-y-auto">
          <div className="max-w-4xl mx-auto w-full p-6 md:p-10 space-y-8">
            {/* Title Input */}
            <div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleTitleBlur}
                placeholder="Issue title..."
                className="w-full text-2xl font-medium bg-transparent border-0 border-b border-transparent focus:border-border text-text-primary focus:outline-none py-1 placeholder:text-text-muted transition-colors leading-tight"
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
                  onBlur={(newDesc) => handleFieldUpdate('description', newDesc)}
                  placeholder="Add a detailed description, reproduction steps, or context... (Supports # headings, **bold**, - lists, code blocks)"
                />
              </Suspense>
            </div>

            {/* Acceptance Criteria Checklist */}
            <AcceptanceCriteriaList
              description={description}
              disabled={criteriaSaving}
              onChange={async (newDesc) => {
                setCriteriaSaving(true);
                setDescription(newDesc);
                const saved = await handleFieldUpdate('description', newDesc);
                if (!saved) setDescription(current => current === newDesc ? description : current);
                setCriteriaSaving(false);
                return saved;
              }}
            />

            {/* Activity & Comments Timeline */}
            <div className="pt-6 border-t border-border">
              <IssueActivityTimeline issueId={issueId} />
            </div>
          </div>
        </div>

        {/* Properties Sidebar Column (~25%) */}
        <div className="md:col-span-4 lg:col-span-3 p-6 space-y-6 bg-surface/30 text-xs overflow-y-auto h-full flex flex-col justify-between">
          <div className="space-y-5">
            <h3 className="text-xs font-medium text-text-muted mb-3">
              Properties
            </h3>

            {/* Status Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-text-muted">
                  <CircleDot className="h-3.5 w-3.5 text-text-muted" />
                  <span>Status</span>
                </label>
                <StatusPill status={status || 'Unstarted'} category={selectedStatusCategory} size="sm" />
              </div>
              <select
                value={status}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatus(val);
                  handleFieldUpdate('status', val);
                }}
                className="w-full h-8 px-2.5 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                {availableStatuses.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Priority Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-text-muted">
                  <Flag className="h-3.5 w-3.5 text-text-muted" />
                  <span>Priority</span>
                </label>
                <PriorityBadge priority={priority} showLabel />
              </div>
              <select
                value={priority}
                onChange={(e) => {
                  const val = e.target.value;
                  setPriority(val);
                  handleFieldUpdate('priority', val);
                }}
                className="w-full h-8 px-2.5 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="none">No priority</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            {/* Assignee Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-text-muted">
                  <User className="h-3.5 w-3.5 text-text-muted" />
                  <span>Assignee</span>
                </label>
                {selectedAssignee && (
                  <AvatarStack items={[selectedAssignee]} max={1} size="sm" />
                )}
              </div>
              <select
                value={assigneeId}
                onChange={(e) => {
                  const val = e.target.value;
                  setAssigneeId(val);
                  handleFieldUpdate('assigneeId', val || null);
                }}
                className="w-full h-8 px-2.5 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">Unassigned</option>
                {assignableMembers(workspaceMembers, issueTeamId, assigneeId).map((m) => (
                  <option key={m.user?.id || m.id} value={m.user?.id || m.id}>
                    {m.user?.name || m.name || m.user?.email || 'Member'}
                  </option>
                ))}
              </select>
            </div>

            {/* Project Picker */}
            <div className="space-y-1.5">
              <label className="text-text-muted text-[11px] font-medium flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-accent" />
                <span>Project</span>
              </label>
              <select
                value={projectId}
                onChange={(e) => {
                  const val = e.target.value;
                  setProjectId(val);
                  handleFieldUpdate('projectId', val || null);
                }}
                className="w-full h-8 px-2.5 rounded-md bg-surface border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">No project</option>
                {filteredProjects.map((p) => (
                  <option key={p.id || p._id} value={p.id || p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Labels Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-text-muted text-[11px] font-medium flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-accent" />
                  <span>Labels</span>
                </label>
                <LabelSelector
                  selectedLabelIds={labels.map((l) => l.id || l._id || l)}
                  teamId={issue.teamId?.id || issue.teamId?._id || issue.teamId}
                  onToggleLabel={handleToggleLabel}
                />
              </div>
              <div className="flex flex-wrap gap-1 min-h-[24px] pt-0.5">
                {labels.length === 0 ? (
                  <span className="text-[11px] text-text-muted/60">No labels</span>
                ) : (
                  labels.map((lbl, idx) => {
                    const resolved =
                      typeof lbl === 'object' && lbl.name
                        ? lbl
                        : workspaceLabels.find(
                            (l) => (l.id || l._id) === (lbl.id || lbl._id || lbl)
                          ) || lbl;
                    const lblId =
                      resolved?.id ||
                      resolved?._id ||
                      (typeof lbl === 'string' ? lbl : undefined);
                    return (
                      <LabelBadge
                        key={lblId || `lbl-${idx}`}
                        label={resolved}
                        onRemove={() => handleToggleLabel(lblId)}
                      />
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Linked GitHub */}
          <div className="space-y-2 border-t border-border pt-4">
            <label className="text-text-muted text-[11px] font-medium flex items-center gap-1.5">
              <Github className="w-3.5 h-3.5 text-text-muted" />
              <span>Linked GitHub</span>
            </label>

            {ghError && (
              <p className="text-[11px] text-warning">{ghError}</p>
            )}

            {ghLinks.filter((l) => l.provider === 'github').length > 0 ? (
              <div className="space-y-2">
                {ghLinks
                  .filter((l) => l.provider === 'github')
                  .map((link) => (
                    <div
                      key={link.id || link.externalId}
                      className="rounded-md border border-border bg-surface p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        {link.restricted ? (
                          <Pill className="text-[10px] text-text-secondary">Private repository</Pill>
                        ) : (
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className="min-w-0 truncate"
                          >
                            <Pill className="font-mono text-[10px] tabular-nums text-text-primary hover:border-accent">
                              #{link.issueNumber || link.externalId?.split('#')[1] || 'GH'}
                            </Pill>
                          </a>
                        )}
                        {link.syncError ? (
                          <Status status="warning">
                            <StatusIndicator />
                            <StatusLabel>Sync failed</StatusLabel>
                          </Status>
                        ) : (
                          <Status status="online">
                            <StatusIndicator />
                            <StatusLabel>Synced</StatusLabel>
                          </Status>
                        )}
                      </div>
                      <p className={link.restricted ? 'text-[11px] text-text-muted' : 'truncate font-mono text-[10px] text-text-muted'}>
                        {link.restricted
                          ? 'Only the person who connected this repository can see its details.'
                          : link.externalId}
                      </p>
                      {link.syncError && !link.restricted && (
                        <button
                          type="button"
                          onClick={handleRetryGithubSync}
                          disabled={ghBusy}
                          className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background text-[11px] font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                        >
                          {ghBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          <span>Retry sync</span>
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            ) : pushableRepos.length > 0 ? (
              <div className="space-y-2">
                <select
                  aria-label="GitHub repository to push"
                  value={pushRepo}
                  onChange={(e) => setPushRepo(e.target.value)}
                  className="h-8 w-full rounded-md border border-border bg-surface px-2 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
                >
                  {pushableRepos.map((repo) => (
                    <option key={repo} value={repo}>
                      {repo}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handlePushToGithub}
                  disabled={ghBusy || !pushRepo}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-surface text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                >
                  {ghBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Github className="h-3.5 w-3.5" />
                  )}
                  <span>Push to GitHub</span>
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-text-muted/60">No linked issues</span>
            )}
          </div>

          {/* Metadata Footer */}
          <div className="border-t border-border pt-4 mt-6 space-y-2 text-[11px] text-text-muted">
            <div className="flex items-center justify-between">
              <span>Created:</span>
              <span className="font-mono tabular-nums">{new Date(issue.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Created by:</span>
              <span className="text-text-secondary">{issue.creatorId?.name || 'User'}</span>
            </div>
            {issue.completedAt && (
              <div className="flex items-center justify-between text-success">
                <span>Completed:</span>
                <span className="font-mono tabular-nums">{new Date(issue.completedAt).toLocaleDateString()}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default IssueDetailModal;
