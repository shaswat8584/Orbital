import React, { useState, useEffect } from 'react';
import { Search, X, ListTodo, FolderKanban, Users, Settings, Plus, CheckCircle2 } from 'lucide-react';

export function CommandMenuOverlay({ isOpen, onClose, onNavigate }) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
      if ((e.key === '/' || (e.ctrlKey && e.key === 'k') || (e.metaKey && e.key === 'k')) && !isOpen) {
        // Prevent opening if typing in input/textarea
        if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
        e.preventDefault();
        // Trigger open via parent
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const actions = [
    { id: 'create-issue', label: 'Create new issue', icon: Plus, category: 'Actions', shortcut: 'C' },
    { id: 'issues', label: 'Go to All Issues', icon: ListTodo, category: 'Navigation' },
    { id: 'my-issues', label: 'Go to My Issues', icon: CheckCircle2, category: 'Navigation' },
    { id: 'teams', label: 'Go to Teams', icon: Users, category: 'Navigation' },
    { id: 'projects', label: 'Go to Projects', icon: FolderKanban, category: 'Navigation' },
    { id: 'members', label: 'Go to Workspace Members', icon: Users, category: 'Navigation' },
    { id: 'settings', label: 'Go to Workspace Settings', icon: Settings, category: 'Navigation' },
  ];

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-100">
      <div className="bg-surface border border-border rounded-xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-100">
        <div className="flex items-center px-4 border-b border-border">
          <Search className="w-4 h-4 text-text-muted shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search..."
            className="w-full h-11 px-3 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 max-h-72 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-text-muted">No commands found.</div>
          ) : (
            <div className="space-y-0.5">
              <div className="px-2 py-1 text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                Commands
              </div>
              {filtered.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    onClick={() => {
                      onNavigate(action.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-surface-hover text-xs text-text-primary transition-colors text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-accent" />
                      <span>{action.label}</span>
                    </div>
                    <span className="text-[10px] text-text-muted font-mono">{action.category}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-surface-hover border-t border-border flex items-center justify-between text-[11px] text-text-muted">
          <span>Tip: Press <kbd className="px-1 py-0.2 bg-surface rounded border border-border">Esc</kbd> to exit</span>
          <span>Orbital Command</span>
        </div>
      </div>
    </div>
  );
}

export default CommandMenuOverlay;
