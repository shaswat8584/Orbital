import React, { useState, useEffect, useRef } from 'react';
import { Bookmark, Plus, Trash2, Globe, Lock, ChevronDown, Loader2 } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { isWorkspaceAdmin } from '../../lib/access.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

export function SavedViewSelector({
  currentFilters,
  currentSort,
  onApplyView,
}) {
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth() || {};
  const [views, setViews] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeViewId, setActiveViewId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [newViewVisibility, setNewViewVisibility] = useState('private');
  const [saveLoading, setSaveLoading] = useState(false);
  const [error, setError] = useState(null);

  const containerRef = useRef(null);

  useEffect(() => {
    setViews([]);
    setActiveViewId(null);
    if (!currentWorkspace?.id) return;
    let active = true;
    api
      .get(`/workspaces/${currentWorkspace.id}/saved-views?scope=issues`)
      .then((res) => {
        if (active) setViews(Array.isArray(res) ? res : res?.data || []);
      })
      .catch((err) => {
        if (active) console.error('Failed to load saved views:', err);
      });
    return () => { active = false; };
  }, [currentWorkspace?.id]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setIsSaving(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleSelectView = (view) => {
    setActiveViewId(view.id);
    setIsOpen(false);
    if (onApplyView) {
      onApplyView({
        filters: view.filters || {},
        sort: view.sort || '-updatedAt',
        name: view.name,
      });
    }
  };

  const handleSaveView = async (e) => {
    e.preventDefault();
    if (!newViewName.trim() || !currentWorkspace?.id) return;

    setSaveLoading(true);
    setError(null);
    try {
      const res = await api.post(`/workspaces/${currentWorkspace.id}/saved-views`, {
        name: newViewName.trim(),
        scope: 'issues',
        filters: currentFilters || {},
        sort: currentSort || '-updatedAt',
        visibility: newViewVisibility,
      });

      const created = res?.view || res?.data?.view || res;
      setViews((prev) => [created, ...prev]);
      setActiveViewId(created.id);
      setIsSaving(false);
      setNewViewName('');
      setIsOpen(false);
    } catch (err) {
      setError(err.message || 'Failed to save view');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDeleteView = async (viewId, e) => {
    e.stopPropagation();
    try {
      await api.delete(`/saved-views/${viewId}`);
      setViews((prev) => prev.filter((v) => v.id !== viewId));
      if (activeViewId === viewId) {
        setActiveViewId(null);
      }
    } catch (err) {
      console.error('Failed to delete view:', err);
    }
  };

  const canDeleteView = (view) =>
    (view.userId || view.ownerId?.id) === user?.id ||
    (view.visibility === 'workspace' && isWorkspaceAdmin(currentWorkspace));

  const activeView = views.find((v) => v.id === activeViewId);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="h-8 px-2.5 rounded bg-surface border border-border hover:bg-surface-hover text-xs font-medium text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors shadow-sm"
      >
        <Bookmark className="w-3.5 h-3.5 text-accent" />
        <span className="truncate max-w-[120px]">
          {activeView ? activeView.name : 'Views'}
        </span>
        <ChevronDown className="w-3 h-3 opacity-60 ml-0.5" />
      </button>

      {isOpen && (
        <div className="absolute right-0 sm:left-0 top-full mt-1.5 w-64 bg-surface border border-border rounded-lg shadow-md z-30 p-2 animate-fade-in text-xs space-y-2">
          {!isSaving ? (
            <>
              <div className="flex items-center justify-between px-2 py-1 text-xs font-medium text-text-muted border-b border-border/50">
                <span>Saved views</span>
                <button
                  type="button"
                  onClick={() => setIsSaving(true)}
                  className="text-accent hover:text-accent/80 font-normal normal-case flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Save active</span>
                </button>
              </div>

              <div className="max-h-52 overflow-y-auto space-y-0.5">
                {views.length === 0 ? (
                  <div className="p-4 text-center text-text-muted text-[11px]">
                    No saved views yet. Customize filters and click &ldquo;Save active&rdquo;.
                  </div>
                ) : (
                  views.map((v) => {
                    const isSelected = v.id === activeViewId;
                    return (
                      <div
                        key={v.id}
                        onClick={() => handleSelectView(v)}
                        className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors group ${
                          isSelected
                            ? 'bg-accent/15 text-accent font-medium'
                            : 'hover:bg-surface-hover text-text-primary'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          {v.visibility === 'workspace' ? (
                            <Globe className="w-3 h-3 text-text-muted shrink-0" title="Workspace view" />
                          ) : (
                            <Lock className="w-3 h-3 text-text-muted shrink-0" title="Private view" />
                          )}
                          <span className="truncate">{v.name}</span>
                        </div>

                        {canDeleteView(v) && <button
                          type="button"
                          onClick={(e) => handleDeleteView(v.id, e)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-text-muted hover:text-danger rounded transition-opacity"
                          title="Delete saved view"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* Save active view form */
            <form onSubmit={handleSaveView} className="space-y-2.5 p-1">
              <div className="text-xs font-medium text-text-primary pb-1 border-b border-border">
                Save current filters
              </div>

              {error && (
                <div className="p-1.5 rounded bg-danger/10 border border-danger/20 text-[10px] text-danger">
                  {error}
                </div>
              )}

              <input
                type="text"
                autoFocus
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="View name (e.g. My Open Bugs)..."
                className="w-full h-8 px-2 rounded bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
              />

              <div className="flex items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary">
                  <input
                    type="radio"
                    name="visibility"
                    value="private"
                    checked={newViewVisibility === 'private'}
                    onChange={() => setNewViewVisibility('private')}
                    className="accent-accent"
                  />
                  <span>Private</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary">
                  <input
                    type="radio"
                    name="visibility"
                    value="workspace"
                    checked={newViewVisibility === 'workspace'}
                    onChange={() => setNewViewVisibility('workspace')}
                    className="accent-accent"
                  />
                  <span>Workspace-shared</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsSaving(false)}
                  className="px-2 py-1 rounded text-text-muted hover:text-text-primary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveLoading || !newViewName.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded bg-accent text-on-accent text-xs font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors shadow-sm"
                >
                  {saveLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Save</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default SavedViewSelector;
