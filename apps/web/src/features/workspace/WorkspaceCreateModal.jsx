import React, { useState } from 'react';
import { X, Loader2, Building } from 'lucide-react';
import { useWorkspace } from './WorkspaceContext.jsx';

export function WorkspaceCreateModal({ isOpen, onClose }) {
  const { createWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Workspace name is required');
      return;
    }

    setLoading(true);
    try {
      await createWorkspace({
        name: name.trim(),
        slug: slug.trim() || undefined,
      });
      setName('');
      setSlug('');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create workspace');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6 shadow-xl relative animate-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-text-primary">Create workspace</h2>
            <p className="text-xs text-text-muted">A workspace holds your teams, projects, and issues.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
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
                // Auto slug proposal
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
              disabled={loading}
              className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {loading ? (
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
    </div>
  );
}

export default WorkspaceCreateModal;
