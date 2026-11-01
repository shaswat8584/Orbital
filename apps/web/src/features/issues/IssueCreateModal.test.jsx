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

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws-1', name: 'Orbital Workspace' },
  }),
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
});

