import React, { useState } from 'react';
import { Settings, Loader2, Check } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from './WorkspaceContext.jsx';

export function WorkspaceSettingsView() {
  const { currentWorkspace, fetchWorkspaces } = useWorkspace();
  const [name, setName] = useState(currentWorkspace?.name || '');
  const [slug, setSlug] = useState(currentWorkspace?.slug || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  const isOwnerOrAdmin = currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await api.patch(`/workspaces/${currentWorkspace.id}`, {
        name: name.trim(),
        slug: slug.trim(),
      });
      setSuccess(true);
      await fetchWorkspaces();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update workspace');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">Workspace Settings</h1>
        <p className="text-xs text-text-secondary mt-1">
          Configure general details and identity for {currentWorkspace?.name}.
        </p>
      </div>

      <div className="bg-surface border border-border rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
          <Settings className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-semibold text-text-primary">General Information</h2>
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
              Workspace Name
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
              Workspace Slug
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
              Used in URLs and identifiers across your workspace.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Your Role in Workspace
            </label>
            <div className="text-xs text-text-primary capitalize bg-surface-hover px-3 py-2 rounded-md border border-border inline-block">
              {currentWorkspace?.role || 'Member'}
            </div>
            {!isOwnerOrAdmin && (
              <p className="text-[11px] text-text-muted mt-1">
                Only workspace owners and administrators can modify settings.
              </p>
            )}
          </div>

          {isOwnerOrAdmin && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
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
    </div>
  );
}

export default WorkspaceSettingsView;
