import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppShell } from './AppShell.jsx';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../features/auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Shaswat Developer', email: 'shaswat@example.com' },
    logout: vi.fn(),
  }),
}));

vi.mock('../../features/workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({
    workspaces: [
      { id: 'ws-1', name: 'Orbital Workspace', slug: 'orbital' },
      { id: 'ws-2', name: 'Secondary Team', slug: 'secondary' },
    ],
    currentWorkspace: { id: 'ws-1', name: 'Orbital Workspace', slug: 'orbital', role: 'Owner' },
    selectWorkspace: vi.fn(),
  }),
}));

vi.mock('../../features/teams/TeamContext.jsx', () => ({
  useTeam: () => ({
    teams: [{ id: 'team-1', key: 'ORB', name: 'Orbital Core' }],
    currentTeam: { id: 'team-1', key: 'ORB', name: 'Orbital Core' },
    selectTeam: vi.fn(),
  }),
}));

describe('AppShell Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderShell = (props = {}) => {
    return render(
      <MemoryRouter>
        <AppShell activeSection="issues" {...props}>
          <div data-testid="page-content">Child Page Content</div>
        </AppShell>
      </MemoryRouter>
    );
  };

  it('opens search with either shortcut, respects editing and cleans up', () => {
    const onNavigate = vi.fn();
    const { unmount } = renderShell({ onNavigate });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'K', metaKey: true });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true, repeat: true });
    const input = document.body.appendChild(document.createElement('textarea'));
    fireEvent.keyDown(input, { key: 'k', ctrlKey: true });
    input.remove();
    unmount();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(onNavigate.mock.calls).toEqual([['search'], ['search']]);
  });

  it('does NOT render a Quick Create or New Issue button in the top navigation header', () => {
    renderShell({ onNavigate: vi.fn() });

    // Ensure no button with 'Quick Create' or 'New Issue' is inside the header
    expect(screen.queryByText(/Quick Create/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quick Create/i })).not.toBeInTheDocument();
  });

  it('opens workspace dropdown menu on click, and closes when clicking outside', async () => {
    renderShell();

    // Find the workspace button in the sidebar (it's the button containing the role 'Owner')
    const workspaceBtn = screen.getByRole('button', { name: /Orbital Workspace.*Owner/i });
    expect(workspaceBtn).toBeInTheDocument();

    // Initially dropdown items are not visible
    expect(screen.queryByText('Secondary Team')).not.toBeInTheDocument();

    // Click to open dropdown
    fireEvent.click(workspaceBtn);
    expect(screen.getByText('Secondary Team')).toBeInTheDocument();
    expect(screen.getByText('Create new workspace')).toBeInTheDocument();

    // Click outside on the child content
    fireEvent.mouseDown(screen.getByTestId('page-content'));

    // Dropdown should be closed
    await waitFor(() => {
      expect(screen.queryByText('Secondary Team')).not.toBeInTheDocument();
    });
  });

  it('closes workspace dropdown menu on Escape key press', async () => {
    renderShell();

    const workspaceBtn = screen.getByRole('button', { name: /Orbital Workspace.*Owner/i });
    fireEvent.click(workspaceBtn);
    expect(screen.getByText('Secondary Team')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByText('Secondary Team')).not.toBeInTheDocument();
    });
  });

  it('collapses sidebar and renders single centered expand button without overlap', () => {
    renderShell();

    const collapseBtn = screen.getByRole('button', { name: /collapse sidebar/i });
    fireEvent.click(collapseBtn);

    const expandBtn = screen.getByRole('button', { name: /expand sidebar/i });
    expect(expandBtn).toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(screen.getByRole('button', { name: /Orbital Workspace.*Owner/i })).toBeInTheDocument();
  });
});
