import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { GithubIntegrationsSettings } from './GithubIntegrationsSettings.jsx';
import { SettingsMainView } from './SettingsMainView.jsx';
import { api } from '../../lib/apiClient.js';

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const defaultWorkspace = { id: 'ws-1', name: 'Core Platform', slug: 'core-platform', role: 'owner' };
let activeWorkspace = defaultWorkspace;
vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({ currentWorkspace: activeWorkspace }),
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
    activeWorkspace = defaultWorkspace;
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

  it('isolates accounts, delayed repos and the picker during a workspace switch', async () => {
    let finishRepos;
    const pendingRepos = new Promise((resolve) => { finishRepos = resolve; });
    api.get.mockImplementation(async (url) => {
      if (url.endsWith('/repos')) return pendingRepos;
      if (url.includes('/available-installations')) {
        return { installations: [{ installationId: '123', accountLogin: 'second-org' }] };
      }
      return { integrations: url.includes('/ws-1/') ? [mockInstallation] : [] };
    });
    const view = () => (
      <MemoryRouter initialEntries={['/core-platform/settings/integrations?github=pick&picker=first']}>
        <Link to="/pinout/settings/integrations">Switch workspace</Link>
        <Routes>
          <Route path="/:workspaceSlug/settings/:tab" element={<SettingsMainView />} />
        </Routes>
      </MemoryRouter>
    );
    const { rerender } = render(view());
    expect(await screen.findByText('acme-org/web')).toBeInTheDocument();
    expect(await screen.findByText('@second-org')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Switch workspace'));
    expect(screen.getByText('Loading workspace')).toBeInTheDocument();
    expect(screen.queryByText('acme-org/web')).toBeNull();
    expect(screen.queryByText('@second-org')).toBeNull();
    activeWorkspace = { id: 'ws-2', slug: 'pinout', role: 'owner' };
    rerender(view());
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
    await act(async () => { finishRepos({ repos: mockRepos }); });
    expect(screen.queryByText('acme-org/api')).toBeNull();
    expect(api.get.mock.calls.filter(([url]) => url.endsWith('/repos'))).toEqual([
      ['/workspaces/ws-1/integrations/github/repos'],
    ]);
  });

  it('renders repo mapping table, policy controls, and triggers import with includeClosed', async () => {
    renderSettings();

    expect(await screen.findByText('acme-org/web')).toBeInTheDocument();
    expect(screen.getByText('@acme-org')).toBeInTheDocument();
    expect(screen.getByLabelText(/Who can publish/i)).toHaveValue('admins');
    expect(screen.getByLabelText(/Publish default/i)).toHaveValue('opt_in');
    expect(screen.getByLabelText(/On issue delete/i)).toHaveValue('unlink');

    // Toggle policy selects (omits installationId to sync across all installations)
    fireEvent.change(screen.getByLabelText(/Who can publish/i), {
      target: { value: 'all_members' },
    });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        {
          settings: expect.objectContaining({
            publishPermission: 'all_members',
          }),
        }
      );
    });

    fireEvent.change(screen.getByLabelText(/Publish default/i), {
      target: { value: 'opt_out' },
    });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        {
          settings: expect.objectContaining({
            publishDefault: 'opt_out',
          }),
        }
      );
    });

    // Update sync mode in repo mapping table via atomic repoMappingPatch
    fireEvent.change(screen.getByLabelText('Sync mode for acme-org/web'), {
      target: { value: 'inbound' },
    });
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        {
          installationId: '987654',
          repoMappingPatch: {
            repoFullName: 'acme-org/web',
            mapping: expect.objectContaining({
              syncMode: 'inbound',
            }),
          },
        }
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
        {
          installationId: '987654',
          repoMappingPatch: {
            repoFullName: 'acme-org/docs',
            mapping: {
              teamId: 'team-1',
              syncMode: 'two_way',
              statusLabels: true,
            },
          },
        }
      );
    });
  });

  it('starts OAuth and keeps manual connect separate from installation', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/oauth-url')) {
        return Promise.resolve({ url: 'https://github.com/login/oauth/authorize?state=abc' });
      }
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
          '/workspaces/ws-1/integrations/github/oauth-url',
          expect.objectContaining({ signal: expect.any(AbortSignal) })
        );
        expect(assignSpy).toHaveBeenCalledWith(
          'https://github.com/login/oauth/authorize?state=abc'
        );
      });
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it('keeps OAuth failures on the integrations page instead of redirecting to installation', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/oauth-url')) {
        const err = new Error('GitHub OAuth not configured');
        err.status = 503;
        return Promise.reject(err);
      }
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
      await screen.findByText(/GitHub connection is unavailable/)
    ).toBeInTheDocument();
    expect(api.get.mock.calls.some(([url]) => url.endsWith('/install-url'))).toBe(false);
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

  it.each([
    ['oauth_cancelled', /GitHub authorization was canceled/],
    ['oauth_redirect_mismatch', /GitHub rejected the callback URL/],
    ['oauth_failed', /GitHub authorization failed/],
  ])('explains %s and removes callback parameters', async (reason, message) => {
    renderSettings('/core-platform/settings/integrations?github=error&reason=' + reason + '&tab=gh');
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('?tab=gh');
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

  it('sorts mapped and available repositories alphabetically', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/repos')) {
        return Promise.resolve({
          repos: [
            { fullName: 'acme-org/zeta', name: 'zeta', private: false, defaultBranch: 'main' },
            { fullName: 'acme-org/Alpha', name: 'Alpha', private: false, defaultBranch: 'main' },
            { fullName: 'acme-org/beta', name: 'beta', private: true, defaultBranch: 'main' },
          ],
        });
      }
      return Promise.resolve({
        integration: {
          ...mockInstallation,
          repoMappings: {
            'acme-org/z-mapped': { teamId: 'team-1', syncMode: 'two_way', statusLabels: true },
            'acme-org/A-mapped': { teamId: 'team-1', syncMode: 'two_way', statusLabels: true },
            'acme-org/m-mapped': { teamId: 'team-1', syncMode: 'inbound', statusLabels: true },
          },
        },
      });
    });

    renderSettings();

    const repoSelect = await screen.findByLabelText('Repository name');
    await waitFor(() => {
      expect(repoSelect.tagName).toBe('SELECT');
    });

    const optionTexts = Array.from(repoSelect.querySelectorAll('option')).map(
      (opt) => opt.textContent
    );
    expect(optionTexts).toEqual([
      'acme-org/Alpha',
      'acme-org/beta (private)',
      'acme-org/zeta',
    ]);

    const mappedCells = screen
      .getAllByText(/^acme-org\/(A|m|z)-mapped$/)
      .map((el) => el.textContent);
    expect(mappedCells).toEqual([
      'acme-org/A-mapped',
      'acme-org/m-mapped',
      'acme-org/z-mapped',
    ]);
  });

  it('supports multiple installations: lists all, routes new repo PATCH to owning installation, and disconnects one', async () => {
    const secondInstallation = {
      id: 'inst-row-2',
      workspaceId: 'ws-1',
      installationId: '111222',
      accountLogin: 'second-org',
      defaultTeamId: 'team-2',
      settings: {
        publishPermission: 'admins',
        publishDefault: 'opt_in',
        deleteBehavior: 'unlink',
      },
      repoMappings: {
        'second-org/mobile': {
          teamId: 'team-2',
          syncMode: 'two_way',
          statusLabels: true,
        },
      },
    };

    api.get.mockImplementation((url) => {
      if (url.endsWith('/repos')) {
        return Promise.resolve({
          repos: [
            ...mockRepos.map((r) => ({
              ...r,
              installationId: '987654',
              accountLogin: 'acme-org',
            })),
            {
              fullName: 'second-org/mobile',
              name: 'mobile',
              private: true,
              defaultBranch: 'main',
              installationId: '111222',
              accountLogin: 'second-org',
            },
            {
              fullName: 'second-org/cli',
              name: 'cli',
              private: false,
              defaultBranch: 'main',
              installationId: '111222',
              accountLogin: 'second-org',
            },
          ],
        });
      }
      return Promise.resolve({
        integration: {
          ...mockInstallation,
          repoMappings: {
            ...mockInstallation.repoMappings,
            ...secondInstallation.repoMappings,
          },
        },
        integrations: [mockInstallation, secondInstallation],
      });
    });
    api.patch.mockResolvedValue({
      integration: {
        ...secondInstallation,
        repoMappings: {
          ...secondInstallation.repoMappings,
          'second-org/cli': {
            teamId: 'team-1',
            syncMode: 'two_way',
            statusLabels: true,
          },
        },
      },
    });
    api.delete.mockResolvedValue({});

    renderSettings();

    expect(await screen.findByText('@acme-org')).toBeInTheDocument();
    expect(screen.getByText('@second-org')).toBeInTheDocument();
    expect(screen.getByText('Connected (2)')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Connect another account/i })
    ).toBeInTheDocument();

    // Add repo belonging to second-org and verify PATCH uses atomic repoMappingPatch
    const repoSelect = await screen.findByLabelText('Repository name');
    await waitFor(() => {
      expect(repoSelect.querySelector('option[value="second-org/cli"]')).toBeTruthy();
    });
    fireEvent.change(repoSelect, { target: { value: 'second-org/cli' } });
    fireEvent.click(screen.getByRole('button', { name: /Add repo/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        {
          installationId: '111222',
          repoMappingPatch: {
            repoFullName: 'second-org/cli',
            mapping: {
              teamId: 'team-1',
              syncMode: 'two_way',
              statusLabels: true,
            },
          },
        }
      );
    });

    // Remove repo belonging to second-org via repoMappingPatch with mapping: null
    fireEvent.click(screen.getByRole('button', { name: 'Remove second-org/cli' }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github',
        {
          installationId: '111222',
          repoMappingPatch: {
            repoFullName: 'second-org/cli',
            mapping: null,
          },
        }
      );
    });

    // Disconnect only second-org
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect @second-org' }));
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github?installationId=111222'
      );
    });

    await waitFor(() => {
      expect(screen.queryByText('@second-org')).not.toBeInTheDocument();
    });
    expect(screen.getByText('@acme-org')).toBeInTheDocument();
  });

  it('shows partial repo-fetch warning when some installations fail to load repos', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/repos')) {
        return Promise.resolve({
          repos: mockRepos,
          errors: [
            { installationId: '555666', accountLogin: 'broken-org', message: 'Bad credentials' },
          ],
        });
      }
      return Promise.resolve({ integration: mockInstallation, integrations: [mockInstallation] });
    });

    renderSettings();

    expect(await screen.findByText('@broken-org')).toBeInTheDocument();
    expect(screen.getByText(/Could not load repositories for/i)).toBeInTheDocument();
  });

  it('submits manual connect form and displays the connected account without error', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/repos')) {
        return Promise.resolve({ repos: [] });
      }
      return Promise.resolve({ integration: null, integrations: [] });
    });
    api.post.mockResolvedValue({
      integration: {
        id: 'inst-manual-1',
        workspaceId: 'ws-1',
        installationId: '424242',
        accountLogin: 'manual-org',
        defaultTeamId: 'team-1',
        settings: {
          publishPermission: 'admins',
          publishDefault: 'opt_in',
          deleteBehavior: 'unlink',
        },
        repoMappings: {},
      },
    });

    renderSettings();

    fireEvent.click(await screen.findByRole('button', { name: /Manual connect/i }));
    fireEvent.change(screen.getByLabelText(/Installation ID/i), {
      target: { value: '424242' },
    });
    fireEvent.change(screen.getByLabelText(/GitHub org or user/i), {
      target: { value: 'manual-org' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save connection/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github/connect',
        expect.objectContaining({
          installationId: '424242',
          accountLogin: 'manual-org',
        })
      );
    });

    expect(await screen.findByText('@manual-org')).toBeInTheDocument();
    expect(screen.getByText('GitHub App connected.')).toBeInTheDocument();
    expect(screen.queryByText(/updates is not defined/i)).not.toBeInTheDocument();
  });

  it('shows verified OAuth account picker and connects a selected account', async () => {
    api.get.mockImplementation((url) => {
      if (url.includes('/available-installations?picker=')) {
        return Promise.resolve({
          installations: [
            { installationId: '157402508', accountLogin: 'shaswat8584', accountType: 'User' },
            { installationId: '998877', accountLogin: 'TeamEabsWork', accountType: 'Organization' },
          ],
        });
      }
      if (url.endsWith('/repos')) {
        return Promise.resolve({ repos: mockRepos });
      }
      return Promise.resolve({ integration: null, integrations: [] });
    });
    api.post.mockResolvedValue({
      integration: {
        id: 'inst-verified-1',
        workspaceId: 'ws-1',
        installationId: '157402508',
        accountLogin: 'shaswat8584',
        repoMappings: {},
        settings: mockInstallation.settings,
      },
    });

    renderSettings('/core-platform/settings/integrations?github=pick&picker=tok123');

    expect(await screen.findByText('Select a GitHub account to link')).toBeInTheDocument();
    expect(screen.getByText('@shaswat8584')).toBeInTheDocument();
    expect(screen.getByText('@TeamEabsWork')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('location-search')).toHaveTextContent('');
    });

    const connectButtons = screen.getAllByRole('button', { name: 'Connect' });
    fireEvent.click(connectButtons[0]);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/workspaces/ws-1/integrations/github/connect-verified',
        { picker: 'tok123', installationId: '157402508' }
      );
    });
    expect(await screen.findByText('Connected @shaswat8584')).toBeInTheDocument();
  });

  it('keeps connection controls hidden on load failure and allows retry', async () => {
    api.get.mockRejectedValueOnce(Object.assign(new Error('Workspace unavailable'), { status: 404 }));
    renderSettings();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load GitHub settings');
    expect(screen.queryByText('Not connected')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Connect GitHub' })).toBeNull();
    expect(api.get).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('acme-org/web')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not request /repos when workspace is disconnected', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/integrations/github')) {
        return Promise.resolve({ integration: null, integrations: [] });
      }
      if (url.endsWith('/repos')) {
        return Promise.reject(new Error('Should not be called'));
      }
      return Promise.resolve({});
    });

    renderSettings();

    expect(await screen.findByText('Not connected')).toBeInTheDocument();
    expect(
      api.get.mock.calls.some(([url]) => String(url).endsWith('/repos'))
    ).toBe(false);
  });
});
