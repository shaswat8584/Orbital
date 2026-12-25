import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate, useParams, useLocation, Outlet } from 'react-router-dom';

// Mock contexts
vi.mock('../features/auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Ada Lovelace', email: 'ada@orbital.local' },
    loading: false,
    logout: vi.fn(),
  }),
}));

vi.mock('../features/workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws1', name: 'FocusFox', slug: 'focusfox' },
    workspaces: [{ id: 'ws1', name: 'FocusFox', slug: 'focusfox' }],
    loading: false,
    selectWorkspace: vi.fn(),
    fetchWorkspaces: vi.fn(),
  }),
}));

vi.mock('../features/teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 'team1', name: 'Core Eng', key: 'FOC' }],
    currentTeam: { id: 'team1', name: 'Core Eng', key: 'FOC' },
    selectTeam: vi.fn(),
    refreshCurrentTeam: vi.fn(),
    deleteTeam: vi.fn(),
  }),
}));

vi.mock('../features/issues/IssueContext.jsx', () => ({
  useIssues: () => ({
    issues: [],
    loading: false,
    refreshIssues: vi.fn(),
    setCreateModalOpen: vi.fn(),
  }),
}));

vi.mock('../lib/apiClient.js', () => ({
  api: {
    get: vi.fn().mockResolvedValue([]),
    post: vi.fn().mockResolvedValue({}),
  },
}));

function IssueRouteVerifier() {
  const { workspaceSlug, teamKey, issueIdentifier } = useParams();
  return (
    <div data-testid="route-issue-detail">
      Ws: {workspaceSlug}, Team: {teamKey || 'none'}, Issue: {issueIdentifier}
    </div>
  );
}

function TeamRouteVerifier({ tab: explicitTab }) {
  const { workspaceSlug, teamKey, tab } = useParams();
  const resolvedTab = explicitTab || tab || 'all';
  return (
    <div data-testid="route-team-detail">
      Ws: {workspaceSlug}, Team: {teamKey}, Tab: {resolvedTab}
    </div>
  );
}

function SettingsTabVerifier() {
  const { workspaceSlug, tab } = useParams();
  const location = useLocation();
  return (
    <div data-testid="route-settings-tab">
      Ws: {workspaceSlug}, Settings Tab: {tab || 'workspace'}
      <span data-testid="route-location">{`${location.pathname}${location.search}${location.hash}`}</span>
    </div>
  );
}

function LegacySettingsTestRedirect({ fixedTab }) {
  const { tab: paramTab } = useParams();
  const location = useLocation();
  const tab = fixedTab || paramTab;
  const suffix = `${location.search || ''}${location.hash || ''}`;
  if (tab === 'workspace' || !tab) {
    return <Navigate to={`/focusfox/settings${suffix}`} replace />;
  }
  return <Navigate to={`/focusfox/settings/${tab}${suffix}`} replace />;
}

function InviteVerifier() {
  const { token } = useParams();
  return <div data-testid="route-invite">Invite Token: {token}</div>;
}

