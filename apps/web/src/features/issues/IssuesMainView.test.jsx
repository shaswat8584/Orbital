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
    setAssigneeFilter: vi.fn(),
    teamFilter: '',
    setTeamFilter: vi.fn(),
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
});

