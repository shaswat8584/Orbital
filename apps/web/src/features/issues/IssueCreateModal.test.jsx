import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IssueCreateModal } from './IssueCreateModal.jsx';

const mockCreateIssue = vi.fn().mockResolvedValue({ id: 'new-issue-1', title: 'New Test Issue' });

vi.mock('./IssueContext.jsx', () => ({
  useIssues: () => ({
    createIssue: mockCreateIssue,
  }),
}));

const DEFAULT_TEAMS = [
  {
    id: 'team-1',
    key: 'ORB',
    name: 'Orbital Core',
    statuses: [
      { name: 'Backlog', category: 'backlog' },
      { name: 'Todo', category: 'unstarted' },
      { name: 'In Progress', category: 'started' },
    ],
  },
  {
    id: 'team-2',
    key: 'MOB',
    name: 'Orbital Mobile',
    statuses: [
      { name: 'Triage', category: 'unstarted' },
      { name: 'Developing', category: 'started' },
    ],
  },
];

let mockTeamContextValue = {
  teams: DEFAULT_TEAMS,
  currentTeam: { id: 'team-1', key: 'ORB', name: 'Orbital Core' },
  loading: false,
  teamsReady: true,
  error: null,
  fetchTeams: vi.fn(),
};

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => mockTeamContextValue,
}));

import { api } from '../../lib/apiClient.js';

let mockWorkspaceContextValue = {
  currentWorkspace: { id: 'ws-1', name: 'Orbital Workspace' },
  workspaceMembers: [],
  workspaceLabels: [],
  workspaceProjects: [],
  fetchWorkspaceMembers: vi.fn(),
  fetchWorkspaceLabels: vi.fn(),
  fetchWorkspaceProjects: vi.fn(),
};

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => mockWorkspaceContextValue,
}));

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn().mockResolvedValue([]),
    post: vi.fn().mockResolvedValue({}),
  },
}));

