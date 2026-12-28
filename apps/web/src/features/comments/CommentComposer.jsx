import React, { useState } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { PillAvatar } from '../../components/kibo-ui/index.js';

export function CommentComposer({ issueId, onCommentAdded }) {
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!body.trim() || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await api.post(`/issues/${issueId}/comments`, {
        body: body.trim(),
      });
      setBody('');
      if (onCommentAdded) {
        onCommentAdded(res.comment);
      }
    } catch (err) {
      setError(err.message || 'Failed to post comment');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      {error && (
        <div className="rounded-md border border-danger/30 bg-danger/10 p-2 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="flex items-start gap-2.5">
        <PillAvatar
          src={user?.avatarUrl}
          name={user?.name || 'User'}
          className="mt-1 h-6 w-6 rounded-md text-[11px]"
        />

        <div className="flex-1 overflow-hidden rounded-lg border border-border bg-surface transition-colors focus-within:border-accent">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="Leave a comment..."
            className="w-full resize-none bg-transparent p-2.5 text-xs leading-relaxed text-text-primary placeholder:text-text-muted focus:outline-none"
          />

          <div className="flex items-center justify-end border-t border-border bg-background px-2.5 py-1.5 text-xs">
            <button
              type="submit"
              disabled={loading || !body.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-medium text-on-accent transition-colors hover:bg-accent/90 disabled:opacity-40"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Comment</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

export default CommentComposer;
