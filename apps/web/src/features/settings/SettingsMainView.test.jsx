import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsMainView } from './SettingsMainView.jsx';

function renderWithRouter(ui) {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      {ui}
    </MemoryRouter>
  );
}

// Mock AuthContext
const mockUpdateProfile = vi.fn().mockResolvedValue({
  id: 'u1',
  name: 'Ada Lovelace',
  email: 'ada@orbital.local',
  preferences: { theme: 'dark' },
});

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      name: 'Ada Lovelace',
      email: 'ada@orbital.local',
      preferences: { theme: 'dark' },
    },
    updateProfile: mockUpdateProfile,
  }),
}));

// Mock WorkspaceContext
vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    currentWorkspace: {
      id: 'ws-1',
      name: 'Core Platform',
      slug: 'core-platform',
      role: 'owner',
    },
    fetchWorkspaces: vi.fn(),
  }),
}));

describe('SettingsMainView & Experience Settings', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url.includes('/members')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'm-1',
                    role: 'owner',
                    status: 'active',
                    user: { name: 'Ada Lovelace', email: 'ada@orbital.local' },
                    createdAt: new Date().toISOString(),
                  },
                ],
              }),
          });
        }
        if (url.includes('/api-keys')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                data: [],
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      })
    );
  });

  it('renders settings navigation tabs and defaults to profile', () => {
    renderWithRouter(<SettingsMainView initialTab="profile" />);

    expect(screen.getByText('My Profile')).toBeInTheDocument();
    expect(screen.getByText('Workspace Details')).toBeInTheDocument();
    expect(screen.getByText('Members & Access')).toBeInTheDocument();
    expect(screen.getByText('API Keys & MCP')).toBeInTheDocument();

    expect(screen.getByText('Profile Settings')).toBeInTheDocument();
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('Ada Lovelace');
    expect(screen.getByText('Dark')).toBeInTheDocument();
    expect(screen.getByText('Light')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
  });

  it('switches between tabs when navigation buttons are clicked', async () => {
    renderWithRouter(<SettingsMainView initialTab="profile" />);

    // Click Workspace Details tab
    fireEvent.click(screen.getByText('Workspace Details'));
    expect(screen.getByText('Workspace settings')).toBeInTheDocument();
    expect(screen.getByLabelText(/Workspace Name/i)).toHaveValue('Core Platform');
    expect(screen.getByText('Danger zone')).toBeInTheDocument();

    // Click Members & Access tab
    fireEvent.click(screen.getByText('Members & Access'));
    await waitFor(() => {
      expect(screen.getByText('Workspace members')).toBeInTheDocument();
      expect(screen.getByText('Invite member')).toBeInTheDocument();
    });

    // Click API Keys & MCP tab
    fireEvent.click(screen.getByText('API Keys & MCP'));
    await waitFor(() => {
      expect(screen.getByText('Personal API Keys & MCP Integration')).toBeInTheDocument();
      expect(screen.getByText('Create new key')).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('d:/Orbital');
    });
  });

  it('allows switching theme to light', async () => {
    renderWithRouter(<SettingsMainView initialTab="profile" />);

    const lightButton = screen.getByText('Light');
    fireEvent.click(lightButton);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('submits profile update successfully', async () => {
    renderWithRouter(<SettingsMainView initialTab="profile" />);

    const nameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: 'Ada King' } });

    const saveButton = screen.getByText('Save profile');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Ada King',
        })
      );
    });
  });

  it('renders members view when loaded at scoped settings/members route', async () => {
    render(
      <MemoryRouter initialEntries={['/core-platform/settings/members']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsMainView />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Workspace members')).toBeInTheDocument();
      expect(screen.getByText('Invite member')).toBeInTheDocument();
    });
  });

  it('renders members view when loaded at scoped /members route', async () => {
    render(
      <MemoryRouter initialEntries={['/core-platform/members']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsMainView />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Workspace members')).toBeInTheDocument();
    });
  });

  it('renders workspace settings view when loaded at scoped /settings route', () => {
    render(
      <MemoryRouter initialEntries={['/core-platform/settings']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsMainView />
      </MemoryRouter>
    );

    expect(screen.getByText('Workspace settings')).toBeInTheDocument();
    expect(screen.getByLabelText(/Workspace Name/i)).toHaveValue('Core Platform');
    expect(screen.getByLabelText(/Workspace Slug/i)).toHaveValue('core-platform');
  });
});