describe('IssueCreateModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTeamContextValue = {
      teams: DEFAULT_TEAMS,
      currentTeam: { id: 'team-1', key: 'ORB', name: 'Orbital Core' },
      loading: false,
      teamsReady: true,
      error: null,
      fetchTeams: vi.fn(),
    };
    mockWorkspaceContextValue = {
      currentWorkspace: { id: 'ws-1', name: 'Orbital Workspace' },
      workspaceMembers: [
        { id: 'm-1', user: { id: 'u-1', name: 'Alice Smith' }, role: 'owner' },
      ],
      workspaceLabels: [
        { id: 'lbl-1', name: 'Bug', color: '#ff0000' },
      ],
      workspaceProjects: [
        { id: 'proj-1', name: 'Orbital Web', teamId: 'team-1' },
        { id: 'proj-2', name: 'Orbital Mobile', teamId: 'team-2' },
      ],
      fetchWorkspaceMembers: vi.fn(),
      fetchWorkspaceLabels: vi.fn(),
      fetchWorkspaceProjects: vi.fn(),
    };
  });

  it('warns when the saved issue could not be sent to GitHub', async () => {
    mockCreateIssue.mockResolvedValueOnce({ id: 'i', identifier: 'ORB-7', githubSyncFailed: true });
    const onClose = vi.fn();
    const onCreated = vi.fn();
    render(<IssueCreateModal isOpen onClose={onClose} onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText('Issue title'), { target: { value: 'Broken sync' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create issue' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Issue ORB-7 created, but not sent to GitHub');
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockCreateIssue).toHaveBeenCalledTimes(1);
  });

  it('renders full-screen canvas into document.body with breadcrumbs and title input', () => {
    const { baseElement } = render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    // Verify full-screen canvas layout
    const canvas = baseElement.querySelector('[data-testid="issue-create-canvas"]');
    expect(canvas).toBeInTheDocument();
    expect(canvas.classList.contains('fixed')).toBe(true);
    expect(canvas.classList.contains('inset-0')).toBe(true);
    expect(canvas.classList.contains('w-full')).toBe(true);
    expect(canvas.classList.contains('h-full')).toBe(true);
    expect(canvas.classList.contains('bg-background')).toBe(true);
    expect(canvas.classList.contains('z-50')).toBe(true);

    // Breadcrumbs hierarchy
    expect(screen.getByText('Orbital Core')).toBeInTheDocument();
    expect(screen.getByText('Issues')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /new issue/i })).toBeInTheDocument();

    // Title input
    const titleInput = screen.getByPlaceholderText('Issue title...');
    expect(titleInput).toBeInTheDocument();
    expect(titleInput.classList.contains('text-3xl')).toBe(true);

    // Sidebar Properties
    expect(screen.getByText('Properties')).toBeInTheDocument();
    expect(screen.getByText('Team')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
    expect(screen.getByText('Priority')).toBeInTheDocument();
    expect(screen.getByText('Assignee')).toBeInTheDocument();
    expect(screen.getByText('Project')).toBeInTheDocument();
    expect(screen.getAllByText('Labels').length).toBeGreaterThan(0);
  });

  it('closes on Escape key press', () => {
    const onCloseMock = vi.fn();
    render(<IssueCreateModal isOpen={true} onClose={onCloseMock} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('closes on Cancel button click', () => {
    const onCloseMock = vi.fn();
    render(<IssueCreateModal isOpen={true} onClose={onCloseMock} />);

    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    fireEvent.click(cancelBtn);
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('closes on Close (X) button click', () => {
    const onCloseMock = vi.fn();
    render(<IssueCreateModal isOpen={true} onClose={onCloseMock} />);

    const closeBtn = screen.getByRole('button', { name: /close modal/i });
    fireEvent.click(closeBtn);
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('disables submit button when title is empty or only whitespace', () => {
    render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    const submitBtn = screen.getByRole('button', { name: /create issue/i });
    expect(submitBtn).toBeDisabled();

    const titleInput = screen.getByPlaceholderText('Issue title...');
    fireEvent.change(titleInput, { target: { value: '   ' } });
    expect(submitBtn).toBeDisabled();
  });

  it('submits issue creation with title and selected sidebar properties', async () => {
    const onCloseMock = vi.fn();
    const onCreatedMock = vi.fn();
    render(
      <IssueCreateModal
        isOpen={true}
        onClose={onCloseMock}
        onCreated={onCreatedMock}
      />
    );

    const titleInput = screen.getByPlaceholderText('Issue title...');
    fireEvent.change(titleInput, { target: { value: 'Refactor modal to full-screen canvas' } });

    // Select Priority High
    const prioritySelect = screen.getByLabelText(/priority/i);
    fireEvent.change(prioritySelect, { target: { value: 'high' } });

    // Select Assignee Alice Smith
    const assigneeSelect = screen.getByLabelText(/assignee/i);
    fireEvent.change(assigneeSelect, { target: { value: 'u-1' } });

    // Select Project Orbital Web
    const projectSelect = screen.getByLabelText(/project/i);
    fireEvent.change(projectSelect, { target: { value: 'proj-1' } });

    const submitBtn = screen.getByRole('button', { name: /create issue/i });
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateIssue).toHaveBeenCalledWith({
        teamId: 'team-1',
        title: 'Refactor modal to full-screen canvas',
        description: '',
        status: 'Todo',
        priority: 'high',
        assigneeId: 'u-1',
        projectId: 'proj-1',
        labelIds: [],
      });
      expect(onCreatedMock).toHaveBeenCalled();
      expect(onCloseMock).toHaveBeenCalled();
    });
  });

  it('displays error banner if creation fails', async () => {
    mockCreateIssue.mockRejectedValueOnce(new Error('Network error on issue creation'));

    render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    const titleInput = screen.getByPlaceholderText('Issue title...');
    fireEvent.change(titleInput, { target: { value: 'Failing issue' } });

    const submitBtn = screen.getByRole('button', { name: /create issue/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Network error on issue creation')).toBeInTheDocument();
    });
  });

  it('does NOT contain keyboard shortcut hints or Ctrl+Enter tips', () => {
    render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.queryByText(/Ctrl\+Enter/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tip: Press/i)).not.toBeInTheDocument();
  });

  it('consumes cached members and filtered projects from WorkspaceContext with 0 api.get calls', () => {
    render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    // Cached member Alice Smith should be present in Assignee options
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();

    // Project Orbital Web (team-1) should be present in Project options
    expect(screen.getByText('Orbital Web')).toBeInTheDocument();

    // Project Orbital Mobile (team-2) should NOT be present since selectedTeamId is team-1
    expect(screen.queryByText('Orbital Mobile')).not.toBeInTheDocument();

    // ZERO un-cached members, labels, or projects api.get calls should have been made
    const cachedCalls = api.get.mock.calls.filter((call) =>
      /\/(members|labels|projects)/.test(String(call[0]))
    );
    expect(cachedCalls).toHaveLength(0);
  });

  it('resets form state when reopened with isOpen=true', () => {
    const { rerender } = render(<IssueCreateModal isOpen={false} onClose={vi.fn()} />);

    // Open modal
    rerender(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);
    const titleInput = screen.getByPlaceholderText('Issue title...');
    expect(titleInput.value).toBe('');
    fireEvent.change(titleInput, { target: { value: 'Draft Issue' } });
    expect(titleInput.value).toBe('Draft Issue');

    // Close modal
    rerender(<IssueCreateModal isOpen={false} onClose={vi.fn()} />);

    // Re-open modal
    rerender(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);
    const freshTitleInput = screen.getByPlaceholderText('Issue title...');
    expect(freshTitleInput.value).toBe('');
  });

  it('switches available statuses and resets mismatched project when team selection changes', async () => {
    render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    // Initially team-1 is selected, default status is 'Todo'
    const statusSelect = screen.getByLabelText(/status/i);
    expect(statusSelect.value).toBe('Todo');

    // Project proj-1 is available and can be selected
    const projectSelect = screen.getByLabelText(/project/i);
    fireEvent.change(projectSelect, { target: { value: 'proj-1' } });
    expect(projectSelect.value).toBe('proj-1');

    // Switch team to team-2
    const teamSelect = screen.getByLabelText(/team/i);
    fireEvent.change(teamSelect, { target: { value: 'team-2' } });

    // Status should reset to team-2 default unstarted status ('Triage')
    await waitFor(() => {
      expect(statusSelect.value).toBe('Triage');
      // Mismatched project from team-1 should be cleared
      expect(projectSelect.value).toBe('');
      // team-2 project 'Orbital Mobile' should now be present inside projectSelect
      expect(projectSelect).toHaveTextContent('Orbital Mobile');
      // team-1 project 'Orbital Web' should NOT be present inside projectSelect
      expect(projectSelect).not.toHaveTextContent('Orbital Web');
    });
  });

  it('keeps draft editable and blocks submit while teams load, then submits once ready', async () => {
    mockTeamContextValue = {
      teams: [],
      currentTeam: null,
      loading: true,
      teamsReady: false,
      error: null,
      fetchTeams: vi.fn(),
    };

    const { rerender } = render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    const titleInput = screen.getByLabelText(/issue title/i);
    fireEvent.change(titleInput, { target: { value: 'Draft survives team load' } });

    const teamSelect = screen.getByLabelText(/team/i);
    expect(teamSelect).toBeDisabled();
    expect(teamSelect).toHaveTextContent('Loading teams');

    const submitBtn = screen.getByRole('button', { name: /create issue/i });
    expect(submitBtn).toBeDisabled();

    // Keyboard shortcut must also be blocked while teams load
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    expect(mockCreateIssue).not.toHaveBeenCalled();

    // Teams finish loading
    mockTeamContextValue = {
      teams: DEFAULT_TEAMS,
      currentTeam: { id: 'team-1', key: 'ORB', name: 'Orbital Core' },
      loading: false,
      teamsReady: true,
      error: null,
      fetchTeams: vi.fn(),
    };
    rerender(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/team/i)).not.toBeDisabled();
      expect(screen.getByRole('button', { name: /create issue/i })).not.toBeDisabled();
    });

    // Draft title is preserved
    expect(screen.getByLabelText(/issue title/i)).toHaveValue('Draft survives team load');

    fireEvent.click(screen.getByRole('button', { name: /create issue/i }));
    await waitFor(() => {
      expect(mockCreateIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId: 'team-1',
          title: 'Draft survives team load',
        })
      );
    });
  });
});
