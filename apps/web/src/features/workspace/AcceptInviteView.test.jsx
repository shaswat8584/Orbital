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

const fetchWorkspaces = vi.fn();
vi.mock('./WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    fetchWorkspaces,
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
    const workspace = { id: 'ws-2', slug: 'acme-rocketry' };
    const joined = { ...workspace, membershipId: 'm-2', role: 'admin' };
    api.post.mockResolvedValueOnce({ membership: { workspace, role: 'admin' } });
    fetchWorkspaces.mockResolvedValueOnce([{ id: 'ws-1' }, joined]);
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
      expect(fetchWorkspaces).toHaveBeenCalledWith({ selectWorkspaceId: workspace.id });
      expect(onComplete).toHaveBeenCalledWith(joined);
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
      expect(screen.getByText('Invitation error')).toBeInTheDocument();
      expect(screen.getByText(/Invalid or expired invitation token/i)).toBeInTheDocument();
    });
  });

  it('declines the previewed invitation', async () => {
    api.get.mockResolvedValueOnce({
      id: 'target',
      workspace: { name: 'Acme Rocketry', slug: 'acme-rocketry' },
    });
    api.post.mockResolvedValueOnce({ success: true });
    const onDecline = vi.fn();
    render(<AcceptInviteView token="token" onComplete={vi.fn()} onDecline={onDecline} />);

    fireEvent.click(await screen.findByText('Decline invitation'));
    await waitFor(() => expect(onDecline).toHaveBeenCalledTimes(1));
    expect(api.post).toHaveBeenCalledWith('/workspaces/invitations/pending/target/decline');
  });

  it('opens the project after joining with a project link, which cannot be declined', async () => {
    const workspace = { id: 'ws-2', name: 'Acme', slug: 'acme' };
    api.get.mockResolvedValueOnce({ kind: 'link', workspace, project: { id: 'p1', name: 'Rover' }, inviter: null, role: 'member' });
    api.post.mockResolvedValueOnce({ membership: { workspace, project: { id: 'p1' } } });
    fetchWorkspaces.mockResolvedValueOnce([workspace]);
    const onComplete = vi.fn();
    render(<AcceptInviteView token="token" onComplete={onComplete} onDecline={vi.fn()} />);

    expect(await screen.findByText('Join Rover')).toBeInTheDocument();
    expect(screen.queryByText('Decline invitation')).toBeNull();
    fireEvent.click(screen.getByText('Accept & Join Acme'));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith({ ...workspace, projectId: 'p1' }));
  });

  it('leaves the invitation pending when deciding later', async () => {
    api.get.mockResolvedValueOnce({ workspace: { name: 'Acme Rocketry' } });
    const onDecline = vi.fn();
    render(<AcceptInviteView token="token" onDecline={onDecline} />);
    fireEvent.click(await screen.findByText('Decide later'));
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(api.post).not.toHaveBeenCalled();
  });
});
