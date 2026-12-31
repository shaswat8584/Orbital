import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { IssueProvider } from './IssueContext.jsx';
import { IssuesMainView } from './IssuesMainView.jsx';
import { api } from '../../lib/apiClient.js';

const teams = [{ id: 't1', key: 'ENG', name: 'Engineering' }, { id: 't2', key: 'DES', name: 'Design', statuses: [
  { name: 'Triage', category: 'unstarted' },
  { name: 'Designing', category: 'started' },
  { name: 'Review', category: 'started' },
] }];
vi.mock('../teams/TeamContext.jsx', () => ({ useTeam: () => ({ teams, currentTeam: teams[0] }) }));
vi.mock('../auth/AuthContext.jsx', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({ currentWorkspace: { id: 'w', slug: 'alpha' } }),
}));
vi.mock('../../lib/apiClient.js', () => ({ api: { get: vi.fn(), patch: vi.fn() } }));

function openTeam(key) {
  render(
    <MemoryRouter initialEntries={[`/alpha/team/${key}/all`]}>
      <IssueProvider routeTeamKey={key}>
        <Routes>
          <Route path="/:workspaceSlug/team/:teamKey/all" element={<IssuesMainView scope="team" />} />
        </Routes>
      </IssueProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  api.get.mockReset().mockResolvedValue([]);
  localStorage.clear();
});

it('never fetches or offers to create workspace issues on a missing team route', () => {
  openTeam('GONE');
  expect(screen.getByRole('alert')).toHaveTextContent('Team not found');
  expect(screen.queryByText('New issue')).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/issues?'));
});

it('does not render unrelated rows from an inconsistent team response', async () => {
  api.get.mockImplementation(async (url) => url.includes('/teams/t1/issues')
    ? [{ id: 'i', title: 'Other team issue', teamId: 't2' }] : []);
  openTeam('ENG');
  await screen.findByRole('alert');
  expect(screen.queryByText('Other team issue')).toBeNull();
});

it('retries failed issue requests without showing a false empty list', async () => {
  let failed = false;
  api.get.mockImplementation(async (url) => {
    if (url.includes('/teams/t1/issues') && !failed) {
      failed = true;
      throw new Error('Offline');
    }
    return [];
  });
  openTeam('ENG');
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load issues');
  expect(screen.queryByText('No issues found')).toBeNull();
  fireEvent.click(screen.getByText('Retry'));
  await screen.findByText('No issues found');
});

it('replaces stale filters and keeps the route team when applying a saved view', async () => {
  api.get.mockImplementation(async (url) => url.includes('/saved-views')
    ? [{ id: 'v', name: 'Urgent only', filters: { priority: 'urgent', teamId: 't2' } }] : []);
  openTeam('ENG');
  const search = screen.getByPlaceholderText('Filter by title or ID...');
  fireEvent.change(search, { target: { value: 'old' } });
  fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'Todo' } });
  fireEvent.click(screen.getByText('Views'));
  fireEvent.click(await screen.findByText('Urgent only'));
  expect(search).toHaveValue('');
  expect(screen.getByLabelText('Filter by status')).toHaveValue('');
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/teams/t1/issues?priority=urgent&page=1&limit=50'));
});

it('uses the route workflow, shows each card once and reports a rejected status change', async () => {
  api.get.mockImplementation(async (url) => url.includes('/teams/t2/issues')
    ? [{ id: 'i', identifier: 'DES-1', title: 'Check layout', teamId: 't2', status: 'Review', statusCategory: 'started' }] : []);
  api.patch.mockRejectedValueOnce(new Error('Offline'));
  openTeam('DES');
  await screen.findByText('Check layout');
  expect(screen.getByLabelText('Filter by status')).toHaveTextContent('Review');
  expect(screen.getByLabelText('Filter by status')).not.toHaveTextContent('Todo');
  fireEvent.click(screen.getByText('Board'));
  const select = screen.getByLabelText('Change status for DES-1');
  expect(select).toHaveValue('Review');
  fireEvent.change(select, { target: { value: 'Designing' } });
  expect(api.patch).toHaveBeenCalledWith('/issues/i', { status: 'Designing' });
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not update');
  expect(select).toHaveValue('Review');
});

it.each(['List', 'Board'])('prefills the clicked %s group only for that creation', async (view) => {
  api.get.mockImplementation(async (url) => url.includes('/teams/t2/issues')
    ? [{ id: 'i', title: 'Check layout', teamId: 't2', status: 'Review', statusCategory: 'started' }] : []);
  openTeam('DES');
  await screen.findByText('Check layout');
  fireEvent.click(screen.getByText(view));
  fireEvent.click(screen.getByLabelText('Add issue to Review'));
  expect(screen.getByLabelText('Status')).toHaveValue('Review');
  fireEvent.click(screen.getByText('Cancel'));
  fireEvent.click(screen.getByText('New issue'));
  expect(screen.getByLabelText('Status')).toHaveValue('Triage');
});

it('does not show stale All issues while My issues is loading', async () => {
  let resolveMyIssues;
  api.get.mockImplementation((url) => {
    if (url.includes('assigneeId=me')) {
      return new Promise((resolve) => { resolveMyIssues = resolve; });
    }
    if (url.includes('/workspaces/w/issues')) {
      return Promise.resolve([{ id: 'a1', title: 'All scope item', teamId: 't1', status: 'Todo', statusCategory: 'unstarted' }]);
    }
    return Promise.resolve([]);
  });

  function Wrapper({ scope }) {
    return (
      <MemoryRouter initialEntries={[scope === 'my-issues' ? '/alpha/my-issues' : '/alpha/issues']}>
        <IssueProvider routeScope={scope}>
          <Routes>
            <Route path="/:workspaceSlug/issues" element={<IssuesMainView scope="all" />} />
            <Route path="/:workspaceSlug/my-issues" element={<IssuesMainView scope="my-issues" />} />
          </Routes>
        </IssueProvider>
      </MemoryRouter>
    );
  }

  const { rerender } = render(<Wrapper scope="all" />);
  await screen.findByText('All scope item');

  rerender(<Wrapper scope="my-issues" />);
  expect(screen.queryByText('All scope item')).toBeNull();
  expect(screen.getByText('Loading issues')).toBeInTheDocument();

  resolveMyIssues([{ id: 'm1', title: 'My scope item', teamId: 't1', status: 'Todo', statusCategory: 'unstarted' }]);
  await screen.findByText('My scope item');
});
