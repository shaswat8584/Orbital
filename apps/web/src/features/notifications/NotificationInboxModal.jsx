import React, { useState, useEffect } from 'react';
import {
  Inbox,
  X,
  CheckCheck,
  MessageSquare,
  UserCheck,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { Pill, StatusIndicator } from '../../components/kibo-ui/index.js';

function formatTimestamp(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMinutes = Math.floor((now - date) / (1000 * 60));
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function NotificationInboxModal({
  isOpen,
  onClose,
  onOpenIssue,
  onUnreadCountChange,
}) {
  const { currentWorkspace } = useWorkspace();
  const [items, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const notifications = unreadOnly ? items.filter((item) => !item.isRead) : items;

  useEffect(() => {
    if (!isOpen || !currentWorkspace?.id) return;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    setNotifications([]);
    const url = `/workspaces/${currentWorkspace.id}/notifications${unreadOnly ? '?unreadOnly=true' : ''}`;
    api.get(url).then((res) => {
      if (!active) return;
      setNotifications(Array.isArray(res) ? res : res?.data || []);
      if (onUnreadCountChange && res?.unreadCount !== undefined) {
        onUnreadCountChange(res.unreadCount);
      }
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [isOpen, currentWorkspace?.id, unreadOnly, onUnreadCountChange, retry]);

  // Lock background scroll and dismiss on Escape when open
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleMarkAsRead = async (notification, e) => {
    if (e) e.stopPropagation();
    if (notification.isRead) return;

    try {
      await api.patch(`/notifications/${notification.id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
      );
      if (onUnreadCountChange) {
        onUnreadCountChange((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    if (!currentWorkspace?.id || markingAll) return;
    setMarkingAll(true);
    try {
      await api.post(`/workspaces/${currentWorkspace.id}/notifications/read-all`);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      if (onUnreadCountChange) {
        onUnreadCountChange(0);
      }
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleClickNotification = async (notification) => {
    if (!notification.isRead) {
      await handleMarkAsRead(notification);
    }
    if (!onOpenIssue) return;

    const isIssue =
      notification.type?.startsWith('issue.') || notification.resourceType === 'issue';
    const isComment =
      notification.type?.startsWith('comment.') || notification.resourceType === 'comment';
    const target = notification.issueId || (isIssue
      ? notification.resourceId
      : isComment
      ? String(notification.title || '').match(/\b([A-Z][A-Z0-9]*-\d+)\b/)?.[1]
      : null);

    if (!target) {
      if (isComment) onClose();
      return;
    }

    const workspaceQuery = currentWorkspace?.id
      ? `?workspaceId=${encodeURIComponent(currentWorkspace.id)}`
      : '';

    try {
      const issueRes = await api.get(`/issues/${target}${workspaceQuery}`);
      const issue =
        issueRes?.issue ||
        issueRes?.data?.issue ||
        (issueRes && !Array.isArray(issueRes) ? issueRes : null);
      if (issue) {
        onOpenIssue(issue);
      }
    } catch {
      // Unable to resolve issue; close inbox gracefully
    } finally {
      onClose();
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 p-4 bg-black/30 dark:bg-black/60 backdrop-blur-sm transition-opacity"
    >
      <div className="w-full max-w-lg bg-surface border border-border rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface/50">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-text-secondary" />
            <h2 className="text-sm font-medium text-text-primary">Inbox</h2>
            {unreadCount > 0 && (
              <Pill variant="accent" className="px-1.5 py-0 text-[10px] font-mono tabular-nums">
                {unreadCount} unread
              </Pill>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleMarkAllRead}
              disabled={markingAll || notifications.every((n) => n.isRead)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-text-secondary hover:text-text-primary hover:bg-surface-hover disabled:opacity-40 transition-colors"
              title="Mark all notifications as read"
            >
              {markingAll ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5" />
              )}
              <span>Mark all read</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-background/30 text-xs">
          <button
            onClick={() => setUnreadOnly(false)}
            className={`px-2.5 py-1 rounded font-medium transition-colors ${
              !unreadOnly
                ? 'bg-surface-active text-text-primary border border-border'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setUnreadOnly(true)}
            className={`px-2.5 py-1 rounded font-medium transition-colors ${
              unreadOnly
                ? 'bg-surface-active text-text-primary border border-border'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Unread
          </button>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto divide-y divide-border/50">
          {loading ? (
            <div className="p-8 text-center text-text-muted text-xs">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-text-muted" />
              <span>Loading notifications...</span>
            </div>
          ) : loadFailed ? (
            <div role="alert" className="flex items-center justify-center gap-3 p-4 text-xs">
              Could not load notifications.
              <button type="button" onClick={() => setRetry((n) => n + 1)}
                className="h-8 rounded-md border border-border px-3 transition-colors duration-150 ease-out hover:bg-surface-hover">
                Retry
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-10 text-center text-text-muted space-y-2">
              <Inbox className="w-7 h-7 mx-auto text-text-muted/60" />
              <p className="text-xs font-medium text-text-primary">All caught up</p>
              <p className="text-[11px]">No notifications to review right now.</p>
            </div>
          ) : (
            notifications.map((item) => {
              const isComment = item.type === 'comment.created';
              const isAssign = item.type === 'issue.assigned';

              return (
                <div
                  key={item.id}
                  onClick={() => handleClickNotification(item)}
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors ${
                    item.isRead
                      ? 'hover:bg-surface-hover/70 opacity-80'
                      : 'bg-surface/60 hover:bg-surface-hover'
                  }`}
                >
                  {/* Icon */}
                  <div className="w-7 h-7 rounded-md border border-border bg-surface text-text-secondary flex items-center justify-center shrink-0 mt-0.5">
                    {isComment ? (
                      <MessageSquare className="w-3.5 h-3.5" />
                    ) : isAssign ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                  </div>

                  {/* Text Details */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-text-primary truncate">
                        {item.title}
                      </p>
                      <span className="text-[10px] text-text-muted shrink-0 font-mono tabular-nums">
                        {formatTimestamp(item.createdAt)}
                      </span>
                    </div>

                    {item.body && (
                      <p className="text-[11px] text-text-secondary line-clamp-2 leading-relaxed">
                        {item.body}
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-0.5 text-[10px] text-text-muted">
                      <Pill className="px-1.5 py-0 text-[10px]">
                        {isComment ? 'Comment' : isAssign ? 'Assigned' : 'Update'}
                      </Pill>
                      {item.actorId && (
                        <span>By {item.actorId.name || 'Team member'}</span>
                      )}
                    </div>
                  </div>

                  {/* Unread dot / Mark read button */}
                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={(e) => handleMarkAsRead(item, e)}
                      title="Mark as read"
                      aria-label="Mark as read"
                      className="p-1 rounded hover:bg-surface-active shrink-0 mt-1 transition-colors flex items-center justify-center"
                    >
                      <StatusIndicator className="h-2 w-2 bg-accent-solid" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default NotificationInboxModal;
