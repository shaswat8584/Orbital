import React, { useMemo, useState } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import {
  Inbox,
  Plus,
  User as UserIcon,
  Loader2,
  FolderKanban,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';
import {
  ListProvider,
  ListGroup,
  ListHeader,
  ListItems,
  ListItem,
  Pill,
  PillAvatar,
  StatusIndicator,
} from '../../components/kibo-ui/index.js';

const DEFAULT_GROUPS = [
  { name: 'Backlog', category: 'backlog', color: '#6E7681' },
  { name: 'Todo', category: 'unstarted', color: '#E3B341' },
  { name: 'In Progress', category: 'started', color: '#F0883E' },
  { name: 'Done', category: 'completed', color: '#3FB950' },
  { name: 'Canceled', category: 'canceled', color: '#8B949E' },
];

function formatTimestamp(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function IssueListView() {
  const navigate = useNavigate();
  const location = useLocation();
  const { issueIdentifier } = useParams();
  const { issues, loading, setActiveIssue, updateIssue, setCreateModalOpen } = useIssues();
  const { currentTeam } = useTeam() || {};
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const cleanPath = issueIdentifier
    ? location.pathname.replace(new RegExp(`/${issueIdentifier}$`), '')
    : location.pathname.replace(/\/$/, '');
  const basePath = cleanPath || '/issues';

  const baseGroups = useMemo(
    () =>
      currentTeam?.statuses && currentTeam.statuses.length > 0
        ? currentTeam.statuses
        : DEFAULT_GROUPS,
    [currentTeam?.statuses]
  );

  const groupedIssues = useMemo(() => {
    const groupsMap = new Map();

    baseGroups.forEach((group) => {
      groupsMap.set(group.name.toLowerCase(), {
        ...group,
        issues: [],
      });
    });

    issues.forEach((issue) => {
      const statusKey = (issue.status || '').toLowerCase();
      if (statusKey && groupsMap.has(statusKey)) {
        groupsMap.get(statusKey).issues.push(issue);
        return;
      }

      const categoryMatch = baseGroups.find(
        (g) => issue.statusCategory && g.category === issue.statusCategory
      );
      if (categoryMatch) {
        groupsMap.get(categoryMatch.name.toLowerCase()).issues.push(issue);
        return;
      }

      const fallbackName = issue.status || 'Todo';
      const fallbackKey = fallbackName.toLowerCase();
      if (!groupsMap.has(fallbackKey)) {
        groupsMap.set(fallbackKey, {
          name: fallbackName,
          category: issue.statusCategory || 'unstarted',
          color: '#8B7CFF',
          issues: [],
        });
      }
      groupsMap.get(fallbackKey).issues.push(issue);
    });

    return Array.from(groupsMap.values()).filter((group) => group.issues.length > 0);
  }, [baseGroups, issues]);

  const toggleGroup = (name) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!active || !over || !updateIssue) return;

    const issueId = active.id;
    const targetStatus = String(over.id);
    const activeIssue =
      active.data?.current?.issue ||
      issues.find((item) => (item.id || item._id) === issueId);

    if (!activeIssue) return;
    if (
      activeIssue.status &&
      activeIssue.status.toLowerCase() === targetStatus.toLowerCase()
    ) {
      return;
    }

    try {
      await updateIssue(issueId, { status: targetStatus });
    } catch (err) {
      console.error('Failed to update issue status:', err);
    }
  };

  if (loading && issues.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20 text-text-muted">
        <Loader2 className="h-5 w-5 animate-spin text-accent" />
        <span className="text-xs">Loading issues</span>
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-24 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface text-text-muted">
          <Inbox className="h-5 w-5" />
        </div>
        <h3 className="mb-1 text-sm font-medium text-text-primary">No issues found</h3>
        <p className="mb-4 max-w-sm text-xs text-text-muted">
          There are no issues matching your current filters or team selection.
        </p>
        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/90"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New issue</span>
        </button>
      </div>
    );
  }

  return (
    <ListProvider onDragEnd={handleDragEnd}>
      {groupedIssues.map((group) => {
        const isCollapsed = Boolean(collapsedGroups[group.name]);

        return (
          <ListGroup key={group.name} id={group.name}>
            <ListHeader
              role="button"
              tabIndex={0}
              aria-expanded={!isCollapsed}
              onClick={() => toggleGroup(group.name)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleGroup(group.name);
                }
              }}
              className="cursor-pointer transition-colors hover:bg-surface-hover"
            >
              <div className="flex items-center gap-2 min-w-0">
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                )}
                <StatusIndicator color={group.color || '#8B7CFF'} />
                <span className="truncate text-xs font-medium text-text-primary">
                  {group.name}
                </span>
                <Pill className="px-1.5 py-0 font-mono text-[10px] tabular-nums text-text-muted">
                  {group.issues.length}
                </Pill>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCreateModalOpen(true);
                }}
                title={`Add issue to ${group.name}`}
                aria-label={`Add issue to ${group.name}`}
                className="flex h-6 w-6 items-center justify-center rounded text-text-muted transition-colors hover:bg-surface-active hover:text-text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </ListHeader>

            {!isCollapsed && (
              <ListItems>
                {group.issues.map((issue) => {
                  const issueId = issue.id || issue._id;
                  const assignee = issue.assigneeId || issue.assignee || null;
                  const assigneeName = assignee?.name || null;

                  return (
                    <ListItem
                      key={issueId}
                      id={issueId}
                      data={{ issue }}
                      onClick={() => {
                        setActiveIssue(issue);
                        navigate(`${basePath}/${issue.identifier || issue.id}`);
                      }}
                      className="group flex items-center gap-3 text-xs"
                    >
                      {/* Priority */}
                      <div className="flex shrink-0 items-center justify-center">
                        <PriorityBadge priority={issue.priority} showLabel={false} />
                      </div>

                      {/* Keycap Identifier */}
                      <span className="shrink-0 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-text-muted transition-colors group-hover:text-text-primary">
                        {issue.identifier || 'ISSUE'}
                      </span>

                      {/* Title */}
                      <span className="min-w-0 flex-1 truncate font-medium text-text-primary transition-colors group-hover:text-accent">
                        {issue.title}
                      </span>

                      {/* GitHub Link Status Pill */}
                      {issue.links?.length > 0 && (() => {
                        const ghLink = issue.links.find((l) => l.provider === 'github') || issue.links[0];
                        return (
                          <Pill
                            title={ghLink.syncError || `Synced with ${ghLink.externalId}`}
                            className="hidden shrink-0 px-1.5 py-0 font-mono text-[10px] tabular-nums text-text-secondary md:inline-flex"
                          >
                            <StatusIndicator
                              color={ghLink.syncError ? '#F0883E' : '#3FB950'}
                            />
                            <span>#{ghLink.issueNumber || ghLink.externalId?.split('#')[1] || 'GH'}</span>
                          </Pill>
                        );
                      })()}

                      {/* Project */}
                      {issue.projectId && (
                        <Pill className="hidden shrink-0 px-1.5 py-0 text-[10px] font-normal text-text-secondary md:inline-flex">
                          <FolderKanban className="h-3 w-3 text-text-muted" />
                          <span className="max-w-[100px] truncate">
                            {issue.projectId.name}
                          </span>
                        </Pill>
                      )}

                      {/* Labels */}
                      {issue.labelIds && issue.labelIds.length > 0 && (
                        <div className="hidden shrink-0 items-center gap-1 sm:flex">
                          {issue.labelIds.slice(0, 2).map((lbl) => (
                            <LabelBadge key={lbl.id || lbl._id} label={lbl} size="sm" />
                          ))}
                          {issue.labelIds.length > 2 && (
                            <span className="font-mono text-[10px] tabular-nums text-text-muted">
                              +{issue.labelIds.length - 2}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Assignee */}
                      <div className="hidden w-6 shrink-0 items-center justify-center sm:flex">
                        {assigneeName ? (
                          <PillAvatar
                            src={assignee?.avatarUrl}
                            name={assigneeName}
                            title={`Assigned to ${assigneeName}`}
                            className="h-5 w-5 rounded-md"
                          />
                        ) : (
                          <UserIcon
                            className="h-3.5 w-3.5 text-text-muted/50"
                            title="Unassigned"
                          />
                        )}
                      </div>

                      {/* Updated Date */}
                      <div className="hidden w-16 shrink-0 text-right font-mono text-[11px] tabular-nums text-text-muted sm:block">
                        {formatTimestamp(issue.updatedAt || issue.createdAt)}
                      </div>
                    </ListItem>
                  );
                })}
              </ListItems>
            )}
          </ListGroup>
        );
      })}
    </ListProvider>
  );
}

export default IssueListView;
