import React, { useState, useEffect } from 'react';
import { Link2, Loader2, RefreshCw } from 'lucide-react';
import { SnippetCopyButton } from '../../components/kibo-ui/index.js';
import { api } from '../../lib/apiClient.js';

// One reusable link for the workspace, or for a project when projectId is set. Admins only.
export function InviteLinkPanel({ workspaceId, projectId, className = '' }) {
  const path = `/workspaces/${workspaceId}${projectId ? `/projects/${projectId}` : ''}/invite-link`;
  const [link, setLink] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError(null);
    api
      .get(path)
      .then((res) => {
        if (!active) return;
        setLink(res?.link ?? null);
        setStatus('ready');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load the invite link.');
        setStatus('failed');
      });
    return () => { active = false; };
  }, [path, attempt]);

  const change = async (method) => {
    setStatus('saving');
    setError(null);
    setConfirming(null);
    try {
      const res = await api[method](path);
      setLink(res?.link ?? null);
    } catch (err) {
      setError(err.message || 'Could not change the invite link. Try again.');
    } finally {
      setStatus('ready');
    }
  };

  const url = link && `${window.location.origin}/invite/${link.token}`;
  const busy = status === 'saving';
  const quietButton =
    'h-8 px-3 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors disabled:opacity-50';

  return (
    <section aria-label="Invite link" data-folder="Invite" data-tint="lavender" className={`space-y-3 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-text-primary flex items-center gap-2">
            <Link2 className="w-4 h-4 text-text-muted" />
            <span>{projectId ? 'Project invite link' : 'Workspace invite link'}</span>
          </h2>
          <p className="text-xs text-text-secondary mt-1">
            {projectId
              ? 'Anyone with this link can join the workspace as a member and open this project. They also get access to the rest of its team.'
              : 'Anyone with this link can join the workspace as a member. No email needed.'}
          </p>
        </div>
        {status === 'loading' ? (
          <Loader2 aria-label="Loading invite link" className="w-4 h-4 animate-spin text-text-muted shrink-0" />
        ) : status === 'failed' ? (
          <button type="button" onClick={() => setAttempt((count) => count + 1)} className={quietButton}>Retry</button>
        ) : !link && (
          <button
            type="button"
            disabled={busy}
            onClick={() => change('post')}
            className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium shrink-0 transition-colors disabled:opacity-50"
          >
            {busy ? 'Creating link' : 'Create link'}
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-xs text-danger">{error}</p>}

      {link && (
        <>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              aria-label="Invite link address"
              value={url}
              onFocus={(e) => e.target.select()}
              className="w-full h-8 px-3 rounded-md bg-background border border-border text-xs text-text-primary font-mono"
            />
            <SnippetCopyButton
              value={url}
              label="Copy"
              className="h-8 px-3 shrink-0"
              onCopy={() => setError(null)}
              onCopyError={() => setError('Could not copy the link. Select it and copy it manually.')}
            />
          </div>

          {confirming ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-text-secondary">
                {confirming === 'post'
                  ? 'Replace this link? The current one stops working.'
                  : 'Turn off this link? Nobody else can join with it.'}
              </p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setConfirming(null)} className={quietButton}>Cancel</button>
                <button
                  type="button"
                  onClick={() => change(confirming)}
                  className="h-8 px-3 rounded-md bg-danger hover:bg-danger/90 text-white text-xs font-medium transition-colors"
                >
                  {confirming === 'post' ? 'Replace link' : 'Turn off link'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-text-muted">
                It works until you reset it or turn it off. People you remove can rejoin with it.
              </p>
              <div className="flex items-center gap-1">
                <button type="button" disabled={busy} onClick={() => setConfirming('post')} className={`${quietButton} flex items-center gap-2`}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button type="button" disabled={busy} onClick={() => setConfirming('delete')} className={quietButton}>
                  Turn off
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default InviteLinkPanel;
