import React from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { useIssues } from './IssueContext.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { StatusPill } from './StatusPill.jsx';
import { LabelBadge } from '../labels/LabelBadge.jsx';
import { Inbox, Plus, User as UserIcon, Loader2, FolderKanban } from 'lucide-react';

function formatTimestamp(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));
  
  if (diffDays === 0) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffDays < 7) {
    return `${diffDays}d ago`;
  } else {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
}

export function IssueListView() {
  const navigate = useNavigate();
  const location = useLocation();
  const { issueIdentifier } = useParams();
  const { issues, loading, setActiveIssue, setCreateModalOpen } = useIssues();
  const cleanPath = issueIdentifier
    ? location.pathname.replace(new RegExp(`/${issueIdentifier}$`), '')
    : location.pathname.replace(/\/$/, '');
  const basePath = cleanPath || '/issues';

  if (loading && issues.length === 0) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-text-muted">
        <Loader2 className="w-6 h-6 animate-spin text-accent" />
        <span className="text-xs">Loading issues...</span>
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-center px-4">
        <div className="w-12 h-12 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted mb-3 shadow-inner">
          <Inbox className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-semibold text-text mb-1">No issues found</h3>
        <p className="text-xs text-text-muted max-w-sm mb-4">
          There are no issues matching your current filters or team selection.
        </p>
        <button
          onClick={() => setCreateModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent/90 transition-colors shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Issue</span>
          <kbd className="ml-1 text-[10px] bg-white/20 px-1 py-0.5 rounded">C</kbd>
        </button>
      </div>
    );
  }

  return (
    <div className="border border-border rounded-lg bg-surface/40 overflow-hidden divide-y divide-border">
      {/* Header bar */}
      <div className="grid grid-cols-12 gap-3 px-4 py-2.5 bg-surface/90 text-[11px] font-semibold text-text-muted uppercase tracking-wider select-none">
        <div className="col-span-2 sm:col-span-1">ID</div>
        <div className="col-span-1 flex items-center justify-center">Pri</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-5 sm:col-span-6">Title</div>
        <div className="col-span-1 hidden sm:flex items-center">Assignee</div>
        <div className="col-span-1 hidden sm:flex items-center justify-end">Updated</div>
      </div>

      {/* Rows */}
      {issues.map((issue) => {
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
            className="group grid grid-cols-12 gap-3 px-4 h-11 items-center hover:bg-surface transition-colors cursor-pointer text-xs"
          >
            {/* Identifier */}
            <div className="col-span-2 sm:col-span-1 font-mono text-[11px] font-semibold text-text-muted group-hover:text-accent transition-colors truncate">
              {issue.identifier || 'ISSUE'}
            </div>

            {/* Priority */}
            <div className="col-span-1 flex items-center justify-center">
              <PriorityBadge priority={issue.priority} showLabel={false} />
            </div>

            {/* Status */}
            <div className="col-span-2 truncate">
              <StatusPill status={issue.status} category={issue.statusCategory} />
            </div>

            {/* Title & Labels */}
            <div className="col-span-5 sm:col-span-6 font-medium text-text group-hover:text-accent transition-colors flex items-center gap-2 truncate pr-2">
              <span className="truncate">{issue.title}</span>
              {issue.projectId && (
                <span
                  title={`Project: ${issue.projectId.name}`}
                  className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-surface-hover border border-border text-text-secondary shrink-0 font-normal"
                >
                  <FolderKanban className="w-2.5 h-2.5 text-accent" />
                  <span className="truncate max-w-[80px]">{issue.projectId.name}</span>
                </span>
              )}
              {issue.labelIds && issue.labelIds.length > 0 && (
                <div className="hidden sm:flex items-center gap-1 shrink-0">
                  {issue.labelIds.slice(0, 2).map((lbl) => (
                    <LabelBadge key={lbl.id || lbl._id} label={lbl} size="sm" />
                  ))}
                  {issue.labelIds.length > 2 && (
                    <span className="text-[10px] text-text-muted font-mono">
                      +{issue.labelIds.length - 2}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Assignee */}
            <div className="col-span-1 hidden sm:flex items-center gap-1.5 truncate">
              {assigneeName ? (
                <div
                  title={`Assigned to ${assigneeName}`}
                  className="w-5 h-5 rounded-full bg-accent/20 text-accent border border-accent/30 flex items-center justify-center text-[10px] font-bold shrink-0"
                >
                  {assigneeInitials}
                </div>
              ) : (
                <span className="text-[11px] text-text-muted/60 flex items-center gap-1">
                  <UserIcon className="w-3.5 h-3.5 opacity-40" />
                </span>
              )}
            </div>

            {/* Updated Date */}
            <div className="col-span-1 hidden sm:flex items-center justify-end text-[11px] text-text-muted font-mono">
              {formatTimestamp(issue.updatedAt || issue.createdAt)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default IssueListView;
