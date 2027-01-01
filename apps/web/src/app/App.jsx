import React, { useState, useEffect, useRef, startTransition, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, matchPath, useNavigate, useLocation, useParams } from 'react-router-dom';
import { Orbit, Loader2, Building } from 'lucide-react';
import { AuthProvider, useAuth } from '../features/auth/AuthContext.jsx';
import { WorkspaceProvider, useWorkspace } from '../features/workspace/WorkspaceContext.jsx';
import { TeamProvider, useTeam } from '../features/teams/TeamContext.jsx';
import { IssueProvider, useIssues } from '../features/issues/IssueContext.jsx';
import { AppShell } from '../components/layout/AppShell.jsx';
import { WorkspaceRouteSync } from '../features/workspace/WorkspaceRouteSync.jsx';
import { CommandMenuOverlay } from '../features/search/CommandMenuOverlay.jsx';
import { NotificationInboxModal } from '../features/notifications/NotificationInboxModal.jsx';

const LoginView = lazy(() => import('../features/auth/LoginView.jsx'));
const RegisterView = lazy(() => import('../features/auth/RegisterView.jsx'));
const ResetPasswordView = lazy(() => import('../features/auth/ResetPasswordView.jsx'));
const WorkspaceOnboarding = lazy(() => import('../features/workspace/WorkspaceOnboarding.jsx'));
const WorkspaceOverviewView = lazy(() => import('../features/workspace/WorkspaceOverviewView.jsx'));
const SettingsMainView = lazy(() => import('../features/settings/SettingsMainView.jsx'));
const TeamsListView = lazy(() => import('../features/teams/TeamsListView.jsx'));
const TeamDetailView = lazy(() => import('../features/teams/TeamDetailView.jsx'));
const IssuesMainView = lazy(() => import('../features/issues/IssuesMainView.jsx'));
const ProjectsMainView = lazy(() => import('../features/projects/ProjectsMainView.jsx'));
const AcceptInviteView = lazy(() => import('../features/workspace/AcceptInviteView.jsx'));
const PrivacyPolicyView = lazy(() => import('../features/legal/PrivacyPolicyView.jsx'));
const DeleteAccountInfoView = lazy(() => import('../features/legal/DeleteAccountInfoView.jsx'));

// Public pages open the same way for everyone, signed in or not, without waiting for sign-in.
const PUBLIC_PAGES = {
  '/privacy-policy': PrivacyPolicyView,
  '/privacy': PrivacyPolicyView,
  '/delete-account': DeleteAccountInfoView,
};

function RouteLoadingSpinner() {
  return (
    <div className="flex-1 flex items-center justify-center min-h-[40vh] p-8">
      <DotLoader />
      <div className="route-spinner flex items-center gap-2.5 text-xs text-text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-accent" />
        <span>Loading...</span>
      </div>
    </div>
  );
}
import { api } from '../lib/apiClient.js';
import { DotLoader } from '../components/common/ThemeDecor.jsx';

function LegacyTeamRedirect() {
  const { teamId, tab } = useParams();
  const { currentWorkspace } = useWorkspace();
  const { teams } = useTeam();
  const matched = teams.find(
    (t) => t.id === teamId || t.key?.toUpperCase() === teamId?.toUpperCase()
  );
  const slug = currentWorkspace?.slug || 'workspace';
  const targetKey = matched?.key || teamId;
  const targetTab = tab || 'all';
  return <Navigate to={`/${slug}/team/${targetKey}/${targetTab}`} replace />;
}

function LegacyIssueRedirect() {
  const { issueIdentifier } = useParams();
  const { currentWorkspace } = useWorkspace();
  const slug = currentWorkspace?.slug || 'workspace';
  return <Navigate to={`/${slug}/issues/${issueIdentifier}`} replace />;
}

function LegacySettingsRedirect({ fixedTab }) {
  const { tab: paramTab } = useParams();
  const location = useLocation();
  const { currentWorkspace, workspaces } = useWorkspace();
  const slug = currentWorkspace?.slug || workspaces?.[0]?.slug || 'workspace';
  const tab = fixedTab || paramTab;
  const suffix = `${location.search || ''}${location.hash || ''}`;
  if (tab === 'workspace' || !tab) {
    return <Navigate to={`/${slug}/settings${suffix}`} replace />;
  }
  return <Navigate to={`/${slug}/settings/${tab}${suffix}`} replace />;
}

