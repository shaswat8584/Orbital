import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WorkspaceCreateModal } from './WorkspaceCreateModal.jsx';

const mockCreateWorkspace = vi.fn();
const mockFetchWorkspaces = vi.fn();

vi.mock('./WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    createWorkspace: mockCreateWorkspace,
    fetchWorkspaces: mockFetchWorkspaces,
  }),
}));

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { api } from '../../lib/apiClient.js';

describe('WorkspaceCreateModal Dual-Mode Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders in create mode by default', () => {
    render(<WorkspaceCreateModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Create workspace' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Workspace name/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create workspace' })).toBeInTheDocument();
  });

  it('tracks typed names until the slug is edited manually', () => {
    render(<WorkspaceCreateModal isOpen onClose={vi.fn()} />);
    const name = screen.getByLabelText(/Workspace name/i);
    const slug = screen.getByLabelText(/Workspace URL slug/i);
    for (const char of 'Pinout') fireEvent.change(name, { target: { value: name.value + char } });
    expect(slug).toHaveValue('pinout');
    fireEvent.change(slug, { target: { value: 'custom-name' } });
    fireEvent.change(name, { target: { value: 'Updated name' } });
    expect(slug).toHaveValue('custom-name');
  });

  it('leaves automatic slug resolution to the server', async () => {
    const created = { id: 'ws1', name: 'Acme Corp', slug: 'acme-corp' };
    mockCreateWorkspace.mockResolvedValueOnce(created);
    const onWorkspaceReady = vi.fn();
    const onClose = vi.fn();

    render(<WorkspaceCreateModal isOpen onClose={onClose} onWorkspaceReady={onWorkspaceReady} />);

    fireEvent.change(screen.getByLabelText(/Workspace name/i), {
      target: { value: 'Acme Corp' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create workspace' }));

    await waitFor(() => {
      expect(mockCreateWorkspace).toHaveBeenCalledWith({
        name: 'Acme Corp',
        slug: undefined,
      });
      expect(onWorkspaceReady).toHaveBeenCalledWith(created);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('opens in join mode when initialMode is join', () => {
    render(<WorkspaceCreateModal isOpen={true} initialMode="join" onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Join a workspace' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Invitation link or token/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join workspace' })).toBeInTheDocument();
  });

  it('extracts token from full URL and previews invitation metadata', async () => {
    api.get.mockResolvedValueOnce({
      workspace: { name: 'Apollo Space', slug: 'apollo' },
      inviter: { name: 'Neil A.', email: 'neil@apollo.org' },
      role: 'member',
      email: 'pilot@apollo.org',
    });

    render(<WorkspaceCreateModal isOpen={true} initialMode="join" onClose={vi.fn()} />);

    const input = screen.getByLabelText(/Invitation link or token/i);
    fireEvent.change(input, {
      target: { value: 'https://orbital.app/?token=0123456789abcdef0123456789abcdef' },
    });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/workspaces/invitations/0123456789abcdef0123456789abcdef'
      );
      expect(screen.getByText('Apollo Space')).toBeInTheDocument();
      expect(screen.getByText(/Neil A\./i)).toBeInTheDocument();
    });
  });

  it('submits join workspace and calls accept API', async () => {
    api.get.mockResolvedValueOnce({
      workspace: { name: 'Apollo Space', slug: 'apollo' },
      inviter: { name: 'Neil A.' },
      role: 'member',
    });
    const workspace = { id: 'ws2', slug: 'apollo' };
    api.post.mockResolvedValueOnce({ membership: { workspaceId: workspace.id, workspace } });
    const onWorkspaceReady = vi.fn();
    const onClose = vi.fn();

    render(<WorkspaceCreateModal isOpen={true} initialMode="join" onClose={onClose} onWorkspaceReady={onWorkspaceReady} />);

    const input = screen.getByLabelText(/Invitation link or token/i);
    fireEvent.change(input, {
      target: { value: '0123456789abcdef0123456789abcdef' },
    });

    await waitFor(() => {
      expect(screen.getByText('Apollo Space')).toBeInTheDocument();
    });

    const joinBtn = screen.getByRole('button', { name: 'Join workspace' });
    fireEvent.click(joinBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/workspaces/invitations/accept', {
        token: '0123456789abcdef0123456789abcdef',
      });
      expect(mockFetchWorkspaces).toHaveBeenCalledWith({ selectWorkspaceId: workspace.id });
      expect(onWorkspaceReady).toHaveBeenCalledWith(workspace);
    });
  });
});

