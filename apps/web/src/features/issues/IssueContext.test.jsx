import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { IssueProvider, useIssues } from './IssueContext.jsx';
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
  useWorkspace: () => ({ currentWorkspace: { id: 'ws-1' } }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({ currentTeam: { id: 'team-1' } }),
}));

function Probe() {
  const { issues, setAssigneeFilter, page, limit, setPage, setLimit } = useIssues();
  return (
    <div>
      <span data-testid="count">{issues.length}</span>
      <span data-testid="page">{page}</span>
      <span data-testid="limit">{limit}</span>
      <button type="button" onClick={() => setAssigneeFilter('me')}>
        my
      </button>
      <button type="button" onClick={() => setAssigneeFilter('')}>
        all
      </button>
      <button type="button" onClick={() => setPage(2)}>
        page2
      </button>
      <button type="button" onClick={() => setLimit(25)}>
        limit25
      </button>
    </div>
  );
}

describe('IssueContext stale request guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('ignores an older slower response that resolves after a newer request', async () => {
    let resolveInitial;
    let resolveAll;
    api.get
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveInitial = resolve; })
      )
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveAll = resolve; })
      );

    render(
      <IssueProvider>
        <Probe />
      </IssueProvider>
    );

    // Trigger newer request before initial slow request finishes
    await act(async () => {
      screen.getByText('my').click();
    });

    // Newer request finishes first with 4 issues
    await act(async () => {
      resolveAll([{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }]);
    });
    expect(screen.getByTestId('count').textContent).toBe('4');

    // Older slow request finishes afterwards with 0 issues — must be ignored
    await act(async () => {
      resolveInitial([]);
    });
    expect(screen.getByTestId('count').textContent).toBe('4');
  });

  it('persists custom page size and resets page to 1 when limit changes', async () => {
    api.get.mockResolvedValue([]);

    render(
      <IssueProvider>
        <Probe />
      </IssueProvider>
    );

    await act(async () => {
      screen.getByText('page2').click();
    });
    expect(screen.getByTestId('page').textContent).toBe('2');

    await act(async () => {
      screen.getByText('limit25').click();
    });
    expect(screen.getByTestId('limit').textContent).toBe('25');
    expect(screen.getByTestId('page').textContent).toBe('1');
    expect(window.localStorage.getItem('orbital-issues-page-size')).toBe('25');
    expect(api.get).toHaveBeenLastCalledWith(
      '/workspaces/ws-1/issues?page=1&limit=25'
    );
  });
});
