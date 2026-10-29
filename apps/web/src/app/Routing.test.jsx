import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';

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
    currentWorkspace: { id: 'ws1', name: 'Core Platform', slug: 'core' },
    workspaces: [{ id: 'ws1', name: 'Core Platform', slug: 'core' }],
    loading: false,
    fetchWorkspaces: vi.fn(),
  }),
}));

vi.mock('../features/teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 'team1', name: 'Core Eng', key: 'ENG' }],
    currentTeam: { id: 'team1', name: 'Core Eng', key: 'ENG' },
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
  const { issueIdentifier } = useParams();
  return <div data-testid="route-issue-detail">Issue: {issueIdentifier}</div>;
}

function MockRoutingHarness({ initialEntries }) {
  return (
    <MemoryRouter initialEntries={initialEntries} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<div data-testid="route-overview">Overview View</div>} />
        <Route path="/overview" element={<Navigate to="/" replace />} />
        <Route path="/issues" element={<div data-testid="route-issues">All Issues View</div>} />
        <Route path="/issues/:issueIdentifier" element={<IssueRouteVerifier />} />
        <Route path="/my-issues" element={<div data-testid="route-my-issues">My Issues View</div>} />
        <Route path="/my-issues/:issueIdentifier" element={<IssueRouteVerifier />} />
        <Route path="/projects" element={<div data-testid="route-projects">Projects View</div>} />
        <Route path="/projects/:projectId" element={<div data-testid="route-project-detail">Project Detail View</div>} />
        <Route path="/teams" element={<div data-testid="route-teams">Teams List View</div>} />
        <Route path="/teams/:teamId" element={<div data-testid="route-team-detail">Team Detail View</div>} />
        <Route path="/settings" element={<div data-testid="route-settings">Settings View</div>} />
        <Route path="/members" element={<div data-testid="route-members">Members View</div>} />
        <Route path="/profile" element={<div data-testid="route-profile">Profile View</div>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('React Router URL Routing & Deep Linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders overview on root URL "/"', () => {
    render(<MockRoutingHarness initialEntries={['/']} />);
    expect(screen.getByTestId('route-overview')).toBeInTheDocument();
  });

  it('navigates directly to "/issues" when URL is accessed', () => {
    render(<MockRoutingHarness initialEntries={['/issues']} />);
    expect(screen.getByTestId('route-issues')).toBeInTheDocument();
  });

  it('navigates directly to "/my-issues" when URL is accessed', () => {
    render(<MockRoutingHarness initialEntries={['/my-issues']} />);
    expect(screen.getByTestId('route-my-issues')).toBeInTheDocument();
  });

  it('supports deep linking to team detail "/teams/:teamId"', () => {
    render(<MockRoutingHarness initialEntries={['/teams/team1']} />);
    expect(screen.getByTestId('route-team-detail')).toBeInTheDocument();
  });

  it('supports deep linking to project detail "/projects/:projectId"', () => {
    render(<MockRoutingHarness initialEntries={['/projects/proj-99']} />);
    expect(screen.getByTestId('route-project-detail')).toBeInTheDocument();
  });

  it('supports direct issue deep linking "/issues/:issueIdentifier" with human key', () => {
    render(<MockRoutingHarness initialEntries={['/issues/ENG-42']} />);
    expect(screen.getByTestId('route-issue-detail')).toBeInTheDocument();
    expect(screen.getByText('Issue: ENG-42')).toBeInTheDocument();
  });

  it('supports direct issue deep linking with MongoDB ObjectId', () => {
    render(<MockRoutingHarness initialEntries={['/issues/507f1f77bcf86cd799439011']} />);
    expect(screen.getByTestId('route-issue-detail')).toBeInTheDocument();
    expect(screen.getByText('Issue: 507f1f77bcf86cd799439011')).toBeInTheDocument();
  });

  it('supports direct issue deep linking under "/my-issues/:issueIdentifier"', () => {
    render(<MockRoutingHarness initialEntries={['/my-issues/ENG-108']} />);
    expect(screen.getByTestId('route-issue-detail')).toBeInTheDocument();
    expect(screen.getByText('Issue: ENG-108')).toBeInTheDocument();
  });

  it('redirects unknown route to root "/"', async () => {
    render(<MockRoutingHarness initialEntries={['/non-existent-random-route']} />);
    await waitFor(() => {
      expect(screen.getByTestId('route-overview')).toBeInTheDocument();
    });
  });
});
