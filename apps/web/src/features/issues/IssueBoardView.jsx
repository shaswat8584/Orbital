import React from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { useIssues } from './IssueContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';
import { Plus, User as UserIcon, Loader2, FolderKanban } from 'lucide-react';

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

  if (loading && issues.length === 0) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-text-muted">
        <Loader2 className="w-6 h-6 animate-spin text-accent" />
        <span className="text-xs">Loading board...</span>
      </div>
    );
  }

  // Determine columns: use currentTeam's custom statuses if available, else default columns
  const columns =
    currentTeam?.statuses && currentTeam.statuses.length > 0
      ? currentTeam.statuses
      : DEFAULT_COLUMNS;

  // Group issues by column (status name match or fallback to statusCategory match)
  const getIssuesForColumn = (col) => {
    return issues.filter((issue) => {
      if (issue.status && issue.status.toLowerCase() === col.name.toLowerCase()) {
        return true;
      }
      if (issue.statusCategory && issue.statusCategory === col.category) {
        return true;
      }
      return false;
    });
  };

  const handleStatusChange = async (e, issueId, newStatus) => {
    e.stopPropagation();
    try {
      await updateIssue(issueId, { status: newStatus });
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 pt-1 items-start min-h-[500px]">
      {columns.map((col) => {
        const columnIssues = getIssuesForColumn(col);

        return (
          <div
            key={col.id || col.name}
            className="w-72 shrink-0 flex flex-col bg-surface/50 border border-border rounded-lg max-h-[calc(100vh-220px)] overflow-hidden"
          >
            {/* Column Header */}
            <div className="p-3 border-b border-border bg-surface/80 flex items-center justify-between select-none">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: col.color || '#8B7CFF' }}
                />
                <span className="text-xs font-medium text-text-primary">{col.name}</span>
                <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-full bg-surface-hover text-text-muted border border-border tabular-nums">
                  {columnIssues.length}
                </span>
              </div>
              <button
                onClick={() => setCreateModalOpen(true)}
                title={`Add issue to ${col.name}`}
                className="w-5 h-5 rounded hover:bg-surface-hover flex items-center justify-center text-text-muted hover:text-text transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Column Cards */}
            <div className="p-2 overflow-y-auto space-y-2 flex-1 min-h-[120px]">
              {columnIssues.length === 0 ? (
                <div className="h-24 border border-dashed border-border/60 rounded-md flex items-center justify-center text-[11px] text-text-muted/60">
                  No issues
                </div>
              ) : (
                columnIssues.map((issue) => {
                  const assigneeName = issue.assigneeId?.name || issue.assignee?.name || null;
                  const assigneeInitials = assigneeName
                    ? assigneeName
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()
                    : null;

                  return (
                    <div
                      key={issue.id || issue._id}
                      onClick={() => {
                        setActiveIssue(issue);
                        navigate(`${basePath}/${issue.identifier || issue.id}`);
                      }}
                      className="group bg-surface hover:bg-surface-hover border border-border hover:border-accent/40 rounded-md p-3 transition-colors cursor-pointer relative"
                    >
                      {/* Top row: Identifier and Priority */}
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-mono text-[10px] font-medium text-text-muted group-hover:text-accent transition-colors tabular-nums">
                          {issue.identifier || 'ISSUE'}
                        </span>
                        <PriorityBadge priority={issue.priority} showLabel={false} />
                      </div>

                      {/* Title */}
                      <h4 className="text-xs font-medium text-text-primary line-clamp-2 mb-1.5 leading-relaxed">
                        {issue.title}
                      </h4>

                      {/* Project */}
                      {issue.projectId && (
                        <div className="flex items-center gap-1 text-[10px] text-text-muted mb-1.5 font-normal">
                          <FolderKanban className="w-2.5 h-2.5 text-accent" />
                          <span className="truncate max-w-[130px]">{issue.projectId.name}</span>
                        </div>
                      )}

                      {/* Labels */}
                      {issue.labelIds && issue.labelIds.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-2">
                          {issue.labelIds.map((lbl) => (
                            <LabelBadge key={lbl.id || lbl._id} label={lbl} size="sm" />
                          ))}
                        </div>
                      )}

                      {/* Footer: Quick Status Switcher & Assignee */}
                      <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[10px]">
                        <select
                          value={issue.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => handleStatusChange(e, issue.id || issue._id, e.target.value)}
                          className="bg-transparent text-text-muted hover:text-text border-0 py-0.5 pl-0 pr-4 text-[10px] cursor-pointer focus:ring-0 focus:outline-none"
                        >
                          {columns.map((c) => (
                            <option key={c.name} value={c.name} className="bg-surface text-text">
                              {c.name}
                            </option>
                          ))}
                        </select>

                        {assigneeName ? (
                          <div
                            title={`Assigned to ${assigneeName}`}
                            className="w-5 h-5 rounded bg-surface border border-border text-text-primary flex items-center justify-center text-[11px] font-mono font-medium shrink-0 tabular-nums"
                          >
                            {assigneeInitials}
                          </div>
                        ) : (
                          <span
                            title="Unassigned"
                            className="text-text-muted/40 hover:text-text-muted transition-colors"
                          >
                            <UserIcon className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default IssueBoardView;
