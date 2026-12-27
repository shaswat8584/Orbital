import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ProjectsMainView as ProjectsPage } from './ProjectsMainView.jsx';
import { IssueProvider } from '../issues/IssueContext.jsx';
import { ProjectDetailView } from './ProjectDetailView.jsx';
import { ProjectModal } from './ProjectModal.jsx';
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

const MOCK_WORKSPACE = { id: 'ws-1', slug: 'acme', name: 'Acme' };
const MOCK_MEMBERS = [];
const MOCK_TEAM = { id: 'team-1', key: 'ENG', name: 'Engineering' };
const MOCK_TEAMS = [MOCK_TEAM];
let teamState;

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: MOCK_WORKSPACE,
    workspaceMembers: MOCK_MEMBERS,
    fetchWorkspaceProjects: mockFetchWorkspaceProjects,
    fetchWorkspaceMembers: mockFetchWorkspaceMembers,
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => teamState,
}));

vi.mock('../auth/AuthContext.jsx', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

function ProjectsMainView() {
  return <IssueProvider><ProjectsPage /></IssueProvider>;
}

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

describe('ProjectsMainView & ProjectDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue([]);
    teamState = { teams: MOCK_TEAMS, currentTeam: MOCK_TEAM };
    mockFetchWorkspaceMembers.mockResolvedValue([]);
    mockFetchWorkspaceProjects.mockResolvedValue([]);
  });

  it('does not show workspace projects for an unknown team URL', async () => {
    mockFetchWorkspaceProjects.mockResolvedValue([{ id: 'one', name: 'Another team', teamId: 'team-1' }]);
    render(
      <MemoryRouter initialEntries={['/acme/team/UNKNOWN/projects/all']}>
        <Routes>
          <Route path="/:workspaceSlug/team/:teamKey/projects/all" element={<ProjectsMainView />} />
          <Route path="/:workspaceSlug/projects" element={<div>All projects</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Team not found');
    expect(screen.queryByText('Another team')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View all projects' }));
    expect(await screen.findByText('All projects')).toBeInTheDocument();
  });

  it('creates one linked issue before project cache loads, closes and refreshes detail', async () => {
    const project = { id: 'p1', name: 'Launch', teamId: 'team-1', status: 'planned', stats: {} };
    const issue = { id: 'i1', identifier: 'ENG-1', title: 'Release notes', status: 'Todo' };
    const issues = [];
    api.get.mockImplementation(async (url) => {
      if (url === '/projects/p1') return { project };
      if (url === '/projects/p1/issues') return [...issues];
      return [];
    });
    api.post.mockImplementation(async () => {
      issues.push(issue);
      return { issue };
    });
    render(
      <MemoryRouter initialEntries={['/acme/team/ENG/projects/p1']}>
        <Routes>
          <Route path="/:workspaceSlug/team/:teamKey/projects/:projectId" element={<ProjectsMainView />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Add issue' }));
    fireEvent.change(await screen.findByPlaceholderText('Issue title...'), { target: { value: issue.title } });
    fireEvent.click(screen.getByRole('button', { name: /create issue/i }));
    expect(await screen.findByText(issue.title)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Issue title...')).toBeNull();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/teams/team-1/issues', expect.objectContaining({ projectId: 'p1' }));
    expect(api.get.mock.calls.filter(([url]) => url === '/projects/p1')).toHaveLength(2);
    expect(api.get.mock.calls.filter(([url]) => url.startsWith('/workspaces/ws-1/issues?'))).toHaveLength(2);
  });

  it('keeps project drafts through team loading, retry and refresh', async () => {
    const modal = () => <ProjectModal isOpen onClose={vi.fn()} />;
    teamState = { teams: [], loading: true };
    const { rerender } = render(modal());
    const name = await screen.findByPlaceholderText(/mobile app redesign/i);
    fireEvent.change(name, { target: { value: 'Draft' } });
    const submit = screen.getByRole('button', { name: 'Create project' });
    expect(submit).toBeDisabled();
    teamState = { teams: [], error: 'Offline', fetchTeams: vi.fn() };
    rerender(modal());
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(teamState.fetchTeams).toHaveBeenCalledWith({ forceRefresh: true });
    const teams = [MOCK_TEAM, { id: 'team-2', name: 'Design', key: 'DS' }];
    teamState = { teams, teamsReady: true };
    rerender(modal());
    expect(submit).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Team'), { target: { value: 'team-2' } });
    teamState = { teams: [...teams], currentTeam: MOCK_TEAM, teamsReady: true };
    rerender(modal());
    expect(screen.getByLabelText('Team')).toHaveValue('team-2');
    expect(name).toHaveValue('Draft');
  });

  it('offers a retry when project loading fails and only shows empty results after success', async () => {
    mockFetchWorkspaceProjects.mockRejectedValueOnce(new Error('Offline'));
    render(<MemoryRouter><ProjectsMainView /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    expect(screen.queryByText('No projects found')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No projects found')).toBeInTheDocument();
    expect(mockFetchWorkspaceProjects).toHaveBeenLastCalledWith({ forceRefresh: true, throwOnError: true });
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