function AuthRedirect({ fallback }) {
  const location = useLocation();
  const [target] = useState(() => {
    let from = location.state?.from;
    if (location.pathname === '/') {
      try {
        const saved = JSON.parse(sessionStorage.getItem('orbital_oauth_return'));
        if (saved?.expires > Date.now()) from = saved.from;
      } catch { /* Ignore unavailable storage or invalid saved values. */ }
    }
    if (typeof from !== 'string' || !/^\/[^/\\]/.test(from)) return fallback;
    const url = new URL(from, window.location.origin);
    if (url.origin !== window.location.origin || /^\/(login|register)?\/*$/i.test(url.pathname) ||
        url.pathname.startsWith('//')) return fallback;
    return url.pathname + url.search + url.hash;
  });

  useEffect(() => {
    try { sessionStorage.removeItem('orbital_oauth_return'); } catch { /* Storage disabled. */ }
  }, []);
  return <Navigate to={target} replace />;
}

function MainApp() {
  const { user, loading: authLoading, logout } = useAuth();
  const { workspaces, loading: wsLoading, workspaceError, fetchWorkspaces, currentWorkspace } = useWorkspace();

  const location = useLocation();
  const navigate = useNavigate();

  const [pendingInviteToken, setPendingInviteToken] = useState(() => {
    try {
      const params = new window.URLSearchParams(window.location.search);
      const urlToken = params.get('token');
      if (urlToken) {
        window.sessionStorage.setItem('orbital_pending_invite_token', urlToken);
        return urlToken;
      }
      const match = window.location.pathname.match(/^\/invite\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        window.sessionStorage.setItem('orbital_pending_invite_token', match[1]);
        return match[1];
      }
      return (
        window.sessionStorage.getItem('orbital_pending_invite_token') ||
        null
      );
    } catch {
      return null;
    }
  });

  // Keep invite token synced if pathname changes to /invite/:token or query has ?token=
  useEffect(() => {
    const params = new window.URLSearchParams(location.search);
    const searchToken = params.get('token');
    const match = location.pathname.match(/^\/invite\/([a-zA-Z0-9_-]+)/);
    const resolvedToken = match?.[1] || searchToken;

    if (resolvedToken) {
      try {
        window.sessionStorage.setItem('orbital_pending_invite_token', resolvedToken);
      } catch { /* Storage disabled. */ }
      setPendingInviteToken(resolvedToken);
    }
  }, [location.pathname, location.search]);
  const prevUserRef = useRef(user);
  useEffect(() => {
    if (prevUserRef.current && !user) {
      try {
        window.sessionStorage.removeItem('orbital_pending_invite_token');
        window.localStorage.removeItem('orbital_pending_invite_token');
      } catch { /* Storage disabled. */ }
      setPendingInviteToken(null);
      setShowCreate(false);
      setSkippedOnboarding(false);
    }
    prevUserRef.current = user;
  }, [user]);
  const [showCreate, setShowCreate] = useState(false);
  const [skippedOnboarding, setSkippedOnboarding] = useState(false);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [inviteError, setInviteError] = useState(null);
  const [responding, setResponding] = useState(false);
  const [inviteRetry, setInviteRetry] = useState(0);
  const [invitePreview, setInvitePreview] = useState(null);

  // Load pending invites for authenticated user
  useEffect(() => {
    let active = true;
    if (user && !pendingInviteToken) {
      api
        .get('/workspaces/invitations/my-pending')
        .then((res) => {
          if (!Array.isArray(res)) throw new Error('Invalid invitation list');
          if (active) setPendingInvites(res);
        })
        .catch((err) => {
          // If session expired on the server, reset auth state
          if (!active) return;
          if (err.status === 401) {
            logout();
          } else {
            setInviteError('Could not load invitations. Check your connection and try again.');
          }
        });
    } else {
      setPendingInvites([]);
      setInviteError(null);
    }
    return () => { active = false; };
  }, [user, pendingInviteToken, logout, inviteRetry]);

  // Load preview if unauthenticated and pendingInviteToken exists
  useEffect(() => {
    if (!user && pendingInviteToken) {
      let active = true;
      setInvitePreview(null);
      api
        .get(`/workspaces/invitations/${pendingInviteToken}`)
        .then((res) => {
          if (active) setInvitePreview(res);
        })
        .catch(() => {
          if (active) setInvitePreview(null);
        });
      return () => { active = false; };
    }
    setInvitePreview(null);
  }, [user, pendingInviteToken]);

  const respondToInvite = async (inv, action) => {
    if (responding) return;
    setResponding(true);
    setInviteError(null);
    try {
      const inviteId = inv.id || inv.membershipId;
      await api.post(`/workspaces/invitations/pending/${inviteId}/${action}`);
      setPendingInvites((prev) => prev.filter((p) => (p.id || p.membershipId) !== inviteId));
      if (action === 'accept') {
        const list = await fetchWorkspaces({ selectWorkspaceId: inv.workspace.id });
        const joined = list?.find((workspace) => workspace.id === inv.workspace.id);
        if (joined) navigate(`/${joined.slug}`);
      }
    } catch (err) {
      setInviteError(`Could not ${action} the invitation to ${inv.workspace.name}. ${err.message || 'Try again.'}`);
      if ([400, 404, 409, 410].includes(err.status)) {
        setPendingInvites((prev) => prev.filter((item) => item !== inv));
        setInviteRetry((count) => count + 1);
      }
    } finally {
      setResponding(false);
    }
  };

  const inviteFeedback = inviteError && (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4 text-xs">
      <span>{inviteError}</span>
      <button
        type="button"
        onClick={() => {
          setInviteError(null);
          setInviteRetry((count) => count + 1);
        }}
        className="h-8 rounded-md border border-border px-3 font-medium transition-colors duration-150 ease-out hover:bg-surface-hover"
      >
        Reload invitations
      </button>
    </div>
  );

  const PublicPage = PUBLIC_PAGES[location.pathname.replace(/\/+$/, '')];
  if (PublicPage) {
    return (
      <Suspense fallback={<RouteLoadingSpinner />}>
        <PublicPage />
      </Suspense>
    );
  }

  if (authLoading || (user && wsLoading && workspaces.length === 0)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shadow-sm">
          <Orbit className="w-5 h-5" />
        </div>
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading Orbital workspace...</span>
        </div>
      </div>
    );
  }

  // Handle password recovery route before invite/onboarding redirects
  if (location.pathname.replace(/\/+$/, '') === '/reset-password') {
    return (
      <Suspense fallback={<RouteLoadingSpinner />}>
        <ResetPasswordView onComplete={() => navigate(user ? '/' : '/login')} />
      </Suspense>
    );
  }

  // Unauthenticated screen
  if (!user) {
    return (
      <Suspense fallback={<RouteLoadingSpinner />}>
        <Routes>
        <Route
          path="/register"
          element={
            <RegisterView
              onSwitchToLogin={() => navigate('/login', { state: location.state })}
              invitePreview={invitePreview}
            />
          }
        />
        <Route
          path="/invite/:token"
          element={
            <LoginView
              onSwitchToRegister={() => navigate('/register', { state: location.state })}
              invitePreview={invitePreview}
            />
          }
        />
        <Route
          path="/login"
          element={
            <LoginView
              onSwitchToRegister={() => navigate('/register', { state: location.state })}
              invitePreview={invitePreview}
            />
          }
        />
        <Route
          path="*"
          element={<Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />}
        />
        </Routes>
      </Suspense>
    );
  }

  // Authenticated user with direct pending invitation token (from URL or session)
  if (pendingInviteToken) {
    const finishInvitation = (workspace) => {
      try {
        window.sessionStorage.removeItem('orbital_pending_invite_token');
        window.localStorage.removeItem('orbital_pending_invite_token');
      } catch {
        // The invite can still be closed when storage is restricted.
      }
      // The router updates in a transition. Close the invite in the same one, or /login and /register
      // are shown for a moment and redirect to the workspace instead.
      startTransition(() => setPendingInviteToken(null));
      const project = workspace?.projectId ? `/projects/${workspace.projectId}` : '';
      navigate(workspace?.slug ? `/${workspace.slug}${project}` : '/', { replace: true });
    };
    return (
      <Suspense fallback={<RouteLoadingSpinner />}>
        <AcceptInviteView
          key={pendingInviteToken}
          token={pendingInviteToken}
          onComplete={finishInvitation}
          onDecline={() => finishInvitation()}
        />
      </Suspense>
    );
  }

  if (workspaceError) {
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-sm">
        <p>Could not load your workspaces. Check your connection and try again.</p>
        <button type="button" onClick={() => fetchWorkspaces()}
          className="rounded-md bg-accent px-4 py-2 font-medium text-background transition-colors duration-150 ease-out hover:bg-accent-hover">
          Try again
        </button>
      </div>
    );
  }

  // Authenticated user with no workspace yet
  if (workspaces.length === 0 && !skippedOnboarding) {
    if (pendingInvites.length > 0 && !showCreate) {
      const inv = pendingInvites[0];
      return (
        <div className="auth-page min-h-screen bg-background flex flex-col justify-center items-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-xl p-6 shadow-xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                <Building className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-medium text-text-primary">Workspace invitation</h1>
                <p className="text-xs text-text-muted">You&apos;ve been invited to join {inv.workspace?.name}.</p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-surface-hover border border-border text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-text-secondary">Workspace:</span>
                <span className="font-medium text-text-primary">{inv.workspace?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Role:</span>
                <span className="capitalize text-accent font-medium">{inv.role}</span>
              </div>
              {inv.inviter?.name && (
                <div className="flex justify-between">
                  <span className="text-text-secondary">Invited by:</span>
                  <span className="text-text-primary">{inv.inviter.name}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {inviteFeedback}
              <button
                type="button"
                disabled={responding}
                onClick={() => respondToInvite(inv, 'accept')}
                className="w-full h-9 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium transition-colors"
              >
                Accept & Join {inv.workspace?.name}
              </button>
              <button
                type="button"
                disabled={responding}
                onClick={() => setShowCreate(true)}
                className="w-full h-8 rounded-md text-text-muted hover:text-text-primary text-xs hover:bg-surface-hover transition-colors"
              >
                Create a new workspace instead
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <>
        {inviteFeedback}
        <Suspense fallback={<RouteLoadingSpinner />}>
          <WorkspaceOnboarding onSkip={() => setSkippedOnboarding(true)} />
        </Suspense>
      </>
    );
  }

  const teamMatch = matchPath('/:workspaceSlug/team/:teamKey/*', location.pathname);
  const myIssuesMatch = matchPath('/:workspaceSlug/my-issues/*', location.pathname);
  const routeScope = teamMatch ? 'team' : myIssuesMatch ? 'my-issues' : 'all';

  return (
    <TeamProvider key={currentWorkspace?.id}>
      <IssueProvider routeTeamKey={teamMatch?.params.teamKey} routeScope={routeScope}>
        <WorkspaceApp
          pendingInvites={pendingInvites}
          respondToInvite={respondToInvite}
          responding={responding}
          inviteFeedback={inviteFeedback}
        />
      </IssueProvider>
    </TeamProvider>
  );
}

// Keep workspace-specific data and overlays within the same lifecycle.
function WorkspaceApp({ pendingInvites, respondToInvite, responding, inviteFeedback }) {
  const { currentWorkspace, workspaces } = useWorkspace();
  const { setCreateModalOpen } = useIssues();
  const location = useLocation();
  const navigate = useNavigate();
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  // Derive active section for sidebar highlighting from URL pathname
  const getActiveSectionFromPath = (pathname) => {
    if (pathname.includes('/my-issues')) return 'my-issues';
    if (pathname.includes('/projects')) return 'projects';
    if (pathname.includes('/team/')) return 'team-detail';
    if (pathname.includes('/issues') || pathname.endsWith('/all')) return 'issues';
    if (pathname.includes('/teams')) return 'teams';
    if (pathname.includes('/settings') || pathname.includes('/members') || pathname.includes('/profile')) return 'settings';
    return 'overview';
  };

  // Older workspaces may own slugs that are now reserved for legacy redirects.
  const rootSlug = location.pathname.split('/')[1];
  const isWorkspacePath = workspaces.some((workspace) => workspace.slug === rootSlug);
  const activeSection = getActiveSectionFromPath(
    isWorkspacePath ? location.pathname.slice(rootSlug.length + 1) : location.pathname
  );

  // Unified navigation handler supporting modal triggers, route paths, and legacy keys
  const handleNavigate = (target) => {
    if (target === 'inbox') {
      setInboxOpen(true);
      return;
    }
    if (target === 'search') {
      setCommandMenuOpen(true);
      return;
    }
    if (target === 'create-issue') {
      // Only issue lists render the create dialog.
      const showsIssues = ['issues', 'my-issues'].includes(activeSection) ||
        /\/team\/[^/]+(\/(all|views|issue|issues)(\/.*)?)?$/.test(location.pathname);
      if (!showsIssues) navigate(`/${currentWorkspace?.slug || 'workspace'}/issues`);
      setCreateModalOpen(true);
      return;
    }

    const wsSlug = currentWorkspace?.slug || 'workspace';
    const routeMap = {
      overview: `/${wsSlug}`,
      issues: `/${wsSlug}/issues`,
      'my-issues': `/${wsSlug}/my-issues`,
      teams: `/${wsSlug}/teams`,
      'team-detail': `/${wsSlug}/teams`,
      projects: `/${wsSlug}/projects`,
      members: `/${wsSlug}/settings/members`,
      settings: `/${wsSlug}/settings`,
      profile: `/${wsSlug}/settings/profile`,
    };

    if (routeMap[target]) {
      navigate(routeMap[target]);
      return;
    }

    if (target.startsWith('/')) {
      navigate(target);
      return;
    }

    navigate(`/${wsSlug}/${target}`);
  };

  // Load unread notifications count
  useEffect(() => {
    let active = true;
    setUnreadCount(0);
    if (currentWorkspace?.id) {
      api
        .get(`/workspaces/${currentWorkspace.id}/notifications?unreadOnly=true`)
        .then((res) => {
          if (active && res?.unreadCount !== undefined) {
            setUnreadCount(res.unreadCount);
          }
        })
        .catch((err) => {
          if (active) console.error('Failed to load notification count:', err);
        });
    }
    return () => { active = false; };
  }, [currentWorkspace?.id]);

  return (
    <>
      <AppShell
        activeSection={activeSection}
        unreadNotificationsCount={unreadCount}
        onNavigate={handleNavigate}
      >
        {inviteFeedback}
        {pendingInvites.length > 0 && (
          <div className="mb-6 space-y-2">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-4 rounded-lg bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-in fade-in"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-surface-hover border border-border flex items-center justify-center text-text-secondary shrink-0">
                    <Building className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-text-primary">
                      You&apos;ve been invited to join <span className="text-accent">{inv.workspace?.name}</span>
                    </p>
                    <p className="text-[11px] text-text-muted">
                      Role: <span className="capitalize font-medium text-text-secondary">{inv.role}</span>
                      {inv.inviter?.name ? ` • Invited by ${inv.inviter.name}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    disabled={responding}
                    onClick={() => respondToInvite(inv, 'accept')}
                    className="h-7 px-3 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium transition-colors"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={responding}
                    onClick={() => respondToInvite(inv, 'decline')}
                    className="h-7 px-2.5 rounded-md text-xs text-text-muted hover:text-text-primary hover:bg-surface-hover border border-border transition-colors"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Suspense fallback={<RouteLoadingSpinner />}>
          <Routes>
            {/* Linear-Style Workspace & Team Nested Routes */}
          <Route path="/:workspaceSlug" element={<WorkspaceRouteSync />}>
            <Route index element={<WorkspaceOverviewView onNavigate={handleNavigate} />} />
            <Route path="overview" element={<WorkspaceOverviewView onNavigate={handleNavigate} />} />
            <Route path="issues" element={<IssuesMainView scope="all" />} />
            <Route path="issues/:issueIdentifier" element={<IssuesMainView scope="all" />} />
            <Route path="all" element={<IssuesMainView scope="all" />} />
            <Route path="all/:issueIdentifier" element={<IssuesMainView scope="all" />} />
            <Route path="my-issues" element={<IssuesMainView scope="my-issues" />} />
            <Route path="my-issues/:issueIdentifier" element={<IssuesMainView scope="my-issues" />} />
            <Route
              path="teams"
              element={
                <TeamsListView
                  onSelectTeam={(team) =>
                    handleNavigate(`/${currentWorkspace?.slug || 'workspace'}/team/${team.key}/all`)
                  }
                />
              }
            />
            <Route path="projects" element={<ProjectsMainView />} />
            <Route path="projects/all" element={<ProjectsMainView />} />
            <Route path="projects/:projectId" element={<ProjectsMainView />} />
            <Route path="members" element={<SettingsMainView initialTab="members" />} />
            <Route path="settings" element={<SettingsMainView initialTab="workspace" />} />
            <Route path="settings/:tab" element={<SettingsMainView />} />
            <Route path="profile" element={<SettingsMainView initialTab="profile" />} />

            {/* Linear-Style Team Routes */}
            <Route path="team/:teamKey/all" element={<IssuesMainView scope="team" />} />
            <Route path="team/:teamKey/all/:issueIdentifier" element={<IssuesMainView scope="team" />} />
            <Route path="team/:teamKey/views/issues" element={<IssuesMainView scope="team" />} />
            <Route path="team/:teamKey/views/issues/:issueIdentifier" element={<IssuesMainView scope="team" />} />
            <Route path="team/:teamKey/projects" element={<ProjectsMainView />} />
            <Route path="team/:teamKey/projects/all" element={<ProjectsMainView />} />
            <Route path="team/:teamKey/projects/:projectId" element={<ProjectsMainView />} />
            <Route path="team/:teamKey/:tab" element={<TeamDetailView />} />
            <Route path="team/:teamKey" element={<TeamDetailView />} />
            <Route path="team/:teamKey/issue/:issueIdentifier" element={<IssuesMainView scope="team" />} />
          </Route>

          {/* Root and Auth Fallbacks */}
          <Route
            path="/"
            element={<AuthRedirect fallback={`/${currentWorkspace?.slug || workspaces[0]?.slug || 'workspace'}`} />}
          />
          {!isWorkspacePath && <>
          <Route path="/settings/profile" element={<LegacySettingsRedirect fixedTab="profile" />} />
          <Route path="/settings/members" element={<LegacySettingsRedirect fixedTab="members" />} />
          <Route
            path="/overview"
            element={<Navigate to={`/${currentWorkspace?.slug || workspaces[0]?.slug || 'workspace'}`} replace />}
          />
          <Route
            path="/login"
            element={<AuthRedirect fallback={`/${currentWorkspace?.slug || workspaces[0]?.slug || 'workspace'}`} />}
          />
          <Route
            path="/register"
            element={<AuthRedirect fallback={`/${currentWorkspace?.slug || workspaces[0]?.slug || 'workspace'}`} />}
          />

          {/* Backward-compatibility flat routes */}
          <Route
            path="/issues"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/issues`} replace />}
          />
          <Route path="/issues/:issueIdentifier" element={<LegacyIssueRedirect />} />
          <Route
            path="/my-issues"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/my-issues`} replace />}
          />
          <Route
            path="/projects"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/projects`} replace />}
          />
          <Route
            path="/teams"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/teams`} replace />}
          />
          <Route path="/teams/:teamId" element={<LegacyTeamRedirect />} />
          <Route path="/teams/:teamId/:tab" element={<LegacyTeamRedirect />} />
          <Route
            path="/members"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/settings/members`} replace />}
          />
          <Route
            path="/settings"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/settings`} replace />}
          />
          <Route path="/settings/:tab" element={<LegacySettingsRedirect />} />
          <Route
            path="/profile"
            element={<Navigate to={`/${currentWorkspace?.slug || 'workspace'}/settings/profile`} replace />}
          />
          </>}
          <Route
            path="*"
            element={<Navigate to={`/${currentWorkspace?.slug || workspaces[0]?.slug || 'workspace'}`} replace />}
            />
          </Routes>
        </Suspense>
      </AppShell>

      <CommandMenuOverlay
        isOpen={commandMenuOpen}
        onClose={() => setCommandMenuOpen(false)}
        onNavigate={handleNavigate}
        onOpenIssue={(issue) =>
          handleNavigate(
            `/${currentWorkspace?.slug || 'workspace'}/issues/${issue.identifier || issue.id}`
          )
        }
        onOpenProject={(project) => {
          const slug = currentWorkspace?.slug || 'workspace';
          const projectId = project?.id || project?._id || '';
          handleNavigate(projectId ? `/${slug}/projects/${projectId}` : `/${slug}/projects`);
        }}
      />

      <NotificationInboxModal
        isOpen={inboxOpen}
        onClose={() => setInboxOpen(false)}
        onOpenIssue={(issue) =>
          handleNavigate(
            `/${currentWorkspace?.slug || 'workspace'}/issues/${issue.identifier || issue.id}`
          )
        }
        onUnreadCountChange={setUnreadCount}
      />
    </>
  );
}

function AccountWorkspaces() {
  const { user } = useAuth();
  return (
    <WorkspaceProvider key={user?.id}>
      <MainApp />
    </WorkspaceProvider>
  );
}

export function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <AccountWorkspaces />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
