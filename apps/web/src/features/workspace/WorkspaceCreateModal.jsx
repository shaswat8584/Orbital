import React, { useState, useEffect } from 'react';
import { X, Loader2, Building, Link2, CheckCircle2, UserCheck, Shield } from 'lucide-react';
import { useWorkspace } from './WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';

function extractToken(raw) {
  if (!raw) return '';
  const trimmed = raw.trim();
  try {
    if (trimmed.includes('://') || trimmed.includes('?token=')) {
      const url = new window.URL(trimmed, window.location.origin);
      return url.searchParams.get('token') || trimmed;
    }
  } catch {
    // Return trimmed if URL parsing fails
  }
  return trimmed;
}

export function WorkspaceCreateModal({ isOpen, onClose, initialMode = 'create' }) {
  const { createWorkspace, fetchWorkspaces } = useWorkspace();
  const [mode, setMode] = useState(initialMode); // 'create' | 'join'
  
  // Create mode state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState(null);

  // Join mode state
  const [inviteInput, setInviteInput] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [joinSuccess, setJoinSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode || 'create');
      setName('');
      setSlug('');
      setCreateError(null);
      setInviteInput('');
      setPreview(null);
      setPreviewError(null);
      setJoinError(null);
      setJoinSuccess(false);
    }
  }, [isOpen, initialMode]);

  // Preview invitation when token is entered
  useEffect(() => {
    const token = extractToken(inviteInput);
    if (!token || token.length < 16) {
      setPreview(null);
      setPreviewError(null);
      return;
    }

    let isMounted = true;
    setPreviewLoading(true);
    setPreviewError(null);

    const timer = setTimeout(async () => {
      try {
        const data = await api.get(`/workspaces/invitations/${token}`);
        if (isMounted) {
          setPreview(data);
          setPreviewError(null);
        }
      } catch (err) {
        if (isMounted) {
          setPreview(null);
          setPreviewError(err.message || 'Invitation not found or has expired.');
        }
      } finally {
        if (isMounted) {
          setPreviewLoading(false);
        }
      }
    }, 300);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [inviteInput]);

  if (!isOpen) return null;

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);

    if (!name.trim()) {
      setCreateError('Workspace name is required');
      return;
    }

    setCreateLoading(true);
    try {
      await createWorkspace({
        name: name.trim(),
        slug: slug.trim() || undefined,
      });
      setName('');
      setSlug('');
      onClose();
    } catch (err) {
      setCreateError(err.message || 'Failed to create workspace');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    setJoinError(null);

    const token = extractToken(inviteInput);
    if (!token) {
      setJoinError('Please provide an invitation link or token');
      return;
    }

    setJoinLoading(true);
    try {
      await api.post('/workspaces/invitations/accept', { token });
      setJoinSuccess(true);
      await fetchWorkspaces();
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      setJoinError(err.message || 'Failed to join workspace. Link may be invalid or expired.');
    } finally {
      setJoinLoading(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 dark:bg-black/60 backdrop-blur-sm transition-all"
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6 shadow-xl relative animate-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Tab switcher */}
        <div className="flex border-b border-border -mx-6 px-6 pb-3 mb-5 gap-3">
          <button
            type="button"
            onClick={() => setMode('create')}
            className={`flex items-center gap-2 pb-2 text-xs font-semibold border-b-2 transition-colors ${
              mode === 'create'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Building className="w-4 h-4" />
            <span>Create Workspace</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            className={`flex items-center gap-2 pb-2 text-xs font-semibold border-b-2 transition-colors ${
              mode === 'join'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>Join with Invite</span>
          </button>
        </div>

        {mode === 'create' ? (
          <div>
            <div className="mb-4">
              <h2 className="text-base font-semibold text-text-primary">Create workspace</h2>
              <p className="text-xs text-text-muted">A workspace holds your teams, projects, and issues.</p>
            </div>

            {createError && (
              <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="ws-name">
                  Workspace name
                </label>
                <input
                  id="ws-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slug || slug === name.toLowerCase().replace(/\s+/g, '-').slice(0, -1)) {
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-'));
                    }
                  }}
                  placeholder="e.g. Acme Corp"
                  className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                />
                <p className="text-[11px] text-text-muted mt-1.5">
                  A default team named &quot;{name.trim() || 'your workspace'}&quot; will be created automatically.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="ws-slug">
                  Workspace URL slug (optional)
                </label>
                <div className="flex items-center">
                  <span className="h-9 px-3 flex items-center text-xs text-text-muted bg-surface-hover border border-r-0 border-border rounded-l-md font-mono select-none">
                    orbital.app/
                  </span>
                  <input
                    id="ws-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="acme-corp"
                    className="w-full h-9 px-3 rounded-r-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-border transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {createLoading ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create workspace</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div>
            <div className="mb-4">
              <h2 className="text-base font-semibold text-text-primary">Join a workspace</h2>
              <p className="text-xs text-text-muted">Enter an invitation link or token shared by an admin.</p>
            </div>

            {joinError && (
              <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
                {joinError}
              </div>
            )}

            {joinSuccess && (
              <div className="mb-4 p-3 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Joined workspace successfully! Switching...</span>
              </div>
            )}

            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="invite-input">
                  Invitation link or token
                </label>
                <input
                  id="invite-input"
                  type="text"
                  required
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="https://orbital.app/?token=... or token string"
                  className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-mono"
                />
              </div>

              {/* Live Preview Card */}
              {previewLoading && (
                <div className="p-3 rounded-lg bg-surface-hover border border-border flex items-center gap-2.5 text-xs text-text-muted animate-pulse">
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Looking up invitation details...</span>
                </div>
              )}

              {previewError && (
                <div className="p-2.5 rounded-md bg-warning/10 border border-warning/20 text-xs text-warning">
                  {previewError}
                </div>
              )}

              {preview && !previewLoading && (
                <div className="p-3.5 rounded-lg bg-accent/5 border border-accent/20 space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-accent" />
                      <span className="font-semibold text-xs text-text-primary">{preview.workspace?.name}</span>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border text-text-muted">
                      orbital.app/{preview.workspace?.slug}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-text-secondary pt-1 border-t border-border/50">
                    <div className="flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-text-muted" />
                      <span>Invited by <strong className="text-text-primary">{preview.inviter?.name || preview.inviter?.email || 'Admin'}</strong></span>
                    </div>
                    <div className="flex items-center gap-1 capitalize font-medium text-accent">
                      <Shield className="w-3 h-3" />
                      <span>{preview.role}</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-border transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={joinLoading || !inviteInput.trim() || !!previewError}
                  className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {joinLoading ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Joining...</span>
                    </>
                  ) : (
                    <span>Join workspace</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default WorkspaceCreateModal;
