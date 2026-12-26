/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext.jsx';
import { api } from '../../lib/apiClient.js';

// Mock api client
vi.mock('../../lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock AuthContext
let mockUser = { id: 'user-1', name: 'Alice' };
vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: mockUser,
  }),
}));

function ConsumerComponent({ onContextReady }) {
  const context = useWorkspace();
  React.useEffect(() => {
    if (onContextReady) {
      onContextReady(context);
    }
  }, [context, onContextReady]);

  return (
    <div>
      <span data-testid="ws-name">{context.currentWorkspace?.name || 'No Workspace'}</span>
      <span data-testid="members-count">{context.workspaceMembers.length}</span>
      <span data-testid="labels-count">{context.workspaceLabels.length}</span>
      <span data-testid="projects-count">{context.workspaceProjects.length}</span>
      <span data-testid="teams-count">{context.workspaceTeams?.length ?? 0}</span>
    </div>
  );
}

describe('WorkspaceContext Static Data Caching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: 'user-1', name: 'Alice' };
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  const mockWorkspaces = [
    { id: 'ws-1', name: 'Acme Corp', slug: 'acme' },
    { id: 'ws-2', name: 'Beta Inc', slug: 'beta' },
  ];

  const mockMembersWs1 = [
    { id: 'm-1', user: { id: 'u-1', name: 'Alice' }, role: 'owner' },
    { id: 'm-2', user: { id: 'u-2', name: 'Bob' }, role: 'member' },
  ];

  const mockLabelsWs1 = [
    { id: 'lbl-1', name: 'Bug', color: '#ff0000', teamId: null },
    { id: 'lbl-2', name: 'Feature', color: '#00ff00', teamId: 'team-1' },
    { id: 'lbl-3', name: 'Design', color: '#0000ff', teamId: 'team-2' },
  ];

  const mockProjectsWs1 = [
    { id: 'proj-1', name: 'Platform 2.0', teamId: 'team-1' },
    { id: 'proj-2', name: 'Marketing Campaign', teamId: 'team-2' },
  ];

  const mockTeamsWs1 = [
    { id: 'team-1', name: 'Engineering', key: 'ENG' },
    { id: 'team-2', name: 'Design Team', key: 'DES' },
  ];

  it('includes later project pages in team filters and the shared cache', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/workspaces') return mockWorkspaces;
      if (url === '/workspaces/ws-1/projects') {
        return Object.assign([mockProjectsWs1[0]], { pagination: { totalPages: 2 } });
      }
      if (url === '/workspaces/ws-1/projects?page=2') return [mockProjectsWs1[1]];
      return [];
    });
    let ctx;
    render(<WorkspaceProvider><ConsumerComponent onContextReady={(value) => { ctx = value; }} /></WorkspaceProvider>);
    await waitFor(() => expect(ctx.workspaceProjects).toEqual(mockProjectsWs1));
    expect(await ctx.fetchWorkspaceProjects({ teamId: 'team-2' })).toEqual([mockProjectsWs1[1]]);
  });

  it('recovers from a workspace failure and selects the full joined membership', async () => {
    const joined = { ...mockWorkspaces[1], role: 'admin', membershipId: 'membership-2' };
    api.get.mockRejectedValueOnce(new Error('Offline')).mockImplementation(async (url) =>
      url === '/workspaces' ? [mockWorkspaces[0], joined] : []
    );
    let ctx;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(value) => { ctx = value; }} />
      </WorkspaceProvider>
    );
    await waitFor(() => expect(ctx.workspaceError).toBe('Offline'));
    await act(async () => { await ctx.fetchWorkspaces(); });
    expect(ctx.workspaceError).toBeNull();
    expect(ctx.currentWorkspace.id).toBe('ws-1');
    await act(async () => { await ctx.fetchWorkspaces({ selectWorkspaceId: joined.id }); });
    expect(ctx.currentWorkspace).toEqual(joined);
    expect(localStorage.getItem('orbital_last_workspace_id')).toBe(joined.id);
  });

  it.each([
    ['members', 'fetchWorkspaceMembers'],
    ['projects', 'fetchWorkspaceProjects'],
    ['teams', 'fetchWorkspaceTeams'],
  ])('reports %s failures to the view even when sharing a prefetch', async (resource, method) => {
    let rejectRequest;
    api.get.mockImplementation(async (url) => {
      if (url === '/workspaces') return mockWorkspaces;
      if (url.endsWith('/' + resource)) {
        return new Promise((resolve, reject) => { rejectRequest = reject; });
      }
      return [];
    });
    let ctx;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(value) => { ctx = value; }} />
      </WorkspaceProvider>
    );
    await waitFor(() => expect(rejectRequest).toBeDefined());
    const interactive = ctx[method]({ throwOnError: true });
    const background = ctx[method]();
    rejectRequest(new Error('Offline'));
    await expect(interactive).rejects.toThrow('Offline');
    await expect(background).resolves.toEqual([]);
  });

  it('eagerly loads and caches workspace members, labels, projects, and teams on workspace load', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') return Promise.resolve(mockMembersWs1);
      if (url === '/workspaces/ws-1/labels') return Promise.resolve(mockLabelsWs1);
      if (url === '/workspaces/ws-1/projects') return Promise.resolve(mockProjectsWs1);
      if (url === '/workspaces/ws-1/teams') return Promise.resolve(mockTeamsWs1);
      return Promise.resolve([]);
    });

    render(
      <WorkspaceProvider>
        <ConsumerComponent />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('ws-name').textContent).toBe('Acme Corp');
      expect(screen.getByTestId('members-count').textContent).toBe('2');
      expect(screen.getByTestId('labels-count').textContent).toBe('3');
      expect(screen.getByTestId('projects-count').textContent).toBe('2');
      expect(screen.getByTestId('teams-count').textContent).toBe('2');
    });

    expect(api.get).toHaveBeenCalledWith('/workspaces');
    expect(api.get).toHaveBeenCalledWith('/workspaces/ws-1/members');
    expect(api.get).toHaveBeenCalledWith('/workspaces/ws-1/labels');
    expect(api.get).toHaveBeenCalledWith('/workspaces/ws-1/projects');
    expect(api.get).toHaveBeenCalledWith('/workspaces/ws-1/teams');
  });

  it('eliminates redundant HTTP roundtrips when fetching already cached data', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') return Promise.resolve(mockMembersWs1);
      if (url === '/workspaces/ws-1/labels') return Promise.resolve(mockLabelsWs1);
      if (url === '/workspaces/ws-1/projects') return Promise.resolve(mockProjectsWs1);
      if (url === '/workspaces/ws-1/teams') return Promise.resolve(mockTeamsWs1);
      return Promise.resolve([]);
    });

    let ctx = null;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(c) => { ctx = c; }} />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(ctx?.workspaceMembers?.length).toBe(2);
      expect(ctx?.workspaceTeams?.length).toBe(2);
    });

    const callsCountBefore = api.get.mock.calls.length;

    // Call cached fetchers again
    let members, labels, projects, teams;
    await act(async () => {
      members = await ctx.fetchWorkspaceMembers();
      labels = await ctx.fetchWorkspaceLabels();
      projects = await ctx.fetchWorkspaceProjects();
      teams = await ctx.fetchWorkspaceTeams();
    });

    // Returned cached data immediately without any new HTTP requests
    expect(members).toEqual(mockMembersWs1);
    expect(labels).toEqual(mockLabelsWs1);
    expect(projects).toEqual(mockProjectsWs1);
    expect(teams).toEqual(mockTeamsWs1);
    expect(api.get.mock.calls.length).toBe(callsCountBefore);
  });

  it('bypasses cache and refetches data when forceRefresh is true or invalidation is called', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') return Promise.resolve(mockMembersWs1);
      if (url === '/workspaces/ws-1/labels') return Promise.resolve(mockLabelsWs1);
      if (url === '/workspaces/ws-1/projects') return Promise.resolve(mockProjectsWs1);
      if (url === '/workspaces/ws-1/teams') return Promise.resolve(mockTeamsWs1);
      return Promise.resolve([]);
    });

    let ctx = null;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(c) => { ctx = c; }} />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(ctx?.workspaceMembers?.length).toBe(2);
    });

    const initialMembersCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/members').length;
    expect(initialMembersCalls).toBe(1);

    // Call fetchWorkspaceMembers with forceRefresh: true
    await act(async () => {
      await ctx.fetchWorkspaceMembers({ forceRefresh: true });
    });

    const refreshedMembersCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/members').length;
    expect(refreshedMembersCalls).toBe(2);

    // Invalidate and fetch labels
    const initialLabelsCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/labels').length;
    expect(initialLabelsCalls).toBe(1);

    act(() => {
      ctx.invalidateWorkspaceLabels();
    });

    await act(async () => {
      await ctx.fetchWorkspaceLabels();
    });

    const refreshedLabelsCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/labels').length;
    expect(refreshedLabelsCalls).toBe(2);

    // Invalidate and fetch teams
    const initialTeamsCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/teams').length;
    expect(initialTeamsCalls).toBe(1);

    act(() => {
      ctx.invalidateWorkspaceTeams();
    });

    await act(async () => {
      await ctx.fetchWorkspaceTeams();
    });

    const refreshedTeamsCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/teams').length;
    expect(refreshedTeamsCalls).toBe(2);
  });

  it('filters cached projects and labels by teamId without network calls', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') return Promise.resolve(mockMembersWs1);
      if (url === '/workspaces/ws-1/labels') return Promise.resolve(mockLabelsWs1);
      if (url === '/workspaces/ws-1/projects') return Promise.resolve(mockProjectsWs1);
      if (url === '/workspaces/ws-1/teams') return Promise.resolve(mockTeamsWs1);
      return Promise.resolve([]);
    });

    let ctx = null;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(c) => { ctx = c; }} />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(ctx?.workspaceProjects?.length).toBe(2);
      expect(ctx?.workspaceLabels?.length).toBe(3);
    });

    const getCallsBefore = api.get.mock.calls.length;

    let team1Projects, team1Labels;
    await act(async () => {
      team1Projects = await ctx.fetchWorkspaceProjects({ teamId: 'team-1' });
      team1Labels = await ctx.fetchWorkspaceLabels({ teamId: 'team-1' });
    });

    expect(team1Projects.length).toBe(1);
    expect(team1Projects[0].id).toBe('proj-1');

    // Labels for team-1 should include global labels (teamId: null) and team-1 labels
    expect(team1Labels.length).toBe(2);
    expect(team1Labels.map((l) => l.id)).toEqual(['lbl-1', 'lbl-2']);

    // Ensure no additional network call was made
    expect(api.get.mock.calls.length).toBe(getCallsBefore);
  });

  it('deduplicates concurrent in-flight requests and avoids act warnings', async () => {
    let resolveMembers;
    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') {
        return new Promise((resolve) => {
          resolveMembers = resolve;
        });
      }
      return Promise.resolve([]);
    });

    let ctx = null;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(c) => { ctx = c; }} />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(ctx).not.toBeNull();
    });

    // Launch 3 simultaneous member requests before the first one resolves
    const req1 = ctx.fetchWorkspaceMembers();
    const req2 = ctx.fetchWorkspaceMembers();
    const req3 = ctx.fetchWorkspaceMembers();

    // Resolve the single network call cleanly wrapped in act
    let results;
    await act(async () => {
      resolveMembers(mockMembersWs1);
      results = await Promise.all([req1, req2, req3]);
    });

    const [res1, res2, res3] = results;
    expect(res1).toEqual(mockMembersWs1);
    expect(res2).toEqual(mockMembersWs1);
    expect(res3).toEqual(mockMembersWs1);

    // Only 1 request was made to /workspaces/ws-1/members
    const membersCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/members');
    expect(membersCalls.length).toBe(1);
  });

  it('deduplicates concurrent forceRefresh requests to eliminate duplicate roundtrips', async () => {
    let resolveMembersForce;
    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') {
        return new Promise((resolve) => {
          resolveMembersForce = resolve;
        });
      }
      return Promise.resolve([]);
    });

    let ctx = null;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(c) => { ctx = c; }} />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(ctx).not.toBeNull();
    });

    const initialCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/members').length;

    // Fire 2 concurrent forceRefresh calls simultaneously
    const forceReq1 = ctx.fetchWorkspaceMembers({ forceRefresh: true });
    const forceReq2 = ctx.fetchWorkspaceMembers({ forceRefresh: true });

    let results;
    await act(async () => {
      resolveMembersForce(mockMembersWs1);
      results = await Promise.all([forceReq1, forceReq2]);
    });

    expect(results[0]).toEqual(mockMembersWs1);
    expect(results[1]).toEqual(mockMembersWs1);

    // Only 1 new network call was initiated for the concurrent force refreshes
    const finalCalls = api.get.mock.calls.filter((c) => c[0] === '/workspaces/ws-1/members').length;
    expect(finalCalls - initialCalls).toBe(1);
  });

  it('isolates cache per workspace when switching workspaces', async () => {
    const mockMembersWs2 = [
      { id: 'm-3', user: { id: 'u-3', name: 'Charlie' }, role: 'admin' },
    ];

    api.get.mockImplementation((url) => {
      if (url === '/workspaces') return Promise.resolve(mockWorkspaces);
      if (url === '/workspaces/ws-1/members') return Promise.resolve(mockMembersWs1);
      if (url === '/workspaces/ws-2/members') return Promise.resolve(mockMembersWs2);
      return Promise.resolve([]);
    });

    let ctx = null;
    render(
      <WorkspaceProvider>
        <ConsumerComponent onContextReady={(c) => { ctx = c; }} />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('ws-name').textContent).toBe('Acme Corp');
      expect(screen.getByTestId('members-count').textContent).toBe('2');
    });

    // Switch to Workspace 2
    act(() => {
      ctx.selectWorkspace(mockWorkspaces[1]);
    });

    await waitFor(() => {
      expect(screen.getByTestId('ws-name').textContent).toBe('Beta Inc');
      expect(screen.getByTestId('members-count').textContent).toBe('1');
    });

    // Switch back to Workspace 1
    const callsBeforeSwitchBack = api.get.mock.calls.length;
    act(() => {
      ctx.selectWorkspace(mockWorkspaces[0]);
    });

    await waitFor(() => {
      expect(screen.getByTestId('ws-name').textContent).toBe('Acme Corp');
      expect(screen.getByTestId('members-count').textContent).toBe('2');
    });

    // Switching back to Workspace 1 does NOT refetch ws-1 members (cache hit)
    const ws1MembersCallsAfter = api.get.mock.calls
      .slice(callsBeforeSwitchBack)
      .filter((c) => c[0] === '/workspaces/ws-1/members');
    expect(ws1MembersCallsAfter.length).toBe(0);
  });
});
