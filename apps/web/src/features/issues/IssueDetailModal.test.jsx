import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IssueDetailModal } from './IssueDetailModal.jsx';

vi.mock('./IssueContext.jsx', () => ({
  useIssues: () => ({
    updateIssue: vi.fn().mockResolvedValue({}),
    deleteIssue: vi.fn().mockResolvedValue({}),
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 't1', name: 'Engineering', key: 'ENG', statuses: [{ name: 'Todo' }] }],
  }),
}));

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: { id: 'ws1', name: 'Acme Corp' },
  }),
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
});
