import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AcceptInviteView } from './AcceptInviteView.jsx';

// Mock contexts and apiClient
vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Invited Teammate', email: 'teammate@example.com' },
  }),
}));

vi.mock('./WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    fetchWorkspaces: vi.fn(),
  }),
}));

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    post: vi.fn(),
  },
}));

import { api } from '../../lib/apiClient.js';

describe('AcceptInviteView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders invitation details with authenticated user profile', () => {
    render(<AcceptInviteView token="valid-token-123" onComplete={vi.fn()} onDecline={vi.fn()} />);

    expect(screen.getByText("You've Been Invited!")).toBeInTheDocument();
    expect(screen.getByText(/Invited Teammate/i)).toBeInTheDocument();
    expect(screen.getByText(/teammate@example.com/i)).toBeInTheDocument();
    expect(screen.getByText('Accept & Join Workspace')).toBeInTheDocument();
  });

  it('calls accept API and notifies completion on button click', async () => {
    api.post.mockResolvedValueOnce({ status: 'success' });
    const onComplete = vi.fn();

    render(<AcceptInviteView token="valid-token-123" onComplete={onComplete} onDecline={vi.fn()} />);

    const acceptBtn = screen.getByText('Accept & Join Workspace');
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/workspaces/invitations/accept', {
        token: 'valid-token-123',
      });
      expect(screen.getByText(/Invitation accepted! Redirecting/i)).toBeInTheDocument();
    });
  });

  it('renders error message if invitation is invalid or expired', async () => {
    api.post.mockRejectedValueOnce(new Error('Invalid or expired invitation token'));

    render(<AcceptInviteView token="expired-token" onComplete={vi.fn()} onDecline={vi.fn()} />);

    const acceptBtn = screen.getByText('Accept & Join Workspace');
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(screen.getByText('Unable to accept invitation')).toBeInTheDocument();
      expect(screen.getByText(/Invalid or expired invitation token/i)).toBeInTheDocument();
    });
  });

  it('triggers onDecline callback when clicking decline', () => {
    const onDecline = vi.fn();
    render(<AcceptInviteView token="token" onComplete={vi.fn()} onDecline={onDecline} />);

    const declineBtn = screen.getByText('Decline or do this later');
    fireEvent.click(declineBtn);

    expect(onDecline).toHaveBeenCalledTimes(1);
  });
});

