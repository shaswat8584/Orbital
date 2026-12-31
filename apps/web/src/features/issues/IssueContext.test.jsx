import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, renderHook } from '@testing-library/react';
import { IssueProvider, useIssues } from './IssueContext.jsx';
import { api } from '../../lib/apiClient.js';

let mockWorkspaceId = 'ws-1';
let mockUser = { id: 'me' };

vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../workspace/WorkspaceContext.jsx', () => ({
  useWorkspace: () => ({ currentWorkspace: { id: mockWorkspaceId } }),
}));

vi.mock('../teams/TeamContext.jsx', () => ({
  useTeam: () => ({ currentTeam: { id: 'team-1' } }),
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({ user: mockUser }),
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
    mockWorkspaceId = 'ws-1';
    mockUser = { id: 'me' };
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('serializes saves per issue and continues after a rejection', async () => {
    api.get.mockResolvedValueOnce([]);
    let rejectFirst;
    api.patch.mockImplementationOnce(() => new Promise((_, reject) => { rejectFirst = reject; }))
      .mockResolvedValue({ id: 'a' });
    const { result } = renderHook(useIssues, { wrapper: IssueProvider });
    await act(async () => {
      const first = result.current.updateIssue('a', { title: 'First' });
      const second = result.current.updateIssue('a', { title: 'Second' });
      await result.current.updateIssue('b', { title: 'Independent' });
      expect(api.patch).toHaveBeenCalledTimes(2);
      rejectFirst(new Error('Offline'));
      await expect(first).rejects.toThrow('Offline');
      await second;
      expect(api.patch).toHaveBeenLastCalledWith('/issues/a', { title: 'Second' });
    });
  });

  it('reloads a filtered list after an edit, and only then', async () => {
    api.get.mockResolvedValue([{ id: 'a' }]);
    api.patch.mockResolvedValue({ id: 'a' });
    const { result } = renderHook(useIssues, { wrapper: IssueProvider });
    await act(async () => { await result.current.updateIssue('a', { priority: 'low' }); });
    expect(api.get).toHaveBeenCalledTimes(1);
    await act(async () => { result.current.setPriorityFilter('low'); });
    api.get.mockResolvedValue([]);
    await act(async () => { await result.current.updateIssue('a', { priority: 'high' }); });
    expect(api.get).toHaveBeenCalledTimes(3);
    expect(result.current.issues).toEqual([]);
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

  it('clears stale rows immediately when switching from all to my-issues while loading', async () => {
    let resolveMyIssues;
    let setScope;
    function Harness() {
      const [scope, _setScope] = React.useState('all');
      setScope = _setScope;
      return (
        <IssueProvider routeScope={scope}>
          <ProbeState />
        </IssueProvider>
      );
    }
    function ProbeState() {
      const ctx = useIssues();
      return <span data-testid="probe-count">{ctx.issues.length}</span>;
    }

    api.get.mockImplementation((url) => {
      if (url.includes('assigneeId=me')) {
        return new Promise((resolve) => { resolveMyIssues = resolve; });
      }
      return Promise.resolve([{ id: 'all-1' }, { id: 'all-2' }]);
    });

    render(<Harness />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('probe-count').textContent).toBe('2');

    // Switch to my-issues: must immediately show 0 stale rows while loading
    await act(async () => {
      setScope('my-issues');
    });
    expect(screen.getByTestId('probe-count').textContent).toBe('0');
    expect(api.get).toHaveBeenLastCalledWith('/workspaces/ws-1/issues?assigneeId=me&page=1&limit=50');

    await act(async () => {
      resolveMyIssues([{ id: 'mine-1' }]);
      await Promise.resolve();
    });
    expect(screen.getByTestId('probe-count').textContent).toBe('1');
  });

  it('serves cached rows within 30s without refetching', async () => {
    vi.useFakeTimers();
    api.get.mockImplementation((url) => {
      if (url.includes('assigneeId=me')) {
        return Promise.resolve([{ id: 'mine-1' }]);
      }
      return Promise.resolve([{ id: 'all-1' }, { id: 'all-2' }]);
    });

    let setScope;
    function Harness() {
      const [scope, _setScope] = React.useState('all');
      setScope = _setScope;
      return (
        <IssueProvider routeScope={scope}>
          <ProbeState />
        </IssueProvider>
      );
    }
    function ProbeState() {
      const { issues } = useIssues();
      return <span data-testid="cache-count">{issues.length}</span>;
    }

    render(<Harness />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('cache-count').textContent).toBe('2');

    await act(async () => {
      setScope('my-issues');
      await Promise.resolve();
    });
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('cache-count').textContent).toBe('1');

    // Revisit 'all' after 15s -> cache hit, no refetch
    vi.advanceTimersByTime(15_000);
    await act(async () => {
      setScope('all');
      await Promise.resolve();
    });
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('cache-count').textContent).toBe('2');
  });

  it('serves stale cached rows immediately after 30s and revalidates in background', async () => {
    vi.useFakeTimers();
    let resolveRevalidate;
    api.get
      .mockResolvedValueOnce([{ id: 'all-1' }, { id: 'all-2' }])
      .mockResolvedValueOnce([{ id: 'mine-1' }])
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRevalidate = resolve; }));

    let setScope;
    function Harness() {
      const [scope, _setScope] = React.useState('all');
      setScope = _setScope;
      return (
        <IssueProvider routeScope={scope}>
          <ProbeState />
        </IssueProvider>
      );
    }
    function ProbeState() {
      const { issues, isRefreshing } = useIssues();
      return (
        <div>
          <span data-testid="swr-count">{issues.length}</span>
          <span data-testid="swr-refreshing">{String(isRefreshing)}</span>
        </div>
      );
    }

    render(<Harness />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('swr-count').textContent).toBe('2');

    await act(async () => {
      setScope('my-issues');
      await Promise.resolve();
    });
    expect(screen.getByTestId('swr-count').textContent).toBe('1');

    // Advance past 30s TTL and revisit 'all'
    vi.advanceTimersByTime(31_000);
    await act(async () => {
      setScope('all');
    });
    // Cached rows show immediately while revalidating
    expect(screen.getByTestId('swr-count').textContent).toBe('2');
    expect(screen.getByTestId('swr-refreshing').textContent).toBe('true');
    expect(api.get).toHaveBeenCalledTimes(3);

    await act(async () => {
      resolveRevalidate([{ id: 'all-1' }, { id: 'all-2' }, { id: 'all-3' }]);
      await Promise.resolve();
    });
    expect(screen.getByTestId('swr-count').textContent).toBe('3');
    expect(screen.getByTestId('swr-refreshing').textContent).toBe('false');
  });

  it('invalidates the cache on createIssue, updateIssue, and deleteIssue', async () => {
    api.get.mockResolvedValue([{ id: 'a' }]);
    api.post.mockResolvedValue({ id: 'b' });
    api.patch.mockResolvedValue({ id: 'a', title: 'Updated' });
    api.delete.mockResolvedValue({});

    let ctx;
    let setScope;
    function Harness() {
      const [scope, _setScope] = React.useState('all');
      setScope = _setScope;
      return (
        <IssueProvider routeScope={scope}>
          <Capture />
        </IssueProvider>
      );
    }
    function Capture() {
      ctx = useIssues();
      return null;
    }

    render(<Harness />);
    await act(async () => { await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(1);

    // Create invalidates cache
    await act(async () => { await ctx.createIssue({ title: 'New' }); });
    await act(async () => { setScope('my-issues'); await Promise.resolve(); });
    await act(async () => { setScope('all'); await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(3);

    // Update invalidates cache
    await act(async () => { await ctx.updateIssue('a', { title: 'Updated' }); });
    await act(async () => { setScope('my-issues'); await Promise.resolve(); });
    await act(async () => { setScope('all'); await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(5);

    // Delete invalidates cache
    await act(async () => { await ctx.deleteIssue('a'); });
    await act(async () => { setScope('my-issues'); await Promise.resolve(); });
    await act(async () => { setScope('all'); await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(7);
  });

  it('clears the cache when switching workspaces', async () => {
    api.get.mockResolvedValue([{ id: 'ws1-issue' }]);

    function ProbeWs() {
      const { issues } = useIssues();
      return <span data-testid="ws-count">{issues.length}</span>;
    }

    const { rerender } = render(
      <IssueProvider>
        <ProbeWs />
      </IssueProvider>
    );
    await act(async () => { await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(1);

    mockWorkspaceId = 'ws-2';
    api.get.mockResolvedValue([{ id: 'ws2-issue' }]);
    rerender(
      <IssueProvider>
        <ProbeWs />
      </IssueProvider>
    );
    await act(async () => { await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(2);

    // Returning to ws-1 must refetch because cache was cleared
    mockWorkspaceId = 'ws-1';
    api.get.mockResolvedValue([{ id: 'ws1-fresh' }]);
    rerender(
      <IssueProvider>
        <ProbeWs />
      </IssueProvider>
    );
    await act(async () => { await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(3);
  });
});
