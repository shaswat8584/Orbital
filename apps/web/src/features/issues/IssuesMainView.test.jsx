import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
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
      if (endpoint === '/issues/ENG-99') {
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
      expect(api.get).toHaveBeenCalledWith('/issues/ENG-99');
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

