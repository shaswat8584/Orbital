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
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { api } from '../../lib/apiClient.js';

describe('AcceptInviteView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders invitation details with preview metadata and authenticated user profile', async () => {
    api.get.mockResolvedValueOnce({
      workspace: { name: 'Acme Rocketry', slug: 'acme-rocketry' },
      inviter: { name: 'Wile E.', email: 'coyote@acme.com' },
      role: 'member',
      email: 'teammate@example.com',
    });

    render(<AcceptInviteView token="valid-token-123" onComplete={vi.fn()} onDecline={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Join Acme Rocketry')).toBeInTheDocument();
      expect(screen.getAllByText(/Wile E\./i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Invited Teammate/i)).toBeInTheDocument();
      expect(screen.getByText(/teammate@example.com/i)).toBeInTheDocument();
      expect(screen.getByText('Accept & Join Acme Rocketry')).toBeInTheDocument();
    });
  });

  it('calls accept API and notifies completion on button click', async () => {
    api.get.mockResolvedValueOnce({
      workspace: { name: 'Acme Rocketry', slug: 'acme-rocketry' },
      inviter: { name: 'Wile E.', email: 'coyote@acme.com' },
      role: 'member',
      email: 'teammate@example.com',
    });
    api.post.mockResolvedValueOnce({ status: 'success' });
    const onComplete = vi.fn();

    render(<AcceptInviteView token="valid-token-123" onComplete={onComplete} onDecline={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Accept & Join Acme Rocketry')).toBeInTheDocument();
    });

    const acceptBtn = screen.getByText('Accept & Join Acme Rocketry');
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/workspaces/invitations/accept', {
        token: 'valid-token-123',
      });
      expect(screen.getByText(/Invitation accepted\.? Redirecting/i)).toBeInTheDocument();
    });
  });

  it('renders error message if invitation preview or acceptance fails', async () => {
    api.get.mockResolvedValueOnce({
      workspace: { name: 'Acme Rocketry', slug: 'acme-rocketry' },
      inviter: { name: 'Wile E.', email: 'coyote@acme.com' },
      role: 'member',
      email: 'teammate@example.com',
    });
    api.post.mockRejectedValueOnce(new Error('Invalid or expired invitation token'));

    render(<AcceptInviteView token="expired-token" onComplete={vi.fn()} onDecline={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Accept & Join Acme Rocketry')).toBeInTheDocument();
    });

    const acceptBtn = screen.getByText('Accept & Join Acme Rocketry');
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(screen.getByText('Unable to accept invitation')).toBeInTheDocument();
      expect(screen.getByText(/Invalid or expired invitation token/i)).toBeInTheDocument();
    });
  });

  it('triggers onDecline callback when clicking decline', async () => {
    api.get.mockResolvedValueOnce({
      workspace: { name: 'Acme Rocketry', slug: 'acme-rocketry' },
    });
    const onDecline = vi.fn();
    render(<AcceptInviteView token="token" onComplete={vi.fn()} onDecline={onDecline} />);

    await waitFor(() => {
      expect(screen.getByText('Decline or do this later')).toBeInTheDocument();
    });

    const declineBtn = screen.getByText('Decline or do this later');
    fireEvent.click(declineBtn);

    expect(onDecline).toHaveBeenCalledTimes(1);
  });
});
