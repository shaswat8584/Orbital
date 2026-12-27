import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IssueDetailModal } from './IssueDetailModal.jsx';

const mockUpdate = vi.fn().mockResolvedValue({});

vi.mock('./IssueContext.jsx', () => ({
  useIssues: () => ({
    updateIssue: mockUpdate,
    deleteIssue: vi.fn().mockResolvedValue({}),
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 't1', name: 'Engineering', key: 'ENG', statuses: [{ name: 'Todo' }] }],
  }),
}));

let mockWorkspaceValue = {
  currentWorkspace: { id: 'ws1', name: 'Acme Corp' },
  workspaceMembers: [
    { id: 'm-1', user: { id: 'user-1', name: 'John Doe' }, role: 'member' },
  ],
  workspaceLabels: [
    { id: 'lbl-1', name: 'Frontend', color: '#8B7CFF' },
  ],
  workspaceProjects: [
    { id: 'p-1', name: 'Orbital Core Web', teamId: 't1' },
    { id: 'p-2', name: 'Mobile App', teamId: 't2' },
  ],
  fetchWorkspaceMembers: vi.fn(),
  fetchWorkspaceLabels: vi.fn(),
  fetchWorkspaceProjects: vi.fn(),
};

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => mockWorkspaceValue,
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'user1', name: 'Test User' },
  }),
}));

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn().mockResolvedValue([]),
    patch: vi.fn().mockResolvedValue({}),
  },
}));

import { api } from '../../lib/apiClient.js';

describe('IssueDetailModal access', () => {
  const issue = { id: 'i-9', identifier: 'ENG-9', title: 'Linked', teamId: 't1', creatorId: { id: 'other' } };

  it('shows a private GitHub link without its repository or a retry button', async () => {
    api.get.mockImplementation(async (url) => (url.endsWith('/links')
      ? [{ id: 'l1', provider: 'github', type: 'issue', state: 'open', syncError: 'GitHub sync failed', restricted: true }]
      : []));
    render(<IssueDetailModal issue={issue} onClose={vi.fn()} />);
    expect(await screen.findByText('Private repository')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
    api.get.mockReset().mockResolvedValue([]);
  });

  it('hides delete from members who did not create the issue', () => {
    const { rerender } = render(<IssueDetailModal issue={issue} onClose={vi.fn()} />);
    expect(screen.queryByTitle('Delete issue')).toBeNull();
    rerender(<IssueDetailModal issue={{ ...issue, id: 'i-10', creatorId: { id: 'user1' } }} onClose={vi.fn()} />);
    expect(screen.getByTitle('Delete issue')).toBeInTheDocument();
  });
});

describe('IssueDetailModal Deep-Link & Copy Link Features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockIssue = {
    id: 'issue-123',
    identifier: 'ENG-42',
    title: 'Fix issue deep linking',
    description: 'Direct deep linking should work with URLs',
    status: 'Todo',
    priority: 'high',
    teamId: 't1',
    labelIds: [],
  };

  it('keeps a draft through a delayed save response and resets it on navigation', () => {
    const view = render(<IssueDetailModal issue={mockIssue} />);
    const title = screen.getByPlaceholderText('Issue title...');
    fireEvent.change(title, { target: { value: 'Still typing' } });
    view.rerender(<IssueDetailModal issue={{ ...mockIssue, description: 'Saved' }} />);
    expect(title).toHaveValue('Still typing');
    view.rerender(<IssueDetailModal issue={{ ...mockIssue, id: 'other', title: 'Next' }} />);
    expect(screen.getByPlaceholderText('Issue title...')).toHaveValue('Next');
  });

  it('restores the checklist after a rejected save', async () => {
    mockUpdate.mockRejectedValueOnce(new Error('Save failed'));
    render(<IssueDetailModal issue={{ ...mockIssue, description: '- [ ] Test login' }} />);
    fireEvent.click(screen.getByLabelText('Mark completed'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
    expect(screen.getByLabelText('Mark completed')).toBeEnabled();
    expect(screen.getByText('(0/1)')).toBeInTheDocument();
  });

  it('renders the issue identifier badge and copy link button', () => {
    render(<IssueDetailModal issue={mockIssue} onClose={vi.fn()} />);
    expect(screen.getByText('ENG-42')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy issue link/i })).toBeInTheDocument();
  });

  it('copies full deep-link URL to clipboard and shows "Copied" feedback', async () => {
    const writeTextMock = vi.fn().mockResolvedValue();
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(<IssueDetailModal issue={mockIssue} onClose={vi.fn()} />);

    const copyBtn = screen.getByRole('button', { name: /copy issue link/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith(`${window.location.origin}/issues/ENG-42`);
    await waitFor(() => {
      expect(screen.getByText('Copied')).toBeInTheDocument();
    });
  });

  it('triggers onClose when close button is clicked', () => {
    const onCloseMock = vi.fn();
    render(<IssueDetailModal issue={mockIssue} onClose={onCloseMock} />);

    // Click the X close button (which has no text, or click Escape)
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('renders breadcrumb hierarchy with team and issue identifier', () => {
    render(<IssueDetailModal issue={mockIssue} onClose={vi.fn()} />);
    expect(screen.getByText('Engineering')).toBeInTheDocument();
    expect(screen.getByText('Issues')).toBeInTheDocument();
    expect(screen.getByText('ENG-42')).toBeInTheDocument();
  });

  it('renders Acceptance Criteria and parses markdown task items', async () => {
    const issueWithAC = {
      ...mockIssue,
      description: 'Main task description\n\n### Acceptance Criteria\n- [ ] First requirement\n- [x] Second requirement',
    };
    render(<IssueDetailModal issue={issueWithAC} onClose={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getAllByRole('heading', { name: /acceptance criteria/i }).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('First requirement')).toBeInTheDocument();
      expect(screen.getByText('Second requirement')).toBeInTheDocument();
      expect(screen.getByText('(1/2)')).toBeInTheDocument();
    });
  });

  it('renders issue navigation counter and navigates on button click', () => {
    const mockIssue2 = {
      id: 'issue-124',
      identifier: 'ENG-43',
      title: 'Second issue',
      teamId: 't1',
    };
    const onNavigateMock = vi.fn();

    render(
      <IssueDetailModal
        issue={mockIssue}
        issues={[mockIssue, mockIssue2]}
        onNavigateIssue={onNavigateMock}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    const nextBtn = screen.getByRole('button', { name: /next issue/i });
    expect(nextBtn).toBeEnabled();
    fireEvent.click(nextBtn);
    expect(onNavigateMock).toHaveBeenCalledWith(mockIssue2);
  });

  it('consumes cached members and filtered projects from WorkspaceContext with 0 api.get calls', async () => {
    render(<IssueDetailModal issue={mockIssue} onClose={vi.fn()} />);

    await waitFor(() => {
      // Cached member John Doe should be rendered in Assignee options
      expect(screen.getByText('John Doe')).toBeInTheDocument();

      // Cached project Orbital Core Web (team t1) should be in Project options
      expect(screen.getByText('Orbital Core Web')).toBeInTheDocument();
    });

    // Mobile App (team t2) should NOT be in Project options for issue on team t1
    expect(screen.queryByText('Mobile App')).not.toBeInTheDocument();

    // ZERO un-cached workspace members, labels, or projects calls should have been made
    const workspaceCalls = api.get.mock.calls.filter((call) =>
      /\/workspaces\/.*\/(members|labels|projects)/.test(String(call[0]))
    );
    expect(workspaceCalls).toHaveLength(0);
  });
});
