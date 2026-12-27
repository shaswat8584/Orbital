import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useTeam } from './TeamContext.jsx';
import { api } from '../../lib/apiClient.js';
import { TeamDetailView } from './TeamDetailView.jsx';

vi.mock('./TeamContext.jsx', () => ({ useTeam: vi.fn() }));
let role = 'admin';
vi.mock('../workspace/WorkspaceContext.jsx', () => ({ useWorkspace: () => ({ currentWorkspace: { id: 'w', slug: 'alpha', role } }) }));
vi.mock('../issues/IssuesMainView.jsx', () => ({ IssuesMainView: () => <div>Issues</div> }));
vi.mock('../../lib/apiClient.js', () => ({ api: { patch: vi.fn() } }));

const team = {
  id: 'one', key: 'ONE', name: 'First team',
  statuses: [{ id: 's-1', name: 'Todo', category: 'unstarted' }],
};
const context = { teams: [team], currentTeam: team, selectTeam: vi.fn(), refreshCurrentTeam: vi.fn(), fetchTeams: vi.fn() };

function open(path) {
  render(
    <MemoryRouter initialEntries={['/alpha/team/' + path]}>
      <Routes>
        <Route path="/:workspaceSlug/team/:teamKey/:tab" element={<TeamDetailView />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('team settings route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    role = 'admin';
    useTeam.mockReturnValue(context);
  });

  it('never offers actions on the selected team for an unknown key', () => {
    open('MISSING/settings');
    expect(screen.getByRole('alert')).toHaveTextContent('Team not found');
    expect(screen.queryByText(team.name)).toBeNull();
    expect(screen.queryByRole('button', { name: /Delete team/i })).toBeNull();
  });

  it('shows an empty result after the team list has loaded', () => {
    useTeam.mockReturnValue({ ...context, teams: [], currentTeam: null, loading: false });
    open('ONE/settings');
    expect(screen.getByRole('alert')).toHaveTextContent('Team not found');
  });

  it('offers a retry after a failed request', () => {
    useTeam.mockReturnValue({ ...context, error: 'offline' });
    open('ONE/settings');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(context.fetchTeams).toHaveBeenCalledWith({ forceRefresh: true });
  });

  it('selects the requested team before rendering settings', () => {
    const second = { id: 'two', key: 'TWO', name: 'Second team' };
    useTeam.mockReturnValue({ ...context, teams: [team, second] });
    open('two/settings');
    expect(context.selectTeam).toHaveBeenCalledWith(second);
    expect(screen.queryByText(team.name)).toBeNull();
  });

  it.each([
    ['member', 'member', false],
    ['member', 'lead', true],
    ['admin', null, true],
  ])('workspace %s with team role %s can manage: %s', (workspaceRole, userRole, allowed) => {
    role = workspaceRole;
    const viewed = { ...team, userRole };
    useTeam.mockReturnValue({ ...context, teams: [viewed], currentTeam: viewed });
    open('ONE/settings');
    expect(screen.queryAllByRole('button', { name: 'Delete team' })).toHaveLength(allowed ? 1 : 0);
    expect(screen.queryAllByRole('button', { name: 'Save changes' })).toHaveLength(allowed ? 1 : 0);
  });

  it('opens the overview and includes stable IDs when saving workflow edits', async () => {
    open('ONE/overview');
    expect(screen.getByRole('heading', { name: 'Team overview' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Workflow statuses' }));
    fireEvent.change(screen.getByDisplayValue('Todo'), { target: { value: 'Ready' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save workflow statuses' }));
    expect(api.patch).toHaveBeenCalledWith('/teams/one/statuses', {
      statuses: [{ id: 's-1', name: 'Ready', category: 'unstarted', position: 0 }],
    });
    expect(await screen.findByText(/Workflow statuses updated/)).toBeInTheDocument();
  });
});
