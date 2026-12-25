import React, { useMemo } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { Plus, User as UserIcon, Loader2, FolderKanban } from 'lucide-react';
import { useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';
import {
  KanbanProvider,
  KanbanBoard,
  KanbanHeader,
  KanbanCards,
  KanbanCard,
  Pill,
  PillIndicator,
  StatusIndicator,
  AvatarStack,
} from '../../components/kibo-ui/index.js';

const DEFAULT_COLUMNS = [
  { name: 'Backlog', category: 'backlog', color: '#6E7681' },
  { name: 'Todo', category: 'unstarted', color: '#E3B341' },
  { name: 'In Progress', category: 'started', color: '#F0883E' },
  { name: 'Done', category: 'completed', color: '#3FB950' },
  { name: 'Canceled', category: 'canceled', color: '#8B949E' },
];

export function IssueBoardView() {
  const navigate = useNavigate();
  const location = useLocation();
  const { issueIdentifier } = useParams();
  const { issues, loading, setActiveIssue, updateIssue, setCreateModalOpen } = useIssues();
  const { currentTeam } = useTeam();
  const cleanPath = issueIdentifier
    ? location.pathname.replace(new RegExp(`/${issueIdentifier}$`), '')
    : location.pathname.replace(/\/$/, '');
  const basePath = cleanPath || '/issues';

  const columns = useMemo(
    () =>
      currentTeam?.statuses && currentTeam.statuses.length > 0
        ? currentTeam.statuses
        : DEFAULT_COLUMNS,
    [currentTeam?.statuses]
  );

  if (loading && issues.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20 text-text-muted">
        <Loader2 className="h-5 w-5 animate-spin text-accent" />
        <span className="text-xs">Loading board</span>
      </div>
    );
  }

  const getIssuesForColumn = (col) =>
    issues.filter((issue) => {
      if (issue.status && issue.status.toLowerCase() === col.name.toLowerCase()) {
        return true;
      }
      if (issue.statusCategory && issue.statusCategory === col.category) {
        return true;
      }
      return false;
    });

  const handleStatusChange = async (e, issueId, newStatus) => {
    e.stopPropagation();
    try {
      await updateIssue(issueId, { status: newStatus });
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!active || !over) return;

    const issueId = active.id;
    const targetColumnName = String(over.id);
    const activeIssue =
      active.data?.current?.issue ||
      issues.find((item) => (item.id || item._id) === issueId);

    if (!activeIssue) return;
    if (
      activeIssue.status &&
      activeIssue.status.toLowerCase() === targetColumnName.toLowerCase()
    ) {
      return;
    }

    const isValidColumn = columns.some((col) => col.name === targetColumnName);
    if (!isValidColumn) return;

    try {
      await updateIssue(issueId, { status: targetColumnName });
    } catch (err) {
      console.error('Failed to move issue:', err);
    }
  };

  const renderDragOverlay = (activeItem) => {
    const issue = activeItem?.data?.current?.issue;
    if (!issue) return null;

    return (
      <div className="w-68 rounded-md border border-accent bg-surface p-3 shadow-xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-muted">
            {issue.identifier || 'ISSUE'}
          </span>
          <PriorityBadge priority={issue.priority} showLabel={false} />
        </div>
        <h4 className="line-clamp-2 text-xs font-medium leading-relaxed text-text-primary">
          {issue.title}
        </h4>
      </div>
    );
  };

  return (
    <KanbanProvider onDragEnd={handleDragEnd} renderDragOverlay={renderDragOverlay}>
      {columns.map((col) => {
        const columnIssues = getIssuesForColumn(col);

        return (
          <KanbanBoard key={col.id || col.name} id={col.name}>
            <KanbanHeader>
              <div className="flex items-center gap-2 min-w-0">
                <StatusIndicator color={col.color || '#8B7CFF'} />
                <span className="truncate text-xs font-medium text-text-primary">
                  {col.name}
                </span>
                <Pill className="px-1.5 py-0 font-mono text-[10px] tabular-nums text-text-muted">
                  {columnIssues.length}
                </Pill>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                title={`Add issue to ${col.name}`}
                aria-label={`Add issue to ${col.name}`}
                className="flex h-6 w-6 items-center justify-center rounded text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </KanbanHeader>

            <KanbanCards className="min-h-[120px]">
              {columnIssues.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-border text-[11px] text-text-muted">
                  No issues
                </div>
              ) : (
                columnIssues.map((issue) => {
                  const issueId = issue.id || issue._id;
                  const assignee = issue.assigneeId || issue.assignee || null;
                  const assigneeName = assignee?.name || null;

                  return (
                    <KanbanCard
                      key={issueId}
                      id={issueId}
                      data={{ issue }}
                      onClick={() => {
                        setActiveIssue(issue);
                        navigate(`${basePath}/${issue.identifier || issue.id}`);
                      }}
                    >
                      {/* Top row: Identifier, GitHub badge, and Priority */}
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-muted transition-colors group-hover:text-text-primary">
                            {issue.identifier || 'ISSUE'}
                          </span>
                          {issue.links?.length > 0 && (() => {
                            const ghLink = issue.links.find((l) => l.provider === 'github') || issue.links[0];
                            return (
                              <Pill
                                title={ghLink.syncError || `Synced with ${ghLink.externalId}`}
                                className="px-1.5 py-0 font-mono text-[10px] tabular-nums text-text-secondary"
                              >
                                <StatusIndicator
                                  color={ghLink.syncError ? '#F0883E' : '#3FB950'}
                                />
                                <span>#{ghLink.issueNumber || ghLink.externalId?.split('#')[1] || 'GH'}</span>
                              </Pill>
                            );
                          })()}
                        </div>
                        <PriorityBadge priority={issue.priority} showLabel={false} />
                      </div>

                      {/* Title */}
                      <h4 className="mb-2 line-clamp-2 text-xs font-medium leading-relaxed text-text-primary">
                        {issue.title}
                      </h4>

                      {/* Project */}
                      {issue.projectId && (
                        <div className="mb-2">
                          <Pill className="px-1.5 py-0 text-[10px] font-normal text-text-secondary">
                            <PillIndicator variant="accent" />
                            <FolderKanban className="h-3 w-3 text-text-muted" />
                            <span className="max-w-[140px] truncate">
                              {issue.projectId.name}
                            </span>
                          </Pill>
                        </div>
                      )}

                      {/* Labels */}
                      {issue.labelIds && issue.labelIds.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1">
                          {issue.labelIds.map((lbl) => (
                            <LabelBadge key={lbl.id || lbl._id} label={lbl} size="sm" />
                          ))}
                        </div>
                      )}

                      {/* Footer: Quick Status Switcher & Assignee */}
                      <div className="flex items-center justify-between gap-2 border-t border-border pt-2 text-[11px]">
                        <select
                          aria-label={`Change status for ${issue.identifier || issue.title}`}
                          value={issue.status}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            handleStatusChange(e, issueId, e.target.value)
                          }
                          className="cursor-pointer border-0 bg-transparent py-0 pl-0 pr-4 text-[11px] text-text-muted transition-colors hover:text-text-primary focus:outline-none focus:ring-0"
                        >
                          {columns.map((c) => (
                            <option
                              key={c.name}
                              value={c.name}
                              className="bg-surface text-text-primary"
                            >
                              {c.name}
                            </option>
                          ))}
                        </select>

                        {assigneeName ? (
                          <AvatarStack items={[assignee]} max={1} size="sm" />
                        ) : (
                          <span
                            title="Unassigned"
                            className="text-text-muted/60"
                          >
                            <UserIcon className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </KanbanCard>
                  );
                })
              )}
            </KanbanCards>
          </KanbanBoard>
        );
      })}
    </KanbanProvider>
  );
}

export default IssueBoardView;
