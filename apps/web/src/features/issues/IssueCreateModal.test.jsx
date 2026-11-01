import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IssueCreateModal } from './IssueCreateModal.jsx';

vi.mock('./IssueContext.jsx', () => ({
  useIssues: () => ({
    createIssue: vi.fn().mockResolvedValue({ id: 'new-issue-1', title: 'New Test Issue' }),
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 'team-1', key: 'ORB', name: 'Orbital Core', statuses: [{ name: 'Todo', category: 'unstarted' }] }],
    currentTeam: { id: 'team-1', key: 'ORB', name: 'Orbital Core' },
  }),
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

  it('renders into document.body with backdrop-blur-sm overlay', () => {
    const { baseElement } = render(<IssueCreateModal isOpen={true} onClose={vi.fn()} />);

    // Renders the modal title
    expect(screen.getByRole('heading', { name: /new issue/i })).toBeInTheDocument();

    // Verify backdrop overlay is mounted directly in body
    const backdrop = baseElement.querySelector('.backdrop-blur-sm');
    expect(backdrop).toBeInTheDocument();
    expect(backdrop.classList.contains('fixed')).toBe(true);
    expect(backdrop.classList.contains('inset-0')).toBe(true);
  });

  it('closes on backdrop click', () => {
    const onCloseMock = vi.fn();
    const { baseElement } = render(<IssueCreateModal isOpen={true} onClose={onCloseMock} />);

    const backdrop = baseElement.querySelector('.backdrop-blur-sm');
    expect(backdrop).toBeInTheDocument();

    fireEvent.click(backdrop);
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('closes on Escape key press', () => {
    const onCloseMock = vi.fn();
    render(<IssueCreateModal isOpen={true} onClose={onCloseMock} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMock).toHaveBeenCalled();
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

    // ZERO un-cached api.get calls should have been made
    expect(api.get).not.toHaveBeenCalled();
  });
});

