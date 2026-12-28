import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Tag, Plus, Check, Search, X, Loader2 } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

const PRESET_COLORS = [
  '#8B7CFF', // Purple
  '#3FB950', // Green
  '#F0883E', // Orange
  '#E3B341', // Yellow
  '#F85149', // Red
  '#58A6FF', // Blue
  '#DB61A2', // Pink
  '#8B949E', // Gray
];

export function LabelSelector({ selectedLabelIds = [], teamId, onToggleLabel, className = '' }) {
  const { currentWorkspace, fetchWorkspaceLabels } = useWorkspace() || {};
  const [isOpen, setIsOpen] = useState(false);
  const [labels, setLabels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  // Inline create state
  const [isCreating, setIsCreating] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState(PRESET_COLORS[0]);
  const [createLoading, setCreateLoading] = useState(false);
  const [error, setError] = useState(null);

  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setIsCreating(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const loadLabels = useCallback(async () => {
    if (!currentWorkspace?.id) return;
    setLoading(true);
    try {
      if (fetchWorkspaceLabels) {
        const res = await fetchWorkspaceLabels({ teamId });
        setLabels(Array.isArray(res) ? res : []);
      } else {
        const url = teamId
          ? `/workspaces/${currentWorkspace.id}/labels?teamId=${teamId}`
          : `/workspaces/${currentWorkspace.id}/labels`;
        const res = await api.get(url);
        setLabels(Array.isArray(res) ? res : res?.data || []);
      }
    } catch (err) {
      console.error('Failed to load labels:', err);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace?.id, teamId, fetchWorkspaceLabels]);

  useEffect(() => {
    if (isOpen) {
      loadLabels();
    }
  }, [isOpen, loadLabels]);

  const handleCreateLabel = async (e) => {
    e.preventDefault();
    if (!newLabelName.trim()) return;
    setCreateLoading(true);
    setError(null);
    try {
      const res = await api.post(`/workspaces/${currentWorkspace.id}/labels`, {
        name: newLabelName.trim(),
        color: newLabelColor,
        teamId: teamId || null,
      });
      const created = res?.label || res;
      if (created) {
        setLabels((prev) => [...prev, created]);
        fetchWorkspaceLabels?.({ forceRefresh: true });
        onToggleLabel(created.id || created._id);
      }
      setNewLabelName('');
      setIsCreating(false);
    } catch (err) {
      setError(err.message || 'Failed to create label');
    } finally {
      setCreateLoading(false);
    }
  };

  const filteredLabels = labels.filter((l) =>
    l.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-text-muted hover:text-text hover:bg-surface border border-border transition-colors"
      >
        <Tag className="w-3.5 h-3.5" />
        <span>Labels</span>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1.5 w-64 bg-surface border border-border rounded-lg shadow-md z-50 p-2 text-xs">
          {!isCreating ? (
            <>
              {/* Search bar */}
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter or add label..."
                  className="w-full pl-7 pr-6 py-1 bg-surface-hover border border-border rounded text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Labels list */}
              <div className="max-h-44 overflow-y-auto space-y-0.5">
                {loading && labels.length === 0 ? (
                  <div className="py-4 text-center text-text-muted">
                    <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-text-muted" />
                    <span>Loading labels...</span>
                  </div>
                ) : filteredLabels.length === 0 ? (
                  <div className="py-3 text-center text-text-muted">No labels found</div>
                ) : (
                  filteredLabels.map((lbl) => {
                    const lblId = lbl.id || lbl._id;
                    const isSelected = selectedLabelIds.some(
                      (id) => (id.id || id._id || id) === lblId
                    );
                    return (
                      <button
                        key={lblId}
                        type="button"
                        onClick={() => onToggleLabel(lblId)}
                        className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-surface-hover text-left transition-colors"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: lbl.color }}
                          />
                          <span className="truncate text-text-primary font-medium">{lbl.name}</span>
                          {lbl.teamId && (
                            <span className="text-[10px] text-text-muted font-mono">(Team)</span>
                          )}
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0 ml-1" />}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Quick create action button */}
              <div className="border-t border-border mt-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewLabelName(search);
                    setIsCreating(true);
                  }}
                  className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-surface-hover text-accent font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{`Create "${search || 'new label'}"`}</span>
                </button>
              </div>
            </>
          ) : (
            /* Inline create form */
            <form onSubmit={handleCreateLabel} className="space-y-2.5 p-1">
              <div className="flex items-center justify-between font-medium text-text-primary pb-1 border-b border-border">
                <span>New label</span>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="text-text-muted hover:text-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {error && <div className="text-[11px] text-danger">{error}</div>}

              <div>
                <input
                  type="text"
                  autoFocus
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Label title..."
                  className="w-full px-2.5 py-1.5 bg-surface-hover border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              {/* Color Presets */}
              <div>
                <div className="text-xs font-medium text-text-muted mb-1.5">Color</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewLabelColor(c)}
                      className={`w-5 h-5 rounded-full flex items-center justify-center transition-[opacity,box-shadow] ${
                        newLabelColor === c ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {newLabelColor === c && <Check className="w-2.5 h-2.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-2 py-1 rounded text-text-muted hover:text-text text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading || !newLabelName.trim()}
                  className="px-3 py-1 rounded bg-accent text-on-accent font-medium hover:bg-accent/90 disabled:opacity-50 text-xs flex items-center gap-1"
                >
                  {createLoading && <Loader2 className="w-3 h-3 animate-spin" />}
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

export default LabelSelector;
