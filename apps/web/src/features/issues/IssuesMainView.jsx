import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  List,
  LayoutGrid,
  Plus,
  Search,
  CheckCircle2,
  Loader2,
  X,
  Tag,
} from 'lucide-react';
import { issueTeamId, useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';
import { Pill } from '../../components/kibo-ui/index.js';
import { issueWorkflow } from './issueWorkflow.js';
import { IssueListView } from './IssueListView.jsx';
import { IssueBoardView } from './IssueBoardView.jsx';
import { IssueCreateModal } from './IssueCreateModal.jsx';
import { IssueDetailModal } from './IssueDetailModal.jsx';
import { LabelManagerModal } from '../labels/LabelManagerModal.jsx';
import { SavedViewSelector } from './SavedViewSelector.jsx';

export function IssuesMainView({ scope = 'all', teamId = null }) {
  const { workspaceSlug, teamKey, teamId: paramTeamId, issueIdentifier } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentWorkspace, fetchWorkspaceLabels } = useWorkspace();
  const { teams, currentTeam, loading: teamsLoading, error: teamsError, fetchTeams } = useTeam();
  const resolvedTeamParam = teamId || paramTeamId || teamKey;
  const routeTeam = scope === 'team' && teams.find(
    (t) => t.id === resolvedTeamParam || t.key?.toUpperCase() === resolvedTeamParam?.toUpperCase()
  );
  const unresolvedTeam = scope === 'team' && !routeTeam;
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [workspaceLabels, setWorkspaceLabels] = useState([]);
  const [deepLinkState, setDeepLinkState] = useState('idle'); // 'idle' | 'loading' | 'missing' | 'error'
  const [deepLinkError, setDeepLinkError] = useState(null);
  const [deepLinkRetryNonce, setDeepLinkRetryNonce] = useState(0);

  const {
    issues,
    updateIssue,
    loadError,
    fetchIssues,
    viewMode,
    setViewMode,
    activeIssue,
    setActiveIssue,
    createModalOpen,
    setCreateModalOpen,
    searchQuery,
    setSearchQuery,
    teamFilter,
    setTeamFilter,
    priorityFilter,
    setPriorityFilter,
    statusFilter,
    setStatusFilter,
    assigneeFilter,
    setAssigneeFilter,
    labelFilter,
    setLabelFilter,
    page = 1,
    setPage = () => {},
    limit = 50,
    setLimit = () => {},
    pagination = { total: issues.length, page: 1, limit: 50, totalPages: 1 },
  } = useIssues();

  const [creation, setCreation] = useState(null);
  const [moveError, setMoveError] = useState('');
  const selectedTeam = routeTeam || teams.find((team) => team.id === teamFilter)
    || teams.find((team) => team.id === currentTeam?.id) || currentTeam || teams[0];
  const { groups, statusesFor } = issueWorkflow(teams, selectedTeam, routeTeam || teamFilter, issues);

  const changeStatus = async (issue, name) => {
    setMoveError('');
    const target = statusesFor(issue).find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (!target) {
      setMoveError('This team does not use that status. Choose a status from its workflow.');
      return;
    }
    if (target.name.toLowerCase() === issue.status?.toLowerCase()) return;
    try {
      await updateIssue(issue.id || issue._id, { status: target.name });
    } catch {
      setMoveError('Could not update the issue status. Try again.');
    }
  };

  const handleDragEnd = ({ active, over }) => {
    if (!active || !over) return;
    const issue = issues.find((item) => (item.id || item._id) === active.id);
    if (issue) return changeStatus(issue, String(over.id));
  };

  const onCreate = ({ teamId, name }) => {
    setCreation({ teamId, status: name });
    setCreateModalOpen(true);
  };

  const loadLabels = useCallback(async (force = false) => {
    if (!currentWorkspace?.id) return;
    try {
      if (typeof fetchWorkspaceLabels === 'function') {
        const list = await fetchWorkspaceLabels({
          workspaceId: currentWorkspace.id,
          forceRefresh: force,
        });
        setWorkspaceLabels(Array.isArray(list) ? list : []);
      } else {
        const res = await api.get(`/workspaces/${currentWorkspace.id}/labels`);
        setWorkspaceLabels(Array.isArray(res) ? res : res?.data || []);
      }
    } catch (err) {
      console.error('Failed to load labels:', err);
      setWorkspaceLabels([]);
    }
  }, [currentWorkspace?.id, fetchWorkspaceLabels]);

  useEffect(() => {
    loadLabels();
  }, [loadLabels]);

  // Synchronize URL issueIdentifier with activeIssue
  useEffect(() => {
    if (!issueIdentifier || unresolvedTeam) {
      setDeepLinkState('idle');
      setDeepLinkError(null);
      if (activeIssue) {
        setActiveIssue(null);
      }
      return;
    }

    const idUpper = issueIdentifier.toUpperCase();
    if (activeIssue && routeTeam && issueTeamId(activeIssue) !== routeTeam.id) {
      setActiveIssue(null);
      setDeepLinkState('missing');
      return;
    }
    if (
      activeIssue?.identifier?.toUpperCase() === idUpper ||
      activeIssue?.id === issueIdentifier ||
      activeIssue?._id === issueIdentifier
    ) {
      setDeepLinkState('idle');
      setDeepLinkError(null);
      return;
    }

    const found = issues.find(
      (i) =>
        i.identifier?.toUpperCase() === idUpper ||
        i.id === issueIdentifier ||
        i._id === issueIdentifier
    );

    if (found && (!routeTeam || issueTeamId(found) === routeTeam.id)) {
      setDeepLinkState('idle');
      setDeepLinkError(null);
      setActiveIssue(found);
      return;
    }

    if (!currentWorkspace?.id) {
      setDeepLinkState('loading');
      setDeepLinkError(null);
      return;
    }

    let cancelled = false;
    setDeepLinkState('loading');
    setDeepLinkError(null);

    const wsQuery = `?workspaceId=${encodeURIComponent(currentWorkspace.id)}`;
    api
      .get(`/issues/${issueIdentifier}${wsQuery}`)
      .then((res) => {
        if (cancelled) return;
        const issueData = res?.issue || res;
        if (issueData && (!routeTeam || issueTeamId(issueData) === routeTeam.id)) {
          setDeepLinkState('idle');
          setActiveIssue(issueData);
        } else {
          setDeepLinkState('missing');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 404) {
          setDeepLinkState('missing');
          setDeepLinkError(null);
        } else {
          setDeepLinkState('error');
          setDeepLinkError(err?.message || 'Failed to load issue.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    issueIdentifier,
    unresolvedTeam,
    routeTeam?.id,
    issues,
    activeIssue,
    setActiveIssue,
    currentWorkspace?.id,
    deepLinkRetryNonce,
  ]);

  // Handle scope and team synchronization
  useEffect(() => {
    setAssigneeFilter(scope === 'my-issues' ? user?.id || '' : '');
    setTeamFilter(() => routeTeam?.id || '');
  }, [scope, user?.id, routeTeam?.id, setAssigneeFilter, setTeamFilter]);

  if (unresolvedTeam) {
    if (teamsLoading) return <p role="status" className="p-4 text-xs text-text-muted">Loading team</p>;
    return (
      <div role="alert" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-xs">
        <span>{teamsError ? 'Could not load teams. Check your connection.' : 'Team not found in this workspace.'}</span>
        <button type="button"
          onClick={() => teamsError ? fetchTeams({ forceRefresh: true }) : navigate(`/${workspaceSlug || currentWorkspace.slug}/issues`)}
          className="h-8 rounded-md border border-border px-3 transition-colors duration-150 ease-out hover:bg-surface-hover">
          {teamsError ? 'Retry' : 'View all issues'}
        </button>
      </div>
    );
  }

  const hasActiveFilters =
    searchQuery ||
    (scope !== 'team' && teamFilter) ||
    priorityFilter ||
    statusFilter ||
    labelFilter ||
    (scope !== 'my-issues' && assigneeFilter);

  const clearAllFilters = () => {
    setSearchQuery('');
    setPriorityFilter('');
    setStatusFilter('');
    setLabelFilter('');
    if (scope !== 'team') {
      setTeamFilter('');
    }
    if (scope !== 'my-issues') {
      setAssigneeFilter('');
    }
  };

  const parentListPath = issueIdentifier
    ? location.pathname.replace(
        new RegExp(`/${issueIdentifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
        ''
      ) || (workspaceSlug ? `/${workspaceSlug}/issues` : '/issues')
    : workspaceSlug
      ? `/${workspaceSlug}/issues`
      : '/issues';

  const matchesRouteIssue =
    !issueIdentifier ||
    activeIssue?.identifier?.toUpperCase() === issueIdentifier.toUpperCase() ||
    activeIssue?.id === issueIdentifier ||
    activeIssue?._id === issueIdentifier;

  const getPageTitle = () => {
    if (scope === 'my-issues') return 'My Issues';
    if (routeTeam) return `${routeTeam.name} Issues`;
    if (teamFilter) {
      const activeTeamObj = teams.find((t) => t.id === (teamId || teamFilter)) || currentTeam;
      return activeTeamObj ? `${activeTeamObj.name} Issues` : 'Team Issues';
    }
    return 'All Issues';
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-accent">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-medium tracking-tight text-text-primary">
                {getPageTitle()}
              </h1>
              {!loadError && <Pill className="font-mono text-[11px] tabular-nums text-text-muted">
                {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
              </Pill>}
            </div>
            <p className="text-xs text-text-muted">
              {scope === 'my-issues'
                ? 'Tasks assigned to you across all teams'
                : 'Track, organize, and manage work items'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLabelModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            <Tag className="h-3.5 w-3.5 text-text-muted" />
            <span>Labels</span>
          </button>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New issue</span>
          </button>
        </div>
      </div>

      {/* Filter and View Switcher Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-2 md:flex-row md:items-center">
        {/* Search & Select Filters */}
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by title or ID..."
              className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-7 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted transition-colors hover:text-text-primary"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Team Filter (when not scoped to a single team already) */}
          {scope !== 'team' && teams.length > 0 && (
            <select
              value={teamFilter || ''}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter by team"
              className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
            >
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.key})
                </option>
              ))}
            </select>
          )}

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="none">No priority</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All statuses</option>
            {groups.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {/* Label Filter */}
          {workspaceLabels.length > 0 && (
            <select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              aria-label="Filter by label"
              className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
            >
              <option value="">All labels</option>
              {workspaceLabels.map((lbl) => (
                <option key={lbl.id || lbl._id} value={lbl.id || lbl._id}>
                  {lbl.name}
                </option>
              ))}
            </select>
          )}

          {/* Reset Filters button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
            >
              <X className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Views & Switcher */}
        <div className="flex shrink-0 items-center gap-2 self-start md:self-auto">
          <SavedViewSelector
            currentFilters={{
              priority: priorityFilter || undefined,
              status: statusFilter || undefined,
              labelId: labelFilter || undefined,
              teamId: teamFilter || undefined,
              q: searchQuery || undefined,
            }}
            onApplyView={({ filters }) => {
              setPriorityFilter(filters.priority || '');
              setStatusFilter(filters.status || '');
              setLabelFilter(filters.labelId || '');
              setTeamFilter(routeTeam?.id || filters.teamId || '');
              setSearchQuery(filters.q || '');
              setPage(1);
            }}
          />

          {/* View Switcher: List vs Board */}
          <div className="flex shrink-0 items-center rounded-md border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-surface-active text-text-primary'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'board'
                  ? 'bg-surface-active text-text-primary'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Board</span>
            </button>
          </div>
        </div>
      </div>

      {moveError && <p role="alert" className="px-4 py-2 text-xs text-danger">{moveError}</p>}

      {/* Main Content Area */}
      <div>
        {issueIdentifier && deepLinkState === 'loading' ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-surface p-12 text-xs text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-accent" />
            <span>Loading issue</span>
          </div>
        ) : issueIdentifier && deepLinkState === 'missing' ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface p-12 text-center">
            <p className="text-sm font-medium text-text-primary">Issue not found</p>
            <p className="text-xs text-text-muted">
              <span className="font-mono tabular-nums">{issueIdentifier}</span> does not exist or you do not have access to it.
            </p>
            <Link
              to={parentListPath}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
            >
              Back to issues
            </Link>
          </div>
        ) : issueIdentifier && deepLinkState === 'error' ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface p-12 text-center">
            <p className="text-sm font-medium text-text-primary">Unable to load issue</p>
            <p className="text-xs text-danger">
              {deepLinkError || 'A network error occurred while loading this issue.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDeepLinkRetryNonce((n) => n + 1)}
                className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Retry
              </button>
              <Link
                to={parentListPath}
                className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
              >
                Back to issues
              </Link>
            </div>
          </div>
        ) : loadError ? (
          <div role="alert" className="flex items-center justify-center gap-3 rounded-lg border border-border bg-surface p-4 text-xs">
            <span>{loadError}</span>
            <button type="button" onClick={fetchIssues}
              className="h-8 rounded-md border border-border px-3 transition-colors duration-150 ease-out hover:bg-surface-hover">
              Retry
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <IssueListView groups={groups} handleDragEnd={handleDragEnd} onCreate={onCreate} />
        ) : (
          <IssueBoardView groups={groups} statusesFor={statusesFor} handleDragEnd={handleDragEnd} changeStatus={changeStatus} onCreate={onCreate} />
        )}
      </div>

      {/* Pagination & Page Size */}
      {(pagination.total > 0 || issues.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-text-muted">
          <div className="flex items-center gap-2">
            <label htmlFor="issues-per-page">Per page</label>
            <select
              id="issues-per-page"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="h-8 rounded-md border border-border bg-surface px-2 font-mono text-xs tabular-nums text-text-primary focus:border-accent focus:outline-none"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span className="font-mono tabular-nums">
              {pagination.total} total
            </span>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-md border border-border bg-surface px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono tabular-nums text-text-secondary">
                Page {page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="h-8 rounded-md border border-border bg-surface px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <IssueCreateModal
        isOpen={createModalOpen}
        defaultTeamId={creation?.teamId || selectedTeam?.id}
        defaultStatus={creation?.status}
        onClose={() => {
          setCreation(null);
          setCreateModalOpen(false);
        }}
      />

      {activeIssue && matchesRouteIssue && (!routeTeam || issueTeamId(activeIssue) === routeTeam.id) && (
        <IssueDetailModal
          issue={activeIssue}
          issues={issues}
          onNavigateIssue={(nextIssue) => {
            setActiveIssue(nextIssue);
            const slug = workspaceSlug || currentWorkspace?.slug;
            if (slug) {
              navigate(`/${slug}/issues/${nextIssue.identifier || nextIssue.id}`);
            } else {
              navigate(`/issues/${nextIssue.identifier || nextIssue.id}`);
            }
          }}
          onClose={() => {
            setActiveIssue(null);
            if (issueIdentifier) {
              navigate(parentListPath);
            }
          }}
        />
      )}

      <LabelManagerModal
        isOpen={labelModalOpen}
        onClose={() => {
          setLabelModalOpen(false);
          loadLabels(true);
        }}
      />
    </div>
  );
}

export default IssuesMainView;
