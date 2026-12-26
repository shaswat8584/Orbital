import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceMembersView } from './WorkspaceMembersView.jsx';
import { useWorkspace } from './WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('./WorkspaceContext.jsx', () => ({ useWorkspace: vi.fn() }));
vi.mock('../../lib/apiClient.js', () => ({ api: { post: vi.fn(), delete: vi.fn() } }));

const invitation = {
  id: 'invite',
  role: 'member',
  status: 'invited',
  invitationToken: 'token',
  user: { name: 'Ada', email: 'ada@example.com' },
};

function workspace(id, fetchWorkspaceMembers) {
  useWorkspace.mockReturnValue({ currentWorkspace: { id, role: 'owner' }, fetchWorkspaceMembers });
}

afterEach(() => vi.unstubAllGlobals());

describe('Workspace members', () => {
  it('keeps pending roles read-only and revokes through the invitation endpoint', async () => {
    const load = vi.fn().mockResolvedValueOnce([invitation]).mockResolvedValue([]);
    workspace('first', load);
    render(<WorkspaceMembersView />);
    fireEvent.click(await screen.findByRole('button', { name: /Revoke invitation for/ }));
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke invitation' }));
    expect(await screen.findByText('Invitation revoked')).toBeInTheDocument();
    expect(api.delete).toHaveBeenCalledWith('/workspaces/first/invitations/invite');
    expect(await screen.findByText('0 members')).toBeInTheDocument();
  });

  it('drops dialogs and late member results when the workspace changes', async () => {
    let resolveFirst;
    const first = new Promise(resolve => { resolveFirst = resolve; });
    workspace('first', () => first);
    const { rerender } = render(<WorkspaceMembersView />);
    fireEvent.click(screen.getByRole('button', { name: 'Invite member' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    workspace('second', async () => []);
    rerender(<WorkspaceMembersView />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => { resolveFirst([invitation]); });
    expect(screen.queryByText('Ada')).toBeNull();
    expect(screen.getByText('0 members')).toBeInTheDocument();
  });

  it('retries load errors and reports clipboard failures separately from resending', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([invitation]);
    workspace('first', load);
    render(<WorkspaceMembersView />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Ada')).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith({ forceRefresh: true, throwOnError: true });
    vi.stubGlobal('navigator', {});
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText(/Could not copy/)).toBeInTheDocument();
    expect(screen.queryByText('Copied')).toBeNull();
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } });
    api.post.mockResolvedValue({ invitationToken: 'new-token' });
    fireEvent.click(screen.getByRole('button', { name: /Resend invitation/ }));
    expect(await screen.findByText(/Invitation resent. Allow clipboard access/)).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(3);
  });
});
