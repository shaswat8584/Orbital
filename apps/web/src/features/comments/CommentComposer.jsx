import React, { useState } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../auth/AuthContext.jsx';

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

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const userInitials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'U';

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      {error && (
        <div className="p-2 rounded bg-danger/10 border border-danger/20 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="flex gap-2.5 items-start">
        <div className="w-6 h-6 rounded-full bg-accent/20 border border-accent/40 text-accent flex items-center justify-center text-[10px] font-bold shrink-0 mt-1 select-none">
          {userInitials}
        </div>

        <div className="flex-1 bg-surface border border-border focus-within:border-accent rounded-lg overflow-hidden transition-colors shadow-sm">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={3}
            placeholder="Leave a comment... (Ctrl+Enter to post)"
            className="w-full p-2.5 bg-transparent text-xs text-text placeholder-text-muted focus:outline-none resize-none leading-relaxed"
          />

          <div className="flex items-center justify-between px-2.5 py-1.5 border-t border-border/50 bg-surface/50 text-xs">
            <span className="text-[10px] text-text-muted">
              Press <kbd className="px-1 py-0.5 rounded bg-surface border border-border text-[9px] font-mono">Ctrl+Enter</kbd> to submit
            </span>

            <button
              type="submit"
              disabled={loading || !body.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-accent text-white font-medium hover:bg-accent/90 disabled:opacity-40 text-xs transition-colors shadow-sm"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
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
