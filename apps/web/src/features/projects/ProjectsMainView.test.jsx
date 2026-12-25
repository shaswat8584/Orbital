import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ProjectsMainView } from './ProjectsMainView.jsx';
import { ProjectDetailView } from './ProjectDetailView.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockFetchWorkspaceProjects = vi.fn();
const mockFetchWorkspaceMembers = vi.fn();
const mockRefreshIssues = vi.fn();

const MOCK_WORKSPACE = { id: 'ws-1', slug: 'acme', name: 'Acme' };
const MOCK_MEMBERS = [];
const MOCK_TEAM = { id: 'team-1', key: 'ENG', name: 'Engineering' };
const MOCK_TEAMS = [MOCK_TEAM];

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: MOCK_WORKSPACE,
    workspaceMembers: MOCK_MEMBERS,
    fetchWorkspaceProjects: mockFetchWorkspaceProjects,
    fetchWorkspaceMembers: mockFetchWorkspaceMembers,
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: MOCK_TEAMS,
    currentTeam: MOCK_TEAM,
  }),
}));

vi.mock('../issues/IssueContext.jsx', () => ({
  useIssues: () => ({
    refreshIssues: mockRefreshIssues,
  }),
}));

vi.mock('../issues/IssueCreateModal.jsx', () => ({
  IssueCreateModal: () => null,
}));

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

describe('ProjectsMainView & ProjectDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchWorkspaceMembers.mockResolvedValue([]);
    mockFetchWorkspaceProjects.mockResolvedValue([]);
  });

  it('navigates to ${baseProjectPath}/${id} after creating a project and refreshes cache first', async () => {
    const createdProject = {
      id: 'proj-42',
      name: 'Launch Orbital',
      status: 'planned',
      teamId: { id: 'team-1', key: 'ENG', name: 'Engineering' },
      stats: { totalIssues: 0, completedIssues: 0, progressPercentage: 0 },
    };

    const callOrder = [];
    mockFetchWorkspaceProjects.mockImplementation(async (opts) => {
      if (opts?.forceRefresh) {
        callOrder.push('refresh');
        return [createdProject];
      }
      return [];
    });

    api.post.mockImplementation(async () => {
      callOrder.push('post');
      return { project: createdProject };
    });

    api.get.mockImplementation(async (url) => {
      if (url === '/projects/proj-42') return { project: createdProject };
      if (url === '/projects/proj-42/issues') return [];
      return {};
    });

    render(
      <MemoryRouter initialEntries={['/acme/projects']}>
        <LocationDisplay />
        <Routes>
          <Route path="/:workspaceSlug/projects" element={<ProjectsMainView />} />
          <Route path="/:workspaceSlug/projects/:projectId" element={<ProjectsMainView />} />
        </Routes>
      </MemoryRouter>
    );

    const newProjectBtn = await screen.findByRole('button', { name: /new project/i });
    fireEvent.click(newProjectBtn);

    const nameInput = await screen.findByPlaceholderText(/mobile app redesign/i);
    fireEvent.change(nameInput, { target: { value: 'Launch Orbital' } });

    const submitBtn = screen.getByRole('button', { name: /create project/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/acme/projects/proj-42');
    });
    expect(callOrder).toEqual(['post', 'refresh']);
  });

  it('keeps prior status and displays visible error banner when status PATCH fails', async () => {
    const initialProject = {
      id: 'proj-1',
      name: 'Alpha Project',
      status: 'planned',
      teamId: { id: 'team-1', key: 'ENG', name: 'Engineering' },
      stats: { totalIssues: 0, completedIssues: 0, progressPercentage: 0 },
    };

    api.get.mockImplementation(async (url) => {
      if (url === '/projects/proj-1') return { project: initialProject };
      if (url === '/projects/proj-1/issues') return [];
      return {};
    });

    api.patch.mockRejectedValue(new Error('Permission denied'));

    render(
      <ProjectDetailView
        projectId="proj-1"
        onBack={vi.fn()}
        onOpenIssue={vi.fn()}
        onCreateIssue={vi.fn()}
      />
    );

    const statusSelect = await screen.findByLabelText('Project status');
    expect(statusSelect).toHaveValue('planned');

    fireEvent.change(statusSelect, { target: { value: 'completed' } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Permission denied');
    });
    expect(statusSelect).toHaveValue('planned');
  });
});