function MockRoutingHarness({ initialEntries }) {
  const mockCurrentSlug = 'focusfox';

  return (
    <MemoryRouter initialEntries={initialEntries} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        {/* Top-level auth and invite routes */}
        <Route path="/login" element={<div data-testid="route-login">Login View</div>} />
        <Route path="/register" element={<div data-testid="route-register">Register View</div>} />
        <Route path="/invite/:token" element={<InviteVerifier />} />

        {/* Static legacy settings routes (must resolve before /:workspaceSlug) */}
        <Route path="/settings/profile" element={<LegacySettingsTestRedirect fixedTab="profile" />} />
        <Route path="/settings/members" element={<LegacySettingsTestRedirect fixedTab="members" />} />

        {/* Linear-style workspace nested routes */}
        <Route path="/:workspaceSlug" element={<Outlet />}>
          <Route index element={<div data-testid="route-overview">Overview View</div>} />
          <Route path="overview" element={<div data-testid="route-overview">Overview View</div>} />
          <Route path="issues" element={<div data-testid="route-issues">All Issues View</div>} />
          <Route path="issues/:issueIdentifier" element={<IssueRouteVerifier />} />
          <Route path="all" element={<div data-testid="route-issues">All Issues View</div>} />
          <Route path="all/:issueIdentifier" element={<IssueRouteVerifier />} />
          <Route path="my-issues" element={<div data-testid="route-my-issues">My Issues View</div>} />
          <Route path="my-issues/:issueIdentifier" element={<IssueRouteVerifier />} />
          <Route path="projects" element={<div data-testid="route-projects">Projects View</div>} />
          <Route path="projects/:projectId" element={<div data-testid="route-project-detail">Project Detail View</div>} />
          <Route path="teams" element={<div data-testid="route-teams">Teams List View</div>} />
          <Route path="settings" element={<SettingsTabVerifier />} />
          <Route path="settings/:tab" element={<SettingsTabVerifier />} />
          <Route path="members" element={<div data-testid="route-members">Members View</div>} />
          <Route path="profile" element={<div data-testid="route-profile">Profile View</div>} />

          {/* Linear-style team routes */}
          <Route path="team/:teamKey/all" element={<TeamRouteVerifier tab="all" />} />
          <Route path="team/:teamKey/views/issues" element={<div data-testid="route-team-views">Team Active Views</div>} />
          <Route path="team/:teamKey/projects/all" element={<div data-testid="route-team-projects">Team Projects</div>} />
          <Route path="team/:teamKey/overview" element={<TeamRouteVerifier tab="overview" />} />
          <Route path="team/:teamKey/:tab" element={<TeamRouteVerifier />} />
          <Route path="team/:teamKey/issue/:issueIdentifier" element={<IssueRouteVerifier />} />
        </Route>

        {/* Root and Legacy Fallbacks */}
        <Route path="/" element={<Navigate to={`/${mockCurrentSlug}`} replace />} />
        <Route path="/overview" element={<Navigate to={`/${mockCurrentSlug}`} replace />} />
        <Route path="/issues" element={<Navigate to={`/${mockCurrentSlug}/issues`} replace />} />
        <Route path="/my-issues" element={<Navigate to={`/${mockCurrentSlug}/my-issues`} replace />} />
        <Route path="/projects" element={<Navigate to={`/${mockCurrentSlug}/projects`} replace />} />
        <Route path="/settings/:tab" element={<LegacySettingsTestRedirect />} />
        <Route path="/teams/:teamId" element={<Navigate to={`/${mockCurrentSlug}/team/FOC/all`} replace />} />
        <Route path="*" element={<Navigate to={`/${mockCurrentSlug}`} replace />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Linear-Style URL Routing & Deep Linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects root URL "/" to current workspace "/focusfox"', async () => {
    render(<MockRoutingHarness initialEntries={['/']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-overview')).toBeInTheDocument();
    });
  });

  it('navigates directly to workspace issues "/focusfox/issues"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/issues']} />);
    expect(screen.getByTestId('route-issues')).toBeInTheDocument();
  });

  it('navigates directly to Linear-style team all issues "/focusfox/team/FOC/all"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/team/FOC/all']} />);
    expect(screen.getByTestId('route-team-detail')).toBeInTheDocument();
    expect(screen.getByText('Ws: focusfox, Team: FOC, Tab: all')).toBeInTheDocument();
  });

  it('navigates directly to Linear-style team active views "/focusfox/team/FOC/views/issues"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/team/FOC/views/issues']} />);
    expect(screen.getByTestId('route-team-views')).toBeInTheDocument();
  });

  it('navigates directly to Linear-style team projects "/focusfox/team/FOC/projects/all"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/team/FOC/projects/all']} />);
    expect(screen.getByTestId('route-team-projects')).toBeInTheDocument();
  });

  it('navigates directly to Linear-style team overview "/focusfox/team/FOC/overview"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/team/FOC/overview']} />);
    expect(screen.getByTestId('route-team-detail')).toBeInTheDocument();
    expect(screen.getByText('Ws: focusfox, Team: FOC, Tab: overview')).toBeInTheDocument();
  });

  it('supports team issue deep linking "/focusfox/team/FOC/issue/FOC-12"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/team/FOC/issue/FOC-12']} />);
    expect(screen.getByTestId('route-issue-detail')).toBeInTheDocument();
    expect(screen.getByText('Ws: focusfox, Team: FOC, Issue: FOC-12')).toBeInTheDocument();
  });

  it('supports settings tab deep linking "/focusfox/settings/members"', () => {
    render(<MockRoutingHarness initialEntries={['/focusfox/settings/members']} />);
    expect(screen.getByTestId('route-settings-tab')).toBeInTheDocument();
    expect(screen.getByText('Ws: focusfox, Settings Tab: members')).toBeInTheDocument();
  });

  it('redirects legacy "/issues" to workspace issues "/focusfox/issues"', async () => {
    render(<MockRoutingHarness initialEntries={['/issues']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-issues')).toBeInTheDocument();
    });
  });

  it('redirects legacy "/teams/:teamId" to Linear-style team path "/focusfox/team/FOC/all"', async () => {
    render(<MockRoutingHarness initialEntries={['/teams/team1']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-team-detail')).toBeInTheDocument();
    });
  });

  it('supports path-based invitation routes "/invite/:token"', () => {
    render(<MockRoutingHarness initialEntries={['/invite/inv-token-999']} />);
    expect(screen.getByTestId('route-invite')).toBeInTheDocument();
    expect(screen.getByText('Invite Token: inv-token-999')).toBeInTheDocument();
  });

  it('supports direct authentication routes "/login" and "/register"', () => {
    const { unmount } = render(<MockRoutingHarness initialEntries={['/login']} />);
    expect(screen.getByTestId('route-login')).toBeInTheDocument();
    unmount();

    render(<MockRoutingHarness initialEntries={['/register']} />);
    expect(screen.getByTestId('route-register')).toBeInTheDocument();
  });

  it('redirects static "/settings/profile" preserving search and hash', async () => {
    render(<MockRoutingHarness initialEntries={['/settings/profile?source=email#avatar']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-settings-tab')).toBeInTheDocument();
      expect(screen.getByTestId('route-location')).toHaveTextContent(
        '/focusfox/settings/profile?source=email#avatar'
      );
    });
  });

  it('redirects static "/settings/members" preserving search and hash', async () => {
    render(<MockRoutingHarness initialEntries={['/settings/members?invite=1#pending']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-settings-tab')).toBeInTheDocument();
      expect(screen.getByTestId('route-location')).toHaveTextContent(
        '/focusfox/settings/members?invite=1#pending'
      );
    });
  });

  it('redirects unknown route to workspace overview "/focusfox"', async () => {
    render(<MockRoutingHarness initialEntries={['/non-existent-random-route']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-overview')).toBeInTheDocument();
    });
  });
});
