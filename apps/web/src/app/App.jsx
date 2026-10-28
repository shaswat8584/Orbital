import React, { useState, useEffect } from 'react';
import { Orbit, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from '../features/auth/AuthContext.jsx';
import { WorkspaceProvider, useWorkspace } from '../features/workspace/WorkspaceContext.jsx';
import { TeamProvider } from '../features/teams/TeamContext.jsx';
import { IssueProvider, useIssues } from '../features/issues/IssueContext.jsx';
import { LoginView } from '../features/auth/LoginView.jsx';
import { RegisterView } from '../features/auth/RegisterView.jsx';
import { WorkspaceOnboarding } from '../features/workspace/WorkspaceOnboarding.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { WorkspaceOverviewView } from '../features/workspace/WorkspaceOverviewView.jsx';
import { SettingsMainView } from '../features/settings/SettingsMainView.jsx';
import { TeamsListView } from '../features/teams/TeamsListView.jsx';
import { TeamDetailView } from '../features/teams/TeamDetailView.jsx';
import { IssuesMainView } from '../features/issues/IssuesMainView.jsx';
import { ProjectsMainView } from '../features/projects/ProjectsMainView.jsx';
import { CommandMenuOverlay } from '../features/search/CommandMenuOverlay.jsx';
import { NotificationInboxModal } from '../features/notifications/NotificationInboxModal.jsx';
import { IssueDetailModal } from '../features/issues/IssueDetailModal.jsx';
import { AcceptInviteView } from '../features/workspace/AcceptInviteView.jsx';
import { api } from '../lib/apiClient.js';

function MainApp() {
  const { user, loading: authLoading } = useAuth();
  const { workspaces, currentWorkspace, loading: wsLoading } = useWorkspace();
  const { setCreateModalOpen } = useIssues();
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [activeSection, setActiveSection] = useState('overview');
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeModalIssue, setActiveModalIssue] = useState(null);
  const [pendingInviteToken, setPendingInviteToken] = useState(() => {
    try {
      const params = new window.URLSearchParams(window.location.search);
      const urlToken = params.get('token');
      if (urlToken) {
        window.sessionStorage.setItem('orbital_pending_invite_token', urlToken);
        return urlToken;
      }
      return window.sessionStorage.getItem('orbital_pending_invite_token') || null;
    } catch {
      return null;
    }
  });
  const [skippedOnboarding, setSkippedOnboarding] = useState(false);

  // Load unread notifications count
  useEffect(() => {
    if (currentWorkspace?.id) {
      api
        .get(`/workspaces/${currentWorkspace.id}/notifications?unreadOnly=true`)
        .then((res) => {
          if (res?.unreadCount !== undefined) {
            setUnreadCount(res.unreadCount);
          }
        })
        .catch((err) => console.error('Failed to load notification count:', err));
    }
  }, [currentWorkspace?.id]);

  // Global keyboard shortcuts (/ for search, C for create issue)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (document.activeElement.isContentEditable) return;

      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
        e.preventDefault();
        setCommandMenuOpen(true);
      } else if ((e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setCreateModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setCreateModalOpen]);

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

  // Authenticated user with pending invitation
  if (pendingInviteToken) {
    return (
      <AcceptInviteView
        token={pendingInviteToken}
        onComplete={() => {
          try {
            window.sessionStorage.removeItem('orbital_pending_invite_token');
            window.history.replaceState({}, '', window.location.pathname);
          } catch {
            // ignore
          }
          setPendingInviteToken(null);
        }}
        onDecline={() => {
          try {
            window.sessionStorage.removeItem('orbital_pending_invite_token');
            window.history.replaceState({}, '', window.location.pathname);
          } catch {
            // ignore
          }
          setPendingInviteToken(null);
        }}
      />
    );
  }

  // Authenticated user with no workspace yet
  if (workspaces.length === 0 && !skippedOnboarding) {
    return <WorkspaceOnboarding onSkip={() => setSkippedOnboarding(true)} />;
  }

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'overview':
        return <WorkspaceOverviewView onNavigate={(s) => setActiveSection(s)} />;
      case 'teams':
        return <TeamsListView onSelectTeam={() => setActiveSection('team-detail')} />;
      case 'team-detail':
        return <TeamDetailView />;
      case 'members':
        return <SettingsMainView initialTab="members" />;
      case 'settings':
        return <SettingsMainView initialTab="workspace" />;
      case 'profile':
        return <SettingsMainView initialTab="profile" />;
      case 'issues':
        return <IssuesMainView scope="all" />;
      case 'my-issues':
        return <IssuesMainView scope="my-issues" />;
      case 'projects':
        return <ProjectsMainView />;
      default:
        return <WorkspaceOverviewView onNavigate={(s) => setActiveSection(s)} />;
    }
  };

  return (
    <>
      <AppShell
        activeSection={activeSection}
        unreadNotificationsCount={unreadCount}
        onNavigate={(section) => {
          if (section === 'inbox') {
            setInboxOpen(true);
          } else if (section === 'search') {
            setCommandMenuOpen(true);
          } else if (section === 'create-issue') {
            setCreateModalOpen(true);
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
        onNavigate={(section) => {
          if (section === 'create-issue') {
            setCreateModalOpen(true);
          } else {
            setActiveSection(section);
          }
        }}
        onOpenIssue={(issue) => setActiveModalIssue(issue)}
        onOpenProject={() => setActiveSection('projects')}
      />

      <NotificationInboxModal
        isOpen={inboxOpen}
        onClose={() => setInboxOpen(false)}
        onOpenIssue={(issue) => setActiveModalIssue(issue)}
        onUnreadCountChange={(cnt) => setUnreadCount(cnt)}
      />

      {activeModalIssue && (
        <IssueDetailModal
          issue={activeModalIssue}
          isOpen={Boolean(activeModalIssue)}
          onClose={() => setActiveModalIssue(null)}
        />
      )}
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <TeamProvider>
          <IssueProvider>
            <MainApp />
          </IssueProvider>
        </TeamProvider>
      </WorkspaceProvider>
    </AuthProvider>
  );
}

export default App;
