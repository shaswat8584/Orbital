import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TeamsListView } from './TeamsListView.jsx';
import { TeamProvider } from './TeamContext.jsx';

const mockFetchWorkspaceTeams = vi.fn();
const mockInvalidateWorkspaceTeams = vi.fn();
const mockWorkspace = { id: 'ws-1', name: 'Core', slug: 'core' };
const mockWorkspaceContext = {
  currentWorkspace: mockWorkspace,
  fetchWorkspaceTeams: mockFetchWorkspaceTeams,
  invalidateWorkspaceTeams: mockInvalidateWorkspaceTeams,
};

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => mockWorkspaceContext,
}));

vi.mock('./TeamCreateModal.jsx', () => ({
  TeamCreateModal: () => null,
}));

function renderTeams() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <TeamProvider>
        <TeamsListView />
      </TeamProvider>
    </MemoryRouter>
  );
}

describe('TeamsListView readiness states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state while delayed fetch resolves and never flashes empty state', async () => {
    let resolveTeams;
    mockFetchWorkspaceTeams.mockReturnValue(
      new Promise((resolve) => {
        resolveTeams = resolve;
      })
    );

    renderTeams();

    expect(screen.getByText('Loading teams')).toBeInTheDocument();
    expect(screen.queryByText('No teams in this workspace')).not.toBeInTheDocument();

    resolveTeams([{ id: 't-1', key: 'ENG', name: 'Engineering', memberCount: 3 }]);

    expect(await screen.findByText('Engineering')).toBeInTheDocument();
    expect(screen.queryByText('Loading teams')).not.toBeInTheDocument();
    expect(screen.queryByText('No teams in this workspace')).not.toBeInTheDocument();
  });

  it('shows empty state only after a successful fetch returns 0 teams', async () => {
    mockFetchWorkspaceTeams.mockResolvedValue([]);

    renderTeams();

    expect(await screen.findByText('No teams in this workspace')).toBeInTheDocument();
  });

  it('shows error state and retries when fetch fails', async () => {
    mockFetchWorkspaceTeams
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce([{ id: 't-1', key: 'OPS', name: 'Operations', memberCount: 2 }]);

    renderTeams();

    expect(await screen.findByText('Unable to load teams')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
    expect(screen.queryByText('No teams in this workspace')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(mockFetchWorkspaceTeams).toHaveBeenCalledWith({ forceRefresh: true, throwOnError: true });
    });
    expect(await screen.findByText('Operations')).toBeInTheDocument();
  });
});
