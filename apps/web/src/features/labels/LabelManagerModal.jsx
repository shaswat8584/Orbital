import { createPortal } from 'react-dom';
import React, { useState, useEffect, useCallback } from 'react';
import { Tag, Plus, Edit2, Trash2, X, Check, Loader2, Search } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useTeam } from '../teams/TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { canManageTeam, isWorkspaceAdmin } from '../../lib/access.js';
import { LabelBadge } from './LabelBadge.jsx';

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

export function LabelManagerModal({ isOpen, onClose }) {
  const { currentWorkspace, fetchWorkspaceLabels } = useWorkspace() || {};
  const { teams = [] } = useTeam() || {};
  const canManageLabel = (label) => label.teamId
    ? canManageTeam(currentWorkspace, teams.find((team) => team.id === label.teamId))
    : isWorkspaceAdmin(currentWorkspace);
  const [labels, setLabels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  // Create form state
  const [name, setName] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  // Edit state
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');

  const loadLabels = useCallback(async () => {
    if (!currentWorkspace?.id) return;
    setLoading(true);
    try {
      if (fetchWorkspaceLabels) {
        const res = await fetchWorkspaceLabels();
        setLabels(Array.isArray(res) ? res : []);
      } else {
        const res = await api.get(`/workspaces/${currentWorkspace.id}/labels`);
        setLabels(Array.isArray(res) ? res : res?.data || []);
      }
    } catch (err) {
      console.error('Failed to load labels:', err);
      setLabels([]);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace?.id, fetchWorkspaceLabels]);

  useEffect(() => {
    if (isOpen) {
      loadLabels();
    }
  }, [isOpen, loadLabels]);

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.post(`/workspaces/${currentWorkspace.id}/labels`, {
        name: name.trim(),
        color,
      });
      const created = res?.label || res;
      if (created) {
        setLabels((prev) => [...prev, created]);
      }
      setName('');
      fetchWorkspaceLabels?.({ forceRefresh: true });
    } catch (err) {
      setError(err.message || 'Failed to create label');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (id) => {
    if (!editName.trim()) return;
    try {
      const res = await api.patch(`/labels/${id}`, {
        name: editName.trim(),
        color: editColor,
      });
      const updated = res?.label || res;
      if (updated) {
        setLabels((prev) =>
          prev.map((l) => ((l.id || l._id) === id ? updated : l))
        );
      }
      setEditingId(null);
      fetchWorkspaceLabels?.({ forceRefresh: true });
    } catch (err) {
      setError(err.message || 'Failed to update label');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this label? It will be removed from all issues.')) return;
    try {
      await api.delete(`/labels/${id}`);
      setLabels((prev) => prev.filter((l) => (l.id || l._id) !== id));
      fetchWorkspaceLabels?.({ forceRefresh: true });
    } catch (err) {
      setError(err.message || 'Failed to delete label');
    }
  };

  const filtered = labels.filter((l) =>
    l.name.toLowerCase().includes(search.toLowerCase())
  );

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/70 backdrop-blur-sm transition-opacity"
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-lg shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-surface border border-border text-text-secondary flex items-center justify-center">
              <Tag className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-medium text-text-primary">Workspace labels</h2>
              <p className="text-[11px] text-text-muted">
                Create and manage labels across {currentWorkspace?.name}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded text-text-muted hover:text-text-primary">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create new label form */}
        <form onSubmit={handleCreate} className="p-4 border-b border-border bg-surface/50 space-y-3">
          {error && (
            <div className="p-2 rounded bg-danger/10 border border-danger/20 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New label name..."
              className="flex-1 px-3 py-1.5 bg-surface-hover border border-border rounded-md text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="px-3.5 py-1.5 rounded-md bg-accent text-on-accent font-medium hover:bg-accent/90 disabled:opacity-40 text-xs flex items-center gap-1.5 shrink-0 transition-colors"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Add label</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-text-muted">Color:</span>
            <div className="flex items-center gap-1.5">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-4 h-4 rounded-full flex items-center justify-center transition-[opacity,box-shadow] ${
                    color === c ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="w-2.5 h-2.5 text-white" />}
                </button>
              ))}
            </div>
          </div>
        </form>

        {/* Search */}
        <div className="px-4 py-2 border-b border-border bg-surface/30">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search labels..."
              className="w-full pl-8 pr-3 py-1 bg-surface-hover border border-border rounded text-xs text-text placeholder-text-muted focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Labels List */}
        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {loading && labels.length === 0 ? (
            <div className="py-8 text-center text-xs text-text-muted">
              <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-accent" />
              <span>Loading labels...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-text-muted">No labels created yet.</div>
          ) : (
            filtered.map((lbl) => {
              const lblId = lbl.id || lbl._id;
              const isEditing = editingId === lblId;

              if (isEditing) {
                return (
                  <div
                    key={lblId}
                    className="p-2 rounded border border-accent bg-surface-hover flex items-center justify-between gap-2"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="px-2 py-1 bg-surface border border-border rounded text-xs text-text flex-1"
                    />
                    <div className="flex items-center gap-1">
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          className={`w-3.5 h-3.5 rounded-full transition-[opacity,box-shadow] ${
                            editColor === c ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleSaveEdit(lblId)}
                        className="p-1 text-accent hover:bg-surface-hover rounded transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="p-1 text-text-muted hover:text-text-primary rounded transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={lblId}
                  className="flex items-center justify-between p-2 rounded-lg border border-border bg-surface hover:bg-surface-hover transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <LabelBadge label={lbl} size="sm" />
                    {lbl.teamId && (
                      <span className="text-[10px] text-text-muted">
                        {teams.find((team) => team.id === lbl.teamId)?.name || 'Team label'}
                      </span>
                    )}
                  </div>

                  {canManageLabel(lbl) && <div className="flex items-center gap-1 text-text-muted">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(lblId);
                        setEditName(lbl.name);
                        setEditColor(lbl.color);
                      }}
                      className="p-1 hover:text-text hover:bg-surface-hover rounded"
                      title="Edit label"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(lblId)}
                      className="p-1 hover:text-danger hover:bg-danger/10 rounded"
                      title="Delete label"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default LabelManagerModal;
