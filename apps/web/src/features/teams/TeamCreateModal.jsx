import { createPortal } from 'react-dom';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Loader2, Users } from 'lucide-react';
import { useTeam } from './TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

export function TeamCreateModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { createTeam } = useTeam();
  const { currentWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Reset form when opening/closing and lock background scroll when open
  useEffect(() => {
    setName('');
    setKey('');
    setDescription('');
    setError(null);
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleNameChange = (e) => {
    const val = e.target.value;
    setName(val);
    // Auto-suggest key (uppercase 3 letters)
    if (!key || key.length <= 3) {
      const suggested = val.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
      if (suggested.length >= 2) {
        setKey(suggested);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Team name is required');
      return;
    }

    if (!key.trim() || !/^[A-Z][A-Z0-9]{1,5}$/.test(key.trim())) {
      setError('Team identifier key must be 2-6 uppercase letters/numbers starting with a letter (e.g. ENG)');
      return;
    }

    setLoading(true);
    try {
      const newTeam = await createTeam({
        name: name.trim(),
        key: key.trim().toUpperCase(),
        description: description.trim(),
      });
      setName('');
      setKey('');
      setDescription('');
      onClose();
      if (newTeam?.key) {
        const slug = currentWorkspace?.slug || 'workspace';
        navigate(`/${slug}/team/${newTeam.key}/all`);
      }
    } catch (err) {
      setError(err.message || 'Failed to create team');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/70 backdrop-blur-sm transition-opacity"
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6 shadow-xl relative animate-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-medium text-text-primary">Create team</h2>
            <p className="text-xs text-text-muted">Teams manage their own issues, members, and workflow statuses.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="team-name">
              Team name
            </label>
            <input
              id="team-name"
              type="text"
              required
              value={name}
              onChange={handleNameChange}
              placeholder="e.g. Engineering or Product Design"
              className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="team-key">
              Team identifier key (e.g. ENG, DES)
            </label>
            <input
              id="team-key"
              type="text"
              required
              maxLength={6}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="ENG"
              className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-mono"
            />
            <p className="text-[11px] text-text-muted mt-1">
              Issues will be numbered using this key, like <code className="text-text-secondary font-mono tabular-nums">{key || 'ENG'}-101</code>.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="team-desc">
              Description (optional)
            </label>
            <textarea
              id="team-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this team focus on?"
              className="w-full p-2.5 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none transition-colors"
            />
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
              className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-on-accent text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Creating team...</span>
                </>
              ) : (
                <span>Create team</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export default TeamCreateModal;
