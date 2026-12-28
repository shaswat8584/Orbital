import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  ListTodo,
  FolderKanban,
  Users,
  Settings,
  Plus,
  CheckCircle2,
  Loader2,
  FileText,
  User,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { PriorityBadge } from '../issues/PriorityBadge.jsx';
import { Pill, StatusIndicator } from '../../components/kibo-ui/index.js';

function getStatusDotClass(status) {
  const s = (status || '').toLowerCase();
  if (s === 'done' || s === 'completed') return 'bg-success';
  if (s === 'in_progress' || s === 'started' || s === 'active') return 'bg-accent-solid';
  if (s === 'paused' || s === 'at_risk' || s === 'in_review') return 'bg-warning';
  if (s === 'cancelled' || s === 'canceled') return 'bg-danger';
  return 'bg-text-muted';
}

export function CommandMenuOverlay({
  isOpen,
  onClose,
  onNavigate,
  onOpenIssue,
  onOpenProject,
}) {
  const { currentWorkspace } = useWorkspace();
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState({ issues: [], projects: [] });
  const [searching, setSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef(null);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSearchResults({ issues: [], projects: [] });
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Lock background scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Window-level escape key listener
  useEffect(() => {
    if (!isOpen) return;
    const handleGlobalKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, onClose]);

  // Live search debounced
  useEffect(() => {
    setSearchResults({ issues: [], projects: [] });
    if (!isOpen || !query.trim() || !currentWorkspace?.id) {
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(
          `/workspaces/${currentWorkspace.id}/search?q=${encodeURIComponent(query.trim())}`
        );
        if (!active) return;
        setSearchResults({
          issues: res?.issues || res?.data?.issues || [],
          projects: res?.projects || res?.data?.projects || [],
        });
      } catch (err) {
        if (active) console.error('Search failed:', err);
      } finally {
        if (active) setSearching(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, query, currentWorkspace?.id]);

  // Standard commands
  const navigationCommands = [
    {
      id: 'create-issue',
      label: 'Create new issue',
      icon: Plus,
      category: 'Actions',
      action: () => onNavigate && onNavigate('create-issue'),
    },
    {
      id: 'issues',
      label: 'Go to All Issues',
      icon: ListTodo,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('issues'),
    },
    {
      id: 'my-issues',
      label: 'Go to My Issues',
      icon: CheckCircle2,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('my-issues'),
    },
    {
      id: 'projects',
      label: 'Go to Projects',
      icon: FolderKanban,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('projects'),
    },
    {
      id: 'teams',
      label: 'Go to Teams',
      icon: Users,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('teams'),
    },
    {
      id: 'members',
      label: 'Go to Workspace Members',
      icon: Users,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('members'),
    },
    {
      id: 'settings',
      label: 'Go to Workspace Settings',
      icon: Settings,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('settings'),
    },
    {
      id: 'profile',
      label: 'Go to Profile & Preferences',
      icon: User,
      category: 'Navigation',
      action: () => onNavigate && onNavigate('profile'),
    },
  ];


  // Flattened actionable list for keyboard navigation
  const matchingCommands = navigationCommands.filter((c) =>
    c.label.toLowerCase().includes(query.toLowerCase())
  );

  const issueItems = (searchResults.issues || []).map((i) => ({
    type: 'issue',
    item: i,
    id: `issue-${i.id}`,
    label: `${i.identifier}: ${i.title}`,
    action: () => {
      if (onOpenIssue) onOpenIssue(i);
    },
  }));

  const projectItems = (searchResults.projects || []).map((p) => ({
    type: 'project',
    item: p,
    id: `project-${p.id}`,
    label: p.name,
    action: () => {
      if (onOpenProject) onOpenProject(p);
    },
  }));

  const commandItems = matchingCommands.map((c) => ({
    type: 'command',
    item: c,
    id: `cmd-${c.id}`,
    label: c.label,
    action: c.action,
  }));

  const allItems = [...issueItems, ...projectItems, ...commandItems];

  useEffect(() => {
    setSelectedIndex((prev) =>
      allItems.length === 0 ? 0 : Math.min(prev, allItems.length - 1)
    );
  }, [allItems.length]);

  // Keyboard navigation inside menu
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (allItems.length > 0 ? (prev + 1) % allItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        allItems.length > 0 ? (prev - 1 + allItems.length) % allItems.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (allItems[selectedIndex]) {
        allItems[selectedIndex].action();
        onClose();
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/30 dark:bg-black/60 backdrop-blur-sm transition-opacity"
      onKeyDown={handleKeyDown}
    >
      <div className="bg-surface border border-border rounded-xl w-full max-w-xl shadow-xl overflow-hidden flex flex-col max-h-[75vh]">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 border-b border-border bg-surface/50">
          {searching ? (
            <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-text-muted shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search issues, projects, or commands..."
            className="w-full h-12 px-3 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="p-2 overflow-y-auto space-y-3 flex-1">
          {allItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-text-muted">
              {searching ? 'Searching workspace...' : 'No results found.'}
            </div>
          ) : (
            <>
              {/* Issues Category */}
              {issueItems.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2 py-1 text-xs font-medium text-text-muted flex items-center gap-2">
                    <span>Issues</span>
                    <Pill className="px-1.5 py-0 text-[10px] font-mono tabular-nums">
                      {issueItems.length}
                    </Pill>
                  </div>
                  {issueItems.map((entry, idx) => {
                    const isSelected = selectedIndex === idx;
                    const issue = entry.item;
                    return (
                      <div
                        key={entry.id}
                        onClick={() => {
                          entry.action();
                          onClose();
                        }}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer text-xs transition-colors ${
                          isSelected
                            ? 'bg-surface-active text-text-primary font-medium'
                            : 'text-text-secondary hover:bg-surface-hover'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PriorityBadge priority={issue.priority} showLabel={false} />
                          <span className="font-mono text-[11px] text-text-muted shrink-0 tabular-nums px-1.5 py-0.5 rounded border border-border bg-background">
                            {issue.identifier}
                          </span>
                          <span className="text-text-primary truncate">{issue.title}</span>
                        </div>
                        <Pill className="text-[10px] px-1.5 py-0 text-text-secondary capitalize shrink-0">
                          <StatusIndicator className={getStatusDotClass(issue.status)} />
                          <span>{issue.status?.replace('_', ' ')}</span>
                        </Pill>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Projects Category */}
              {projectItems.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2 py-1 text-xs font-medium text-text-muted flex items-center gap-2">
                    <span>Projects</span>
                    <Pill className="px-1.5 py-0 text-[10px] font-mono tabular-nums">
                      {projectItems.length}
                    </Pill>
                  </div>
                  {projectItems.map((entry, idx) => {
                    const globalIdx = issueItems.length + idx;
                    const isSelected = selectedIndex === globalIdx;
                    const project = entry.item;
                    return (
                      <div
                        key={entry.id}
                        onClick={() => {
                          entry.action();
                          onClose();
                        }}
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer text-xs transition-colors ${
                          isSelected
                            ? 'bg-surface-active text-text-primary font-medium'
                            : 'text-text-secondary hover:bg-surface-hover'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FolderKanban className="w-3.5 h-3.5 text-accent shrink-0" />
                          <span className="text-text-primary truncate font-medium">
                            {project.name}
                          </span>
                        </div>
                        <Pill className="text-[10px] px-1.5 py-0 text-text-secondary capitalize shrink-0">
                          <StatusIndicator className={getStatusDotClass(project.status)} />
                          <span>{project.status?.replace('_', ' ')}</span>
                        </Pill>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Commands Category */}
              {commandItems.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2 py-1 text-xs font-medium text-text-muted">
                    Commands
                  </div>
                  {commandItems.map((entry, idx) => {
                    const globalIdx = issueItems.length + projectItems.length + idx;
                    const isSelected = selectedIndex === globalIdx;
                    const cmd = entry.item;
                    const Icon = cmd.icon || FileText;

                    return (
                      <div
                        key={entry.id}
                        onClick={() => {
                          entry.action();
                          onClose();
                        }}
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer text-xs transition-colors ${
                          isSelected
                            ? 'bg-surface-active text-text-primary font-medium'
                            : 'text-text-secondary hover:bg-surface-hover'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Icon className="w-3.5 h-3.5" />
                          <span>{cmd.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default CommandMenuOverlay;
