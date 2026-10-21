import React, { useState, useEffect } from 'react';
import { Orbit, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from '../features/auth/AuthContext.jsx';
import { WorkspaceProvider, useWorkspace } from '../features/workspace/WorkspaceContext.jsx';
import { LoginView } from '../features/auth/LoginView.jsx';
import { RegisterView } from '../features/auth/RegisterView.jsx';
import { WorkspaceOnboarding } from '../features/workspace/WorkspaceOnboarding.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { WorkspaceOverviewView } from '../features/workspace/WorkspaceOverviewView.jsx';
import { WorkspaceMembersView } from '../features/workspace/WorkspaceMembersView.jsx';
import { WorkspaceSettingsView } from '../features/workspace/WorkspaceSettingsView.jsx';
import { IssuesPlaceholderView } from '../features/issues/IssuesPlaceholderView.jsx';
import { ProjectsPlaceholderView } from '../features/projects/ProjectsPlaceholderView.jsx';
import { CommandMenuOverlay } from '../features/search/CommandMenuOverlay.jsx';

function MainApp() {
  const { user, loading: authLoading } = useAuth();
  const { workspaces, loading: wsLoading } = useWorkspace();
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [activeSection, setActiveSection] = useState('overview');
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);

  // Global keyboard shortcuts (/ for search, Esc to close)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
        e.preventDefault();
        setCommandMenuOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (authLoading || (user && wsLoading && workspaces.length === 0)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm">
          <Orbit className="w-5 h-5 animate-[spin_8s_linear_infinite]" />
        </div>
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading Orbital workspace...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated screen
  if (!user) {
    if (authMode === 'register') {
      return <RegisterView onSwitchToLogin={() => setAuthMode('login')} />;
    }
    return <LoginView onSwitchToRegister={() => setAuthMode('register')} />;
  }

  // Authenticated user with no workspace yet
  if (workspaces.length === 0) {
    return <WorkspaceOnboarding />;
  }

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'overview':
        return <WorkspaceOverviewView onNavigate={(s) => setActiveSection(s)} />;
      case 'members':
        return <WorkspaceMembersView />;
      case 'settings':
        return <WorkspaceSettingsView />;
      case 'issues':
      case 'my-issues':
        return <IssuesPlaceholderView />;
      case 'projects':
        return <ProjectsPlaceholderView />;
      default:
        return <WorkspaceOverviewView onNavigate={(s) => setActiveSection(s)} />;
    }
  };

  return (
    <>
      <AppShell
        activeSection={activeSection}
        onNavigate={(section) => {
          if (section === 'search') {
            setCommandMenuOpen(true);
          } else {
            setActiveSection(section);
          }
        }}
      >
        {renderActiveSection()}
      </AppShell>

      <CommandMenuOverlay
        isOpen={commandMenuOpen}
        onClose={() => setCommandMenuOpen(false)}
        onNavigate={(section) => setActiveSection(section)}
      />
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <MainApp />
      </WorkspaceProvider>
    </AuthProvider>
  );
}

export default App;
