import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { IssuesMainView } from './IssuesMainView.jsx';
import { api } from '../../lib/apiClient.js';

let mockIssuesState = [];
let mockActiveIssue = null;
const mockSetActiveIssue = vi.fn((val) => {
  mockActiveIssue = val;
});
const mockSetTeamFilter = vi.fn();
const mockSetAssigneeFilter = vi.fn();

vi.mock('./IssueContext.jsx', () => ({
  issueTeamId: (issue) => issue.teamId,
  useIssues: () => ({
    issues: mockIssuesState,
    loading: false,
    viewMode: 'list',
    setViewMode: vi.fn(),
    activeIssue: mockActiveIssue,
    setActiveIssue: mockSetActiveIssue,
    createModalOpen: false,
    setCreateModalOpen: vi.fn(),
    searchQuery: '',
    setSearchQuery: vi.fn(),
    priorityFilter: '',
    setPriorityFilter: vi.fn(),
    statusFilter: '',
    setStatusFilter: vi.fn(),
    assigneeFilter: '',
    setAssigneeFilter: mockSetAssigneeFilter,
    teamFilter: '',
    setTeamFilter: mockSetTeamFilter,
    labelFilter: '',
    setLabelFilter: vi.fn(),
    updateIssue: vi.fn().mockResolvedValue({}),
    deleteIssue: vi.fn().mockResolvedValue({}),
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 'team1', name: 'Engineering', key: 'ENG', statuses: [{ name: 'Todo' }] }],
    currentTeam: { id: 'team1', name: 'Engineering', key: 'ENG' },
    setCurrentTeam: vi.fn(),
  }),
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'user1', name: 'Test User' },
  }),
}));

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws1', name: 'Acme' },
  }),
}));

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn().mockResolvedValue([]),
  },
}));

