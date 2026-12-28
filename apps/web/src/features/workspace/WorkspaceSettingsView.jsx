import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, Loader2, Check, AlertTriangle, Trash2, X } from 'lucide-react';
import { Pill } from '../../components/kibo-ui/index.js';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from './WorkspaceContext.jsx';

export function WorkspaceSettingsView() {
  const navigate = useNavigate();
  const { currentWorkspace, loading: wsLoading, fetchWorkspaces } = useWorkspace();
  const [name, setName] = useState(currentWorkspace?.name || '');
  const [slug, setSlug] = useState(currentWorkspace?.slug || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  // Danger zone delete modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [confirmSlugInput, setConfirmSlugInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  // Sync inputs whenever currentWorkspace loads or updates
  useEffect(() => {
    if (currentWorkspace) {
      setName(currentWorkspace.name || '');
      setSlug(currentWorkspace.slug || '');
    }
  }, [currentWorkspace?.id]);

  const isOwner = currentWorkspace?.role === 'owner';
  const isOwnerOrAdmin = isOwner || currentWorkspace?.role === 'admin';

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || !currentWorkspace?.id) return;

    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const updated = await api.patch(`/workspaces/${currentWorkspace.id}`, {
        name: name.trim(),
        ...(slug.trim() !== currentWorkspace.slug && { slug: slug.trim() }),
      });
      setSuccess(true);
      await fetchWorkspaces();
      const newSlug = updated?.workspace?.slug || updated?.slug;
      if (newSlug && newSlug !== currentWorkspace.slug) {
        navigate(`/${newSlug}/settings`, { replace: true });
      }
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update workspace');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkspace = async (e) => {
    e.preventDefault();
    if (!currentWorkspace?.id || confirmSlugInput !== currentWorkspace?.slug) {
      setDeleteError(`Please type '${currentWorkspace?.slug}' exactly to confirm.`);
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/workspaces/${currentWorkspace.id}`);
      setIsDeleteModalOpen(false);
      await fetchWorkspaces();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete workspace');
      setDeleting(false);
    }
  };

  if (!currentWorkspace && wsLoading) {
    return (
      <div className="py-12 flex flex-col items-center justify-center gap-2 text-text-muted">
        <Loader2 className="w-5 h-5 animate-spin text-accent" />
        <span className="text-xs">Loading workspace settings...</span>
      </div>
    );
  }

  if (!currentWorkspace) {
    return (
      <div className="p-4 rounded-md bg-surface border border-border text-xs text-text-muted">
        No active workspace selected.
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-medium tracking-tight text-text-primary">Workspace settings</h1>
        <p className="text-xs text-text-secondary mt-1">
          Configure general identity and administrative policies for {currentWorkspace?.name}.
        </p>
      </div>

      <div className="bg-surface border border-border rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
          <Settings className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-medium text-text-primary">General information</h2>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-2.5 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" />
            <span>Workspace settings updated successfully.</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="settings-ws-name">
              Workspace name
            </label>
            <input
              id="settings-ws-name"
              type="text"
              required
              disabled={!isOwnerOrAdmin}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary focus:outline-none focus:border-accent disabled:opacity-50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="settings-ws-slug">
              Workspace slug
            </label>
            <div className="flex items-center">
              <span className="h-9 px-3 flex items-center text-xs text-text-muted bg-surface-hover border border-r-0 border-border rounded-l-md font-mono select-none">
                orbital.app/
              </span>
              <input
                id="settings-ws-slug"
                type="text"
                required
                disabled={!isOwnerOrAdmin}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full h-9 px-3 rounded-r-md bg-background border border-border text-sm text-text-primary focus:outline-none focus:border-accent disabled:opacity-50 font-mono"
              />
            </div>
            <p className="text-[11px] text-text-muted mt-1">
              Used in URLs and team issue sequences across your workspace.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Your role in workspace
            </label>
            <Pill className="capitalize bg-background text-text-primary">
              {currentWorkspace?.role || 'Member'}
            </Pill>
            {!isOwnerOrAdmin && (
              <p className="text-[11px] text-text-muted mt-1">
                Only workspace owners and administrators can modify workspace details.
              </p>
            )}
          </div>

          {isOwnerOrAdmin && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving changes...</span>
                  </>
                ) : (
                  <span>Save changes</span>
                )}
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Danger Zone: Workspace Deletion */}
      {isOwner && (
        <div className="bg-surface border border-danger/30 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4 text-danger" />
            <h2 className="text-sm font-medium text-danger">Danger zone</h2>
          </div>
          <p className="text-xs text-text-secondary leading-relaxed mb-4">
            Deleting this workspace is permanent. All teams, projects, issues, comments, labels, and member associations will be erased immediately.
          </p>

          <button
            type="button"
            onClick={() => {
              setIsDeleteModalOpen(true);
              setConfirmSlugInput('');
              setDeleteError(null);
            }}
            className="h-9 px-4 rounded-md bg-danger/10 hover:bg-danger/20 border border-danger/30 text-danger text-xs font-medium flex items-center gap-2 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete workspace</span>
          </button>
        </div>
      )}

      {/* Delete Workspace Confirmation Modal */}
      {isDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="bg-surface border border-danger/40 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2 text-danger">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-medium text-text-primary">
                  Delete workspace permanently
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="text-text-muted hover:text-text-primary p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              This action cannot be undone. To verify that you want to delete <strong className="text-text-primary">{currentWorkspace?.name}</strong>, type its slug <span className="font-mono text-danger font-semibold bg-danger/10 px-1 py-0.5 rounded">{currentWorkspace?.slug}</span> below:
            </p>

            {deleteError && (
              <div className="p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
                {deleteError}
              </div>
            )}

            <form onSubmit={handleDeleteWorkspace} className="space-y-4">
              <div>
                <input
                  type="text"
                  required
                  placeholder={currentWorkspace?.slug}
                  value={confirmSlugInput}
                  onChange={(e) => setConfirmSlugInput(e.target.value)}
                  className="w-full h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary font-mono focus:outline-none focus:border-danger"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="h-8 px-3 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleting || confirmSlugInput !== currentWorkspace?.slug}
                  className="h-8 px-4 rounded-md bg-danger hover:bg-danger/90 text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <span>Permanently delete</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default WorkspaceSettingsView;
