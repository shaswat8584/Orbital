import React, { useState, useRef, useEffect } from 'react';
import {
  Orbit,
  ChevronDown,
  Plus,
  Search,
  Home,
  Inbox,
  CheckCircle,
  FolderKanban,
  ListTodo,
  Users,
  Settings,
  LogOut,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Building,
  Check,
  User as UserIcon,
  Menu,
  X,
  Link2,
} from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { useWorkspace } from '../../features/workspace/WorkspaceContext.jsx';
import { useTeam } from '../../features/teams/TeamContext.jsx';
import { WorkspaceCreateModal } from '../../features/workspace/WorkspaceCreateModal.jsx';
import { TeamCreateModal } from '../../features/teams/TeamCreateModal.jsx';
import { applyTheme } from '../../lib/utils.js';
import { isDarkTheme, THEME_PAIRS, useTheme } from '../../lib/themes.js';
import { Pill } from '../kibo-ui/index.js';
import { useNavigate, useLocation } from 'react-router-dom';

export function AppShell({
  activeSection,
  onNavigate,
  unreadNotificationsCount = 0,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, updateProfile } = useAuth();
  const { workspaces, currentWorkspace, selectWorkspace } = useWorkspace();
  const { teams, currentTeam, selectTeam } = useTeam();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const workspaceMenuRef = useRef(null);

  useEffect(() => {
    const openSearch = (event) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey ||
          !(event.ctrlKey || event.metaKey) || event.key?.toLowerCase() !== 'k') return;
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]') ||
          document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      onNavigate?.('search');
      setMobileOpen(false);
    };
    window.addEventListener('keydown', openSearch);
    return () => window.removeEventListener('keydown', openSearch);
  }, [onNavigate]);

  useEffect(() => {
    if (!workspaceMenuOpen) return;
    const handleClickOutside = (e) => {
      if (workspaceMenuRef.current && !workspaceMenuRef.current.contains(e.target)) {
        setWorkspaceMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setWorkspaceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [workspaceMenuOpen]);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [workspaceModalMode, setWorkspaceModalMode] = useState('create');
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const theme = useTheme();
  const nextTheme = THEME_PAIRS[theme];

  const toggleTheme = (event) => {
    applyTheme(nextTheme, event.currentTarget);
    // The saved preference is applied again on every sign-in check, so store the choice there.
    updateProfile?.({ preferences: { theme: nextTheme } })
      ?.catch((err) => console.error('Failed to save theme:', err));
  };

  const currentActiveSection = activeSection || (() => {
    const p = location.pathname;
    if (p.includes('/my-issues')) return 'my-issues';
    if (p.includes('/team/')) return 'team-detail';
    if (p.includes('/issues') || p.endsWith('/all')) return 'issues';
    if (p.includes('/projects')) return 'projects';
    if (p.includes('/settings') || p.includes('/members') || p.includes('/profile')) return 'settings';
    return 'overview';
  })();

  const wsSlug = currentWorkspace?.slug || 'workspace';

  const navItems = [
    { id: 'overview', path: `/${wsSlug}`, label: 'Overview', icon: Home },
    { id: 'inbox', path: null, label: 'Inbox', icon: Inbox, count: unreadNotificationsCount },
    { id: 'my-issues', path: `/${wsSlug}/my-issues`, label: 'My Issues', icon: CheckCircle },
    { id: 'issues', path: `/${wsSlug}/issues`, label: 'All Issues', icon: ListTodo },
    { id: 'projects', path: `/${wsSlug}/projects`, label: 'Projects', icon: FolderKanban },
    { id: 'settings', path: `/${wsSlug}/settings`, label: 'Workspace Settings', icon: Settings },
  ];

  return (
    <div className="app-shell min-h-screen bg-background text-text-primary flex selection:bg-accent/30 font-sans">
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-sm z-40 md:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navigation Sidebar (Desktop + Mobile Drawer) */}
      <aside
        className={`app-sidebar bg-surface border-r border-border flex flex-col justify-between transition-[width] duration-200 select-none md:sticky md:top-0 md:h-dvh md:overflow-hidden ${
          sidebarCollapsed ? 'md:w-16' : 'md:w-60'
        } ${
          mobileOpen
            ? 'fixed inset-y-0 left-0 z-50 w-64 shadow-xl flex'
            : 'hidden md:flex'
        } shrink-0`}
      >
        {/* Top: Brand & Workspace Selector */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div
            className={`h-14 border-b border-border px-3 flex items-center ${
              sidebarCollapsed && !mobileOpen ? 'justify-center' : 'justify-between'
            }`}
          >
            {!sidebarCollapsed || mobileOpen ? (
              <>
                <div ref={workspaceMenuRef} className="relative flex-1">
                  <button
                    onClick={() => setWorkspaceMenuOpen(!workspaceMenuOpen)}
                    className="w-full flex items-center justify-between p-1.5 rounded-md hover:bg-surface-hover text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="w-6 h-6 rounded-md bg-background border border-border flex items-center justify-center text-text-primary font-mono text-[10px] font-medium tabular-nums shrink-0">
                        {currentWorkspace?.name
                          ? currentWorkspace.name.slice(0, 2).toUpperCase()
                          : <Orbit className="w-3.5 h-3.5 text-accent" />}
                      </div>
                      <div className="truncate">
                        <div className="text-xs font-semibold text-text-primary truncate">
                          {currentWorkspace?.name || 'Orbital'}
                        </div>
                        <div className="text-[10px] text-text-muted capitalize">
                          {currentWorkspace?.role || 'Member'}
                        </div>
                      </div>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0 ml-1" />
                  </button>

                  {/* Workspace Dropdown */}
                  {workspaceMenuOpen && (
                    <div className="absolute top-12 left-0 w-56 bg-surface border border-border rounded-lg shadow-md z-50 p-1 animate-in fade-in zoom-in-95 duration-100">
                      <div className="px-2.5 py-1 text-xs font-medium text-text-muted">
                        Workspaces
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {workspaces.map((ws) => (
                          <button
                            key={ws.id}
                            onClick={() => {
                              selectWorkspace(ws);
                              setWorkspaceMenuOpen(false);
                              navigate(`/${ws.slug}`);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-surface-hover text-xs text-text-primary transition-colors"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <Building className="w-3.5 h-3.5 text-text-muted shrink-0" />
                              <span className="truncate">{ws.name}</span>
                            </div>
                            {ws.id === currentWorkspace?.id && (
                              <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                      <div className="border-t border-border mt-1 pt-1 space-y-0.5">
                        <button
                          onClick={() => {
                            setWorkspaceModalMode('create');
                            setWorkspaceMenuOpen(false);
                            setCreateModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-surface-hover text-xs text-accent transition-colors font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create new workspace</span>
                        </button>
                        <button
                          onClick={() => {
                            setWorkspaceModalMode('join');
                            setWorkspaceMenuOpen(false);
                            setCreateModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-surface-hover text-xs text-text-secondary hover:text-text-primary transition-colors font-medium"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Join with invite link</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setSidebarCollapsed(true)}
                    className="hidden md:flex p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors ml-1"
                    title="Collapse sidebar"
                    aria-label="Collapse sidebar"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setMobileOpen(false)}
                    className="md:hidden p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors ml-1"
                    title="Close sidebar"
                    aria-label="Close sidebar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="w-8 h-8 rounded-md bg-accent/15 border border-accent/30 flex items-center justify-center text-accent hover:bg-accent/25 hover:border-accent/50 transition-colors group"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <Orbit className="w-5 h-5 group-hover:hidden" />
                <PanelLeftOpen className="w-4 h-4 hidden group-hover:block" />
              </button>
            )}
          </div>

          {/* Search Button */}
          <div className="px-3 py-2">
            <button
              aria-label="Search"
              aria-keyshortcuts="Control+k Meta+k"
              onClick={() => {
                onNavigate && onNavigate('search');
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2 rounded-md bg-surface-hover hover:bg-surface-active border border-border text-xs text-text-muted hover:text-text-secondary px-2.5 py-1.5 transition-colors ${
                sidebarCollapsed ? 'justify-center' : 'justify-between'
              }`}
            >
              <div className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-text-muted" />
                {!sidebarCollapsed && <span>Search</span>}
              </div>
              {!sidebarCollapsed && (
                <kbd className="text-[10px] font-mono text-text-muted px-1.5 py-0.5 rounded border border-border bg-surface">
                  {/Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd+K' : 'Ctrl+K'}
                </kbd>
              )}
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="px-2 py-1 space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentActiveSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (onNavigate) {
                      onNavigate(item.id);
                    } else if (item.path) {
                      navigate(item.path);
                    }
                    setMobileOpen(false);
                  }}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    sidebarCollapsed ? 'justify-center' : 'justify-between'
                  } ${
                    isActive
                      ? 'bg-surface-active text-text-primary'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-accent' : 'text-text-muted'}`} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.count !== undefined && item.count > 0 && (
                    <Pill variant="accent" className="px-1.5 py-0 text-[10px] font-mono tabular-nums">
                      {item.count}
                    </Pill>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Teams Navigation Section */}
          <div className="mt-6 mb-2 px-3 flex items-center justify-between text-xs font-medium text-text-muted">
            {!sidebarCollapsed ? (
              <>
                <span>Teams</span>
                <button
                  onClick={() => setTeamModalOpen(true)}
                  className="p-1 hover:text-text-primary rounded hover:bg-surface-hover transition-colors"
                  title="Create new team"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setTeamModalOpen(true)}
                className="w-full flex justify-center p-1 hover:text-text-primary rounded hover:bg-surface-hover transition-colors"
                title="Create new team"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="px-2 space-y-0.5">
            {teams.map((team) => (
              <button
                key={team.id}
                onClick={() => {
                  selectTeam(team);
                  const targetPath = `/${wsSlug}/team/${team.key}/all`;
                  if (onNavigate) {
                    onNavigate(targetPath);
                  } else {
                    navigate(targetPath);
                  }
                  setMobileOpen(false);
                }}
                title={sidebarCollapsed ? `${team.key} • ${team.name}` : undefined}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                  sidebarCollapsed ? 'justify-center' : 'justify-start'
                } ${
                  currentActiveSection === 'team-detail' &&
                  (currentTeam?.id === team.id ||
                    location.pathname.toLowerCase().includes(`/team/${team.key.toLowerCase()}`))
                    ? 'bg-surface-active text-text-primary font-medium'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                <span className="min-w-6 h-5 px-1 text-[10px] font-mono text-text-secondary rounded-md border border-border bg-background font-medium flex items-center justify-center shrink-0 tabular-nums">
                  {team.key}
                </span>
                {!sidebarCollapsed && <span className="truncate">{team.name}</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom: User Profile & Actions */}
        <div className="border-t border-border p-2">
          {!sidebarCollapsed || mobileOpen ? (
            <div className="flex items-center justify-between p-1.5 rounded-md bg-surface-hover/50 border border-border">
              <div
                onClick={() => {
                  const targetPath = `/${wsSlug}/settings/profile`;
                  if (onNavigate) {
                    onNavigate(targetPath);
                  } else {
                    navigate(targetPath);
                  }
                  setMobileOpen(false);
                }}
                title="View profile settings"
                role="button"
                tabIndex={0}
                className="flex items-center gap-2 truncate cursor-pointer hover:opacity-80 transition-opacity flex-1"
              >
                <div className="w-7 h-7 rounded-md bg-surface border border-border flex items-center justify-center text-text-primary text-xs font-mono font-medium shrink-0 tabular-nums">
                  {user?.name ? user.name.slice(0, 2).toUpperCase() : <UserIcon className="w-3.5 h-3.5" />}
                </div>
                <div className="truncate text-left">
                  <div className="text-xs font-medium text-text-primary truncate">{user?.name}</div>
                  <div className="text-[10px] text-text-muted truncate">{user?.email}</div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {nextTheme && <button
                  onClick={toggleTheme}
                  title="Toggle dark/light theme"
                  aria-label="Toggle dark/light theme"
                  className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
                >
                  {isDarkTheme(theme) ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>}
                <button
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1 rounded text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-1">
              {nextTheme && <button
                onClick={toggleTheme}
                title="Toggle theme"
                className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover"
              >
                {isDarkTheme(theme) ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>}
              <button
                onClick={logout}
                title="Sign out"
                className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger/10"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="app-panel flex-1 flex flex-col min-w-0 bg-background overflow-y-auto">
        {/* Top Header */}
        <header className="app-header h-14 border-b border-border bg-surface/50 px-4 md:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              title="Open navigation menu"
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 -ml-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover mr-1"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-text-secondary truncate max-w-[120px] md:max-w-none">{currentWorkspace?.name}</span>
            <span>/</span>
            <span className="text-text-primary capitalize truncate">{activeSection.replace('-', ' ')}</span>
          </div>

          <div className="flex items-center gap-3" />
        </header>

        {/* Dynamic Section Content */}
        <main className="app-main flex-1 p-6 md:p-8">
          {children}
        </main>
      </div>

      {/* Workspace Creation Modal */}
      <WorkspaceCreateModal
        isOpen={createModalOpen}
        initialMode={workspaceModalMode}
        onWorkspaceReady={(ws) => navigate(ws?.slug ? `/${ws.slug}` : '/')}
        onClose={() => setCreateModalOpen(false)}
      />

      {/* Team Creation Modal */}
      <TeamCreateModal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
      />
    </div>
  );
}

export default AppShell;