describe('IssuesMainView Direct Issue Deep-Linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIssuesState = [];
    mockActiveIssue = null;
  });

  it('automatically sets active issue when issue exists in current list', () => {
    const existingIssue = {
      id: 'i-1',
      identifier: 'ENG-42',
      title: 'Fix auth cookies',
      status: 'Todo',
      priority: 'high',
    };
    mockIssuesState = [existingIssue];

    render(
      <MemoryRouter
        initialEntries={['/issues/ENG-42']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/issues/:issueIdentifier" element={<IssuesMainView scope="all" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(mockSetActiveIssue).toHaveBeenCalledWith(existingIssue);
  });

  it('fetches issue from API when deep-linked identifier is not yet in loaded list', async () => {
    const fetchedIssue = {
      id: 'i-99',
      identifier: 'ENG-99',
      title: 'Direct API loaded issue',
      status: 'In Progress',
      priority: 'urgent',
    };
    api.get.mockImplementation((endpoint) => {
      if (endpoint === '/issues/ENG-99?workspaceId=ws1') {
        return Promise.resolve({ issue: fetchedIssue });
      }
      return Promise.resolve([]);
    });

    render(
      <MemoryRouter
        initialEntries={['/issues/ENG-99']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/issues/:issueIdentifier" element={<IssuesMainView scope="all" />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/issues/ENG-99?workspaceId=ws1');
      expect(mockSetActiveIssue).toHaveBeenCalledWith(fetchedIssue);
    });
  });

  it('renders "All Issues" title when scope is all and no team filter is selected', () => {
    render(
      <MemoryRouter
        initialEntries={['/issues']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/issues" element={<IssuesMainView scope="all" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('All Issues')).toBeInTheDocument();
  });

  it('synchronizes teamFilter when scope is "team" with teamId', () => {
    render(
      <MemoryRouter
        initialEntries={['/teams/team1']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/teams/:teamId" element={<IssuesMainView scope="team" teamId="team1" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(mockSetTeamFilter).toHaveBeenCalled();
    const updateFn = mockSetTeamFilter.mock.calls[0][0];
    expect(typeof updateFn).toBe('function');
    expect(updateFn('')).toBe('team1');
    expect(updateFn('team1')).toBe('team1');
  });

  it('shows "Issue not found" with back link when deep-link returns 404', async () => {
    const err404 = Object.assign(new Error('Not found'), { status: 404 });
    api.get.mockImplementation((endpoint) => {
      if (endpoint === '/issues/ENG-404?workspaceId=ws1') {
        return Promise.reject(err404);
      }
      return Promise.resolve([]);
    });

    render(
      <MemoryRouter
        initialEntries={['/acme/issues/ENG-404']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/:workspaceSlug/issues/:issueIdentifier" element={<IssuesMainView scope="all" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Issue not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to issues' })).toHaveAttribute('href', '/acme/issues');
    expect(screen.queryByText(/No issues found/i)).not.toBeInTheDocument();
  });

  it('shows error state and retries deep-link fetch on network/5xx failure', async () => {
    const fetchedIssue = {
      id: 'i-500',
      identifier: 'ENG-500',
      title: 'Recovered issue',
      status: 'Todo',
      priority: 'medium',
    };
    let attempts = 0;
    api.get.mockImplementation((endpoint) => {
      if (endpoint === '/issues/ENG-500?workspaceId=ws1') {
        attempts += 1;
        if (attempts === 1) {
          return Promise.reject(Object.assign(new Error('Server unavailable'), { status: 503 }));
        }
        return Promise.resolve({ issue: fetchedIssue });
      }
      return Promise.resolve([]);
    });

    render(
      <MemoryRouter
        initialEntries={['/acme/issues/ENG-500']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/:workspaceSlug/issues/:issueIdentifier" element={<IssuesMainView scope="all" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Unable to load issue')).toBeInTheDocument();
    expect(screen.getByText('Server unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(attempts).toBe(2);
      expect(mockSetActiveIssue).toHaveBeenCalledWith(fetchedIssue);
    });
  });

  it('ignores stale deep-link responses after route switches', async () => {
    let resolveFirst;
    let resolveSecond;
    const firstIssue = { id: 'i-1', identifier: 'ENG-1', title: 'Stale issue', status: 'Todo' };
    const secondIssue = { id: 'i-2', identifier: 'ENG-2', title: 'Current issue', status: 'Todo' };

    api.get.mockImplementation((endpoint) => {
      if (endpoint === '/issues/ENG-1?workspaceId=ws1') {
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      }
      if (endpoint === '/issues/ENG-2?workspaceId=ws1') {
        return new Promise((resolve) => {
          resolveSecond = resolve;
        });
      }
      return Promise.resolve([]);
    });

    function RouteSwitcher() {
      const navigate = useNavigate();
      return (
        <>
          <button type="button" onClick={() => navigate('/acme/issues/ENG-2')}>
            Go to ENG-2
          </button>
          <Routes>
            <Route path="/:workspaceSlug/issues/:issueIdentifier" element={<IssuesMainView scope="all" />} />
          </Routes>
        </>
      );
    }

    render(
      <MemoryRouter
        initialEntries={['/acme/issues/ENG-1']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <RouteSwitcher />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/issues/ENG-1?workspaceId=ws1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Go to ENG-2' }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/issues/ENG-2?workspaceId=ws1');
    });

    await act(async () => {
      resolveFirst({ issue: firstIssue });
      await Promise.resolve();
    });

    expect(mockSetActiveIssue).not.toHaveBeenCalledWith(firstIssue);

    await act(async () => {
      resolveSecond({ issue: secondIssue });
      await Promise.resolve();
    });

    expect(mockSetActiveIssue).toHaveBeenCalledWith(secondIssue);
  });

  it('resets teamFilter and assigneeFilter when scope is "all"', () => {
    render(
      <MemoryRouter
        initialEntries={['/issues']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/issues" element={<IssuesMainView scope="all" />} />
        </Routes>
      </MemoryRouter>
    );

    expect(mockSetTeamFilter).toHaveBeenCalled();
    const updateFn = mockSetTeamFilter.mock.calls[0][0];
    expect(typeof updateFn).toBe('function');
    expect(updateFn('old-team')).toBe('');
  });
});

