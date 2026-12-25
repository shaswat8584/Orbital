import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GithubIntegrationsSettings } from './GithubIntegrationsSettings.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: {
      id: 'ws-1',
      name: 'Core Platform',
      slug: 'core-platform',
      role: 'owner',
    },
  }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [
      { id: 'team-1', name: 'Engineering', key: 'ENG' },
      { id: 'team-2', name: 'Design', key: 'DES' },
    ],
  }),
}));

const mockInstallation = {
  id: 'inst-row-1',
  workspaceId: 'ws-1',
  installationId: '987654',
  accountLogin: 'acme-org',
  defaultTeamId: 'team-1',
  settings: {
    publishPermission: 'admins',
    publishDefault: 'opt_in',
    deleteBehavior: 'unlink',
  },
  repoMappings: {
    'acme-org/web': {
      teamId: 'team-1',
      syncMode: 'two_way',
      statusLabels: true,
    },
  },
};

describe('GithubIntegrationsSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ integration: mockInstallation });
    api.patch.mockResolvedValue({ integration: mockInstallation });
    api.post.mockResolvedValue({ importedCount: 3 });
  });

  it('renders repo mapping table, policy controls, and triggers import with includeClosed', async () => {
    render(<GithubIntegrationsSettings />);

    expect(await screen.findByText('acme-org/web')).toBeInTheDocument();
    expect(screen.getByText('@acme-org')).toBeInTheDocument();
    expect(screen.getByLabelText(/Who can publish/i)).toHaveValue('admins');
    expect(screen.getByLabelText(/Publish default/i)).toHaveValue('opt_in');
    expect(screen.getByLabelText(/On issue delete/i)).toHaveValue('unlink');

    // Toggle policy selects
    fireEvent.change(screen.getByLabelText(/Who can publish/i), {
      target: { value: 'all_members' },
    });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        expect.objectContaining({
          settings: expect.objectContaining({
            publishPermission: 'all_members',
          }),
        })
      );
    });

    fireEvent.change(screen.getByLabelText(/Publish default/i), {
      target: { value: 'opt_out' },
    });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        expect.objectContaining({
          settings: expect.objectContaining({
            publishDefault: 'opt_out',
          }),
        })
      );
    });

    // Update sync mode in repo mapping table
    fireEvent.change(screen.getByLabelText('Sync mode for acme-org/web'), {
      target: { value: 'inbound' },
    });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        expect.objectContaining({
          repoMappings: expect.objectContaining({
            'acme-org/web': expect.objectContaining({
              syncMode: 'inbound',
            }),
          }),
        })
      );
    });

    // Enable include closed and trigger import
    fireEvent.click(screen.getByLabelText(/Include closed/i));
    fireEvent.click(screen.getByRole('button', { name: /Import open issues/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github/import',
        {
          repoFullName: 'acme-org/web',
          teamId: 'team-1',
          includeClosed: true,
        }
      );
    });

    expect(
      await screen.findByText('Imported 3 issues from acme-org/web.')
    ).toBeInTheDocument();
  });
});
