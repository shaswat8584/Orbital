import React, { useState, useEffect, useCallback, Suspense } from 'react';
import {
  MessageSquare,
  Clock,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  Tag,
  Edit2,
  Trash2,
  Check,
  Loader2,
  PlusCircle,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { CommentComposer } from './CommentComposer.jsx';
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
    setComments((prev) => [...prev, newComment]);
    // Refresh activities to include comment.created event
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

  // Merge comments and system activities into one chronological timeline
  // Note: we filter out 'comment.created' system activity since the comment itself is already rendered!
  const filteredActivities = activities
    .filter((a) => a.action !== 'comment.created')
    .map((a) => ({ ...a, itemType: 'activity' }));

  const commentItems = comments.map((c) => ({ ...c, itemType: 'comment' }));

  const timelineItems = [...filteredActivities, ...commentItems].sort(
    (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
  );

  const isAdmin = currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';

  return (
    <div className="space-y-4 pt-4 border-t border-border">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium text-text-primary flex items-center gap-2">
          <MessageSquare className="w-3.5 h-3.5 text-text-secondary" />
          <span>Activity & comments</span>
          <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface border border-border text-text-muted tabular-nums">
            {comments.filter((c) => !c.isDeleted).length}
          </span>
        </h3>
      </div>

      {/* Timeline items stream */}
      <div className="space-y-3">
        {loading && timelineItems.length === 0 ? (
          <div className="py-8 text-center text-xs text-text-muted flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
            <span>Loading activity...</span>
          </div>
        ) : timelineItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-text-muted bg-surface/30 rounded-lg border border-dashed border-border/70">
            No discussion or activity recorded yet.
          </div>
        ) : (
          timelineItems.map((item) => {
            if (item.itemType === 'comment') {
              const authorName = item.authorId?.name || 'Unknown';
              const isAuthor = user?.id && (item.authorId?.id || item.authorId?._id) === user.id;
              const canModify = (isAuthor || isAdmin) && !item.isDeleted;
              const isEditing = editingCommentId === (item.id || item._id);

              const initials = authorName
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={`comment-${item.id || item._id}`}
                  className={`group p-3 rounded-lg border text-xs transition-colors ${
                    item.isDeleted
                      ? 'bg-surface/30 border-border/50 opacity-60'
                      : 'bg-surface border-border hover:border-border/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded bg-surface border border-border text-text-primary flex items-center justify-center text-[10px] font-mono font-medium shrink-0 tabular-nums">
                        {initials}
                      </div>
                      <span className="font-medium text-text-primary">{authorName}</span>
                      <span className="text-[10px] text-text-muted font-mono tabular-nums">
                        {formatTimestamp(item.createdAt)}
                      </span>
                    </div>

                    {canModify && !isEditing && (
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover"
                          title="Edit comment"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(item.id || item._id)}
                          className="p-1 rounded text-text-muted hover:text-danger hover:bg-danger/10"
                          title="Delete comment"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 mt-2">
                      <textarea
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        rows={2}
                        className="w-full p-2 bg-surface-hover border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent resize-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingCommentId(null)}
                          className="px-2 py-0.5 rounded text-text-muted hover:text-text-primary text-[11px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={editLoading || !editBody.trim()}
                          onClick={() => handleSaveEdit(item.id || item._id)}
                          className="px-2.5 py-0.5 rounded bg-accent text-white font-medium hover:bg-accent/90 text-[11px] flex items-center gap-1"
                        >
                          {editLoading ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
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
                        <Suspense fallback={<div className="text-xs text-text-muted">Loading...</div>}>
                          <RichDocumentEditor
                            content={item.body}
                            editable={false}
                            className="p-0 border-0 bg-transparent min-h-0 text-xs shadow-none focus-within:border-transparent cursor-default"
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
            let Icon = Clock;
            let iconColor = 'text-text-muted';

            switch (item.action) {
              case 'issue.created':
                description = 'created this issue';
                Icon = PlusCircle;
                iconColor = 'text-text-secondary';
                break;
              case 'issue.status_changed':
                description = (
                  <span>
                    changed status from{' '}
                    <span className="font-medium text-text-primary">{item.changes?.before}</span> to{' '}
                    <span className="font-medium text-accent">{item.changes?.after}</span>
                  </span>
                );
                Icon = CheckCircle2;
                iconColor = 'text-success';
                break;
              case 'issue.priority_changed':
                description = (
                  <span>
                    set priority to{' '}
                    <span className="font-medium capitalize text-text-primary">
                      {item.changes?.after}
                    </span>
                  </span>
                );
                Icon = AlertCircle;
                iconColor = 'text-warning';
                break;
              case 'issue.assignee_changed':
                description = item.changes?.after
                  ? 'assigned this issue'
                  : 'unassigned this issue';
                Icon = UserIcon;
                iconColor = 'text-text-secondary';
                break;
              case 'issue.labels_changed':
                description = 'updated labels';
                Icon = Tag;
                iconColor = 'text-text-secondary';
                break;
              case 'issue.title_changed':
                description = (
                  <span>
                    renamed issue to{' '}
                    <span className="font-medium text-text-primary">{`"${item.changes?.after}"`}</span>
                  </span>
                );
                Icon = Edit2;
                break;
              default:
                description = item.action.replace('issue.', '').replace('_', ' ');
            }

            return (
              <div
                key={`activity-${item.id || item._id}`}
                className="flex items-center gap-2.5 px-3 py-1.5 text-[11px] text-text-muted"
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
                <div className="flex-1 truncate">
                  <span className="font-medium text-text-primary">{actorName}</span>{' '}
                  <span className="text-text-muted">{description}</span>
                </div>
                <span className="text-[10px] font-mono text-text-muted shrink-0 tabular-nums">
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
