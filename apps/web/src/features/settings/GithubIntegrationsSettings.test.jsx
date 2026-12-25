import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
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

const mockRepos = [
  { fullName: 'acme-org/web', name: 'web', private: false, defaultBranch: 'main' },
  { fullName: 'acme-org/api', name: 'api', private: true, defaultBranch: 'main' },
  { fullName: 'acme-org/docs', name: 'docs', private: false, defaultBranch: 'main' },
];

function LocationSearchProbe() {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
}

function renderSettings(initialEntry = '/core-platform/settings/integrations') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <GithubIntegrationsSettings />
      <LocationSearchProbe />
    </MemoryRouter>
  );
}

describe('GithubIntegrationsSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url.endsWith('/repos')) {
        return Promise.resolve({ repos: mockRepos });
      }
      if (url.endsWith('/install-url')) {
        return Promise.resolve({
          url: 'https://github.com/apps/orbital-app/installations/new?state=abc',
        });
      }
      return Promise.resolve({ integration: mockInstallation });
    });
    api.patch.mockResolvedValue({ integration: mockInstallation });
    api.post.mockResolvedValue({ importedCount: 3 });
  });

  it('renders repo mapping table, policy controls, and triggers import with includeClosed', async () => {
    renderSettings();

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

  it('filters already-mapped repos in the live select and maps a selected repo', async () => {
    renderSettings();

    const repoSelect = await screen.findByLabelText('Repository name');
    await waitFor(() => {
      expect(repoSelect.tagName).toBe('SELECT');
      expect(repoSelect).toHaveValue('acme-org/api');
    });

    const optionTexts = Array.from(repoSelect.querySelectorAll('option')).map(
      (opt) => opt.textContent
    );
    expect(optionTexts).toEqual(['acme-org/api (private)', 'acme-org/docs']);

    fireEvent.change(repoSelect, { target: { value: 'acme-org/docs' } });
    fireEvent.click(screen.getByRole('button', { name: /Add repo/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        expect.objectContaining({
          repoMappings: expect.objectContaining({
            'acme-org/web': expect.any(Object),
            'acme-org/docs': expect.objectContaining({
              teamId: 'team-1',
              syncMode: 'two_way',
              statusLabels: true,
            }),
          }),
        })
      );
    });
  });

  it('starts 1-click GitHub connect and toggles manual connect fallback', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/install-url')) {
        return Promise.resolve({
          url: 'https://github.com/apps/orbital-app/installations/new?state=abc',
        });
      }
      return Promise.resolve({ integration: null });
    });

    const assignSpy = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, assign: assignSpy },
    });

    try {
      renderSettings();

      const connectBtn = await screen.findByRole('button', {
        name: /Connect GitHub/i,
      });
      expect(screen.queryByLabelText(/Installation ID/i)).not.toBeInTheDocument();

      // Toggle manual connect fallback
      fireEvent.click(screen.getByRole('button', { name: /Manual connect/i }));
      expect(screen.getByLabelText(/Installation ID/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/GitHub org or user/i)).toBeInTheDocument();

      // Trigger 1-click connect
      fireEvent.click(connectBtn);
      await waitFor(() => {
        expect(api.get).toHaveBeenCalledWith(
          '/workspaces/ws-1/integrations/github/install-url'
        );
        expect(assignSpy).toHaveBeenCalledWith(
          'https://github.com/apps/orbital-app/installations/new?state=abc'
        );
      });
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it('shows error banner when GitHub App install URL is not configured', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/install-url')) {
        return Promise.reject(new Error('GitHub App slug is not configured'));
      }
      return Promise.resolve({ integration: null });
    });

    renderSettings();

    fireEvent.click(
      await screen.findByRole('button', { name: /Connect GitHub/i })
    );

    expect(
      await screen.findByText('GitHub App slug is not configured')
    ).toBeInTheDocument();
  });

  it('shows connected banner and strips ?github=connected query param', async () => {
    renderSettings('/core-platform/settings/integrations?github=connected');

    expect(
      await screen.findByText('GitHub App connected')
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('location-search')).toHaveTextContent('');
    });
  });

  it('shows mapped error banner and strips ?github=error&reason=already_linked', async () => {
    renderSettings(
      '/core-platform/settings/integrations?github=error&reason=already_linked&tab=gh'
    );

    expect(
      await screen.findByText(
        'This GitHub installation is already linked to another workspace.'
      )
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('location-search')).toHaveTextContent('?tab=gh');
    });
  });
});
