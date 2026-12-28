import React, { useState, useEffect, useCallback, Suspense } from 'react';
import {
  MessageSquare,
  Edit2,
  Trash2,
  Check,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { CommentComposer } from './CommentComposer.jsx';
import {
  Pill,
  PillAvatar,
  StatusIndicator,
} from '../../components/kibo-ui/index.js';
const RichDocumentEditor = React.lazy(() =>
  import('../../components/common/RichDocumentEditor.jsx')
);

function formatTimestamp(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function IssueActivityTimeline({ issueId }) {
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  // Edit comment state
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!issueId) return;
    setLoading(true);
    try {
      const [commentsRes, activitiesRes] = await Promise.all([
        api.get(`/issues/${issueId}/comments`),
        api.get(`/issues/${issueId}/activities`),
      ]);
      setComments(Array.isArray(commentsRes) ? commentsRes : commentsRes?.data || []);
      setActivities(Array.isArray(activitiesRes) ? activitiesRes : activitiesRes?.data || []);
    } catch (err) {
      console.error('Failed to load timeline:', err);
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCommentAdded = (newComment) => {
    if (!newComment) return;
    setComments((prev) => [...prev, newComment]);
    api
      .get(`/issues/${issueId}/activities`)
      .then((res) => setActivities(Array.isArray(res) ? res : res?.data || []))
      .catch((err) => console.error(err));
  };

  const handleStartEdit = (comment) => {
    setEditingCommentId(comment.id || comment._id);
    setEditBody(comment.body);
  };

  const handleSaveEdit = async (commentId) => {
    if (!editBody.trim()) return;
    setEditLoading(true);
    try {
      const res = await api.patch(`/comments/${commentId}`, { body: editBody.trim() });
      setComments((prev) =>
        prev.map((c) => ((c.id || c._id) === commentId ? res.comment : c))
      );
      setEditingCommentId(null);
    } catch (err) {
      console.error('Failed to update comment:', err);
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return;
    try {
      await api.delete(`/comments/${commentId}`);
      setComments((prev) =>
        prev.map((c) =>
          (c.id || c._id) === commentId
            ? { ...c, body: '[This comment has been deleted]', isDeleted: true }
            : c
        )
      );
    } catch (err) {
      console.error('Failed to delete comment:', err);
    }
  };

  const filteredActivities = activities
    .filter((a) => a.action !== 'comment.created')
    .map((a) => ({ ...a, itemType: 'activity' }));

  const commentItems = comments.map((c) => ({ ...c, itemType: 'comment' }));

  const timelineItems = [...filteredActivities, ...commentItems].sort(
    (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
  );

  const isAdmin = currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';

  return (
    <div className="space-y-4 border-t border-border pt-4">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xs font-medium text-text-primary">
          <MessageSquare className="h-3.5 w-3.5 text-text-muted" />
          <span>Activity and comments</span>
          <Pill className="px-1.5 py-0 font-mono text-[10px] tabular-nums text-text-muted">
            {comments.filter((c) => !c.isDeleted).length}
          </Pill>
        </h3>
      </div>

      {/* Timeline items stream */}
      <div className="space-y-3">
        {loading && timelineItems.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-center text-xs text-text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            <span>Loading activity</span>
          </div>
        ) : timelineItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface py-6 text-center text-xs text-text-muted">
            No discussion or activity recorded yet.
          </div>
        ) : (
          timelineItems.map((item) => {
            if (item.itemType === 'comment') {
              const authorName = item.authorId?.name || 'Unknown';
              const isAuthor = user?.id && (item.authorId?.id || item.authorId?._id) === user.id;
              const canModify = (isAuthor || isAdmin) && !item.isDeleted;
              const isEditing = editingCommentId === (item.id || item._id);

              return (
                <div
                  key={`comment-${item.id || item._id}`}
                  className={`group rounded-lg border p-3 text-xs transition-colors ${
                    item.isDeleted
                      ? 'border-border/60 bg-background opacity-60'
                      : 'border-border bg-surface hover:border-border'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PillAvatar
                        src={item.authorId?.avatarUrl}
                        name={authorName}
                        className="h-5 w-5 rounded"
                      />
                      <span className="font-medium text-text-primary">{authorName}</span>
                      <span className="font-mono text-[10px] tabular-nums text-text-muted">
                        {formatTimestamp(item.createdAt)}
                      </span>
                    </div>

                    {canModify && !isEditing && (
                      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="rounded p-1 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                          title="Edit comment"
                          aria-label="Edit comment"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(item.id || item._id)}
                          className="rounded p-1 text-text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                          title="Delete comment"
                          aria-label="Delete comment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="mt-2 space-y-2">
                      <textarea
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        rows={2}
                        className="w-full resize-none rounded border border-border bg-background p-2 text-xs text-text-primary focus:border-accent focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingCommentId(null)}
                          className="rounded px-2 py-0.5 text-[11px] text-text-muted transition-colors hover:text-text-primary"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={editLoading || !editBody.trim()}
                          onClick={() => handleSaveEdit(item.id || item._id)}
                          className="flex items-center gap-1 rounded bg-accent px-2.5 py-0.5 text-[11px] font-medium text-on-accent transition-colors hover:bg-accent/90"
                        >
                          {editLoading ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`text-xs leading-relaxed ${
                        item.isDeleted ? 'italic text-text-muted' : 'text-text-primary'
                      }`}
                    >
                      {item.isDeleted ? (
                        <span>{item.body}</span>
                      ) : (
                        <Suspense fallback={<div className="text-xs text-text-muted">Loading</div>}>
                          <RichDocumentEditor
                            content={item.body}
                            editable={false}
                            className="min-h-0 cursor-default border-0 bg-transparent p-0 text-xs shadow-none focus-within:border-transparent"
                          />
                        </Suspense>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            // System activity item
            const actorName = item.actorId?.name || 'System';
            let description = '';
            let dotColor = '#6E7681';

            switch (item.action) {
              case 'issue.created':
                description = 'created this issue';
                dotColor = '#8B7CFF';
                break;
              case 'issue.status_changed':
                description = (
                  <span>
                    changed status from{' '}
                    <span className="font-medium text-text-primary">{item.changes?.before}</span> to{' '}
                    <span className="font-medium text-text-primary">{item.changes?.after}</span>
                  </span>
                );
                dotColor = '#3FB950';
                break;
              case 'issue.priority_changed':
                description = (
                  <span>
                    set priority to{' '}
                    <span className="font-medium text-text-primary">
                      {item.changes?.after}
                    </span>
                  </span>
                );
                dotColor = '#F0883E';
                break;
              case 'issue.assignee_changed':
                description = item.changes?.after
                  ? 'assigned this issue'
                  : 'unassigned this issue';
                dotColor = '#8B7CFF';
                break;
              case 'issue.labels_changed':
                description = 'updated labels';
                dotColor = '#8B7CFF';
                break;
              case 'issue.title_changed':
                description = (
                  <span>
                    renamed issue to{' '}
                    <span className="font-medium text-text-primary">{`"${item.changes?.after}"`}</span>
                  </span>
                );
                dotColor = '#6E7681';
                break;
              default:
                description = item.action.replace('issue.', '').replace('_', ' ');
            }

            return (
              <div
                key={`activity-${item.id || item._id}`}
                className="flex items-center gap-2.5 px-3 py-1.5 text-[11px] text-text-muted"
              >
                <StatusIndicator color={dotColor} />
                <div className="min-w-0 flex-1 truncate">
                  <span className="font-medium text-text-primary">{actorName}</span>{' '}
                  <span className="text-text-muted">{description}</span>
                </div>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-text-muted">
                  {formatTimestamp(item.createdAt)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Comment composer */}
      <div className="pt-2">
        <CommentComposer issueId={issueId} onCommentAdded={handleCommentAdded} />
      </div>
    </div>
  );
}

export default IssueActivityTimeline;
