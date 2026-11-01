import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  List,
  LayoutGrid,
  Plus,
  Search,
  CheckCircle2,
  X,
  Tag,
} from 'lucide-react';
import { useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';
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
  const { currentWorkspace } = useWorkspace();
  const { teams, currentTeam } = useTeam();
  const resolvedTeamParam = teamId || paramTeamId || teamKey;
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [workspaceLabels, setWorkspaceLabels] = useState([]);

  const {
    issues,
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
  } = useIssues();

  const loadLabels = useCallback(async () => {
    if (!currentWorkspace?.id) return;
    try {
      const res = await api.get(`/workspaces/${currentWorkspace.id}/labels`);
      setWorkspaceLabels(Array.isArray(res) ? res : res?.data || []);
    } catch (err) {
      console.error('Failed to load labels:', err);
      setWorkspaceLabels([]);
    }
  }, [currentWorkspace?.id]);

  useEffect(() => {
    loadLabels();
  }, [loadLabels]);

  // Synchronize URL issueIdentifier with activeIssue
  useEffect(() => {
    if (issueIdentifier) {
      const idUpper = issueIdentifier.toUpperCase();
      if (
        activeIssue?.identifier?.toUpperCase() === idUpper ||
        activeIssue?.id === issueIdentifier ||
        activeIssue?._id === issueIdentifier
      ) {
        return;
      }

      const found = issues.find(
        (i) =>
          i.identifier?.toUpperCase() === idUpper ||
          i.id === issueIdentifier ||
          i._id === issueIdentifier
      );

      if (found) {
        setActiveIssue(found);
      } else {
        let isMounted = true;
        api
          .get(`/issues/${issueIdentifier}`)
          .then((res) => {
            const issueData = res?.issue || res;
            if (isMounted && issueData) {
              setActiveIssue(issueData);
            }
          })
          .catch((err) => {
            console.error('Failed to load issue by deep-link:', err);
          });

        return () => {
          isMounted = false;
        };
      }
    } else if (!issueIdentifier && activeIssue) {
      setActiveIssue(null);
    }
  }, [issueIdentifier, issues, activeIssue, setActiveIssue]);

  // Handle scope and team synchronization
  useEffect(() => {
    if (scope === 'my-issues') {
      if (user?.id) {
        setAssigneeFilter((prev) => (prev !== user.id ? user.id : prev));
      }
    } else if (scope === 'all') {
      setAssigneeFilter((prev) => (prev ? '' : prev));
      setTeamFilter((prev) => (prev ? '' : prev));
    } else if (resolvedTeamParam && teams && teams.length > 0) {
      const normalized = String(resolvedTeamParam).toUpperCase();
      const matched = teams.find(
        (t) => t.key?.toUpperCase() === normalized || t.id === resolvedTeamParam
      );
      const targetTeamId = matched?.id || resolvedTeamParam;
      setTeamFilter((prev) => (prev !== targetTeamId ? targetTeamId : prev));
    }
  }, [scope, user?.id, resolvedTeamParam, teams, setAssigneeFilter, setTeamFilter]);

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

  const getPageTitle = () => {
    if (scope === 'my-issues') return 'My Issues';
    if (scope === 'team' || teamFilter) {
      const activeTeamObj = teams.find((t) => t.id === (teamId || teamFilter)) || currentTeam;
      return activeTeamObj ? `${activeTeamObj.name} Issues` : 'Team Issues';
    }
    return 'All Issues';
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-medium text-text-primary tracking-tight">{getPageTitle()}</h1>
              <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-surface border border-border text-text-muted">
                {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
              </span>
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
            onClick={() => setLabelModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface hover:bg-surface-hover border border-border text-text text-xs font-medium transition-colors shadow-sm"
          >
            <Tag className="w-3.5 h-3.5 text-accent" />
            <span>Labels</span>
          </button>

          <button
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent/90 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New issue</span>
          </button>
        </div>
      </div>

      {/* Filter and View Switcher Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface/30 p-2 rounded-lg border border-border">
        {/* Search & Select Filters */}
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Input */}
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by title or ID..."
              className="w-full pl-8 pr-7 py-1.5 bg-surface border border-border rounded-md text-xs text-text placeholder-text-muted/60 focus:outline-none focus:border-accent"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Team Filter (when not scoped to a single team already) */}
          {scope !== 'team' && teams.length > 0 && (
            <div className="flex items-center">
              <select
                value={teamFilter || ''}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="bg-surface border border-border rounded-md px-2.5 py-1.5 text-xs text-text focus:outline-none focus:border-accent"
              >
                <option value="">All teams</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.key})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="bg-surface border border-border rounded-md px-2.5 py-1.5 text-xs text-text focus:outline-none focus:border-accent"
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
            className="bg-surface border border-border rounded-md px-2.5 py-1.5 text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="">All statuses</option>
            <option value="Backlog">Backlog</option>
            <option value="Todo">Todo</option>
            <option value="In Progress">In Progress</option>
            <option value="Done">Done</option>
            <option value="Canceled">Canceled</option>
          </select>

          {/* Label Filter */}
          {workspaceLabels.length > 0 && (
            <select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="bg-surface border border-border rounded-md px-2.5 py-1.5 text-xs text-text focus:outline-none focus:border-accent"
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
              onClick={clearAllFilters}
              className="text-xs text-text-muted hover:text-accent flex items-center gap-1 px-2 py-1 rounded hover:bg-surface transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Views & Switcher */}
        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          <SavedViewSelector
            currentFilters={{
              priority: priorityFilter || undefined,
              status: statusFilter || undefined,
              labelId: labelFilter || undefined,
              teamId: teamFilter || undefined,
              q: searchQuery || undefined,
            }}
            onApplyView={({ filters }) => {
              if (filters.priority !== undefined) setPriorityFilter(filters.priority || '');
              if (filters.status !== undefined) setStatusFilter(filters.status || '');
              if (filters.labelId !== undefined) setLabelFilter(filters.labelId || '');
              if (filters.teamId !== undefined) setTeamFilter(filters.teamId || '');
              if (filters.q !== undefined) setSearchQuery(filters.q || '');
            }}
          />

          {/* View Switcher: List vs Board */}
          <div className="flex items-center bg-surface border border-border rounded-md p-0.5 shrink-0">
          <button
            onClick={() => setViewMode('list')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              viewMode === 'list'
                ? 'bg-surface-active text-text-primary border border-border/60 shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
          <button
            onClick={() => setViewMode('board')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              viewMode === 'board'
                ? 'bg-surface-active text-text-primary border border-border/60 shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Board</span>
          </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div>
        {viewMode === 'list' ? <IssueListView /> : <IssueBoardView />}
      </div>

      {/* Modals */}
      <IssueCreateModal
        isOpen={createModalOpen}
        defaultTeamId={teamId || teamFilter || currentTeam?.id}
        onClose={() => setCreateModalOpen(false)}
      />

      {activeIssue && (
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
              const parentPath = location.pathname.replace(new RegExp(`/${issueIdentifier}$`), '');
              navigate(parentPath || (workspaceSlug ? `/${workspaceSlug}/issues` : '/issues'));
            }
          }}
        />
      )}

      <LabelManagerModal
        isOpen={labelModalOpen}
        onClose={() => {
          setLabelModalOpen(false);
          loadLabels();
        }}
      />
    </div>
  );
}

export default IssuesMainView;
