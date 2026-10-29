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
});
