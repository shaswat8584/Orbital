import { describe, it, expect, vi } from 'vitest';
import { OrbitalClient } from '../src/client.js';
import { createOrbitalMcpServer } from '../src/server.js';

describe('Orbital MCP Server & Tools', () => {
  it('throws an error if OrbitalClient is initialized without an API key', () => {
    expect(() => new OrbitalClient({})).toThrow('ORBITAL_API_KEY is required');
  });

  it('initializes OrbitalClient with correct base URL normalization', () => {
    const client = new OrbitalClient({
      baseUrl: 'http://localhost:5000/api/v1///',
      apiKey: 'orb_test_123',
    });
    expect(client.baseUrl).toBe('http://localhost:5000/api/v1');
    expect(client.apiKey).toBe('orb_test_123');
  });

  it('returns the saved record itself after creating or updating', async () => {
    const reply = (data) => vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data })));
    const client = new OrbitalClient({ apiKey: 'orb_test_123' });
    try {
      reply({ issue: { identifier: 'ENG-1' } });
      expect((await client.updateIssue('i', {})).identifier).toBe('ENG-1');
      reply({ project: { name: 'Orbit' } });
      expect((await client.createProject('w', {})).name).toBe('Orbit');
      expect((await client.updateProject('p', {})).name).toBe('Orbit');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('registers all core Orbital tools and prompts on McpServer', () => {
    const mockClient = {
      listWorkspaces: vi.fn(),
      getWorkspace: vi.fn(),
      listWorkspaceMembers: vi.fn(),
      listTeams: vi.fn(),
      getTeam: vi.fn(),
      listProjects: vi.fn(),
      getProject: vi.fn(),
      createProject: vi.fn(),
      updateProject: vi.fn(),
      search: vi.fn(),
      listIssues: vi.fn(),
      getIssue: vi.fn(),
      createIssue: vi.fn(),
      updateIssue: vi.fn(),
      deleteIssue: vi.fn(),
      listComments: vi.fn(),
      addComment: vi.fn(),
      listLabels: vi.fn(),
      createLabel: vi.fn(),
    };

    const server = createOrbitalMcpServer({ client: mockClient });
    expect(server).toBeDefined();

    // Verify tools were registered on internal handler map or list
    expect(server._registeredTools).toBeDefined();
    const toolNames = Object.keys(server._registeredTools);

    expect(toolNames).toContain('orbital_list_workspaces');
    expect(toolNames).toContain('orbital_list_teams');
    expect(toolNames).toContain('orbital_list_projects');
    expect(toolNames).toContain('orbital_create_project');
    expect(toolNames).toContain('orbital_search');
    expect(toolNames).toContain('orbital_list_issues');
    expect(toolNames).toContain('orbital_get_issue');
    expect(toolNames).toContain('orbital_create_issue');
    expect(toolNames).toContain('orbital_update_issue');
    expect(toolNames).toContain('orbital_delete_issue');
    expect(toolNames).toContain('orbital_add_comment');
    expect(toolNames).toContain('orbital_list_labels');

    // Verify prompts were registered
    expect(server._registeredPrompts).toBeDefined();
    const promptNames = Object.keys(server._registeredPrompts);
    expect(promptNames).toContain('triage_backlog');
    expect(promptNames).toContain('summarize_project');
    expect(promptNames).toContain('draft_issue');
  });

  it('executes tool orbital_list_workspaces successfully via mock client', async () => {
    const mockWorkspaces = [
      { id: 'ws-1', name: 'Acme Corp', slug: 'acme-corp' },
      { id: 'ws-2', name: 'Open Source', slug: 'open-source' },
    ];

    const mockClient = {
      listWorkspaces: vi.fn().mockResolvedValue(mockWorkspaces),
    };

    const server = createOrbitalMcpServer({ client: mockClient });
    const tool = server._registeredTools['orbital_list_workspaces'];
    expect(tool).toBeDefined();

    const result = await tool.handler({});
    expect(mockClient.listWorkspaces).toHaveBeenCalled();
    expect(result.content[0].type).toBe('text');
    expect(JSON.parse(result.content[0].text)).toEqual(mockWorkspaces);
  });

  it('executes tool orbital_create_issue and returns formatted identifier', async () => {
    const mockCreatedIssue = {
      id: 'issue-123',
      identifier: 'ENG-42',
      title: 'Fix race condition in issue counter',
      status: 'Todo',
      priority: 'high',
    };

    const mockClient = {
      createIssue: vi.fn().mockResolvedValue(mockCreatedIssue),
    };

    const server = createOrbitalMcpServer({ client: mockClient });
    const tool = server._registeredTools['orbital_create_issue'];

    const result = await tool.handler({
      workspaceId: 'ws-1',
      teamId: 'team-1',
      title: 'Fix race condition in issue counter',
      priority: 'high',
    });

    expect(mockClient.createIssue).toHaveBeenCalledWith('ws-1', {
      teamId: 'team-1',
      title: 'Fix race condition in issue counter',
      priority: 'high',
    });
    expect(result.content[0].text).toContain('[ENG-42]');
    expect(result.content[0].text).toContain('Fix race condition in issue counter');
  });

  it('handles client errors gracefully without crashing the server', async () => {
    const mockClient = {
      getIssue: vi.fn().mockRejectedValue(new Error('Issue not found (404)')),
    };

    const server = createOrbitalMcpServer({ client: mockClient });
    const tool = server._registeredTools['orbital_get_issue'];

    const result = await tool.handler({ issueId: 'ENG-999' });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Error: Issue not found (404)');
  });

  it('renders prompt messages accurately', () => {
    const mockClient = {};
    const server = createOrbitalMcpServer({ client: mockClient });
    const prompt = server._registeredPrompts['triage_backlog'];
    expect(prompt).toBeDefined();

    const rendered = prompt.callback({ workspaceId: 'ws-abc', teamId: 'team-xyz' });
    expect(rendered.messages[0].role).toBe('user');
    expect(rendered.messages[0].content.text).toContain('workspace "ws-abc"');
    expect(rendered.messages[0].content.text).toContain('team "team-xyz"');
  });

  it('OrbitalClient unwraps data/comment/label/issue/project, handles 204, encodes params, and sets timeout signal', async () => {
    const client = new OrbitalClient({ baseUrl: 'http://localhost:5000/api/v1', apiKey: 'orb_test' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      for (const [key, payload] of [
        ['data', [{ id: '1' }]],
        ['comment', { id: 'c1' }],
        ['label', { id: 'l1' }],
        ['issue', { id: 'i1' }],
        ['project', { id: 'p1' }],
      ]) {
        fetchSpy.mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ [key]: payload }),
        });
        await expect(client.request('/test')).resolves.toEqual(payload);
      }

      const jsonSpy = vi.fn();
      fetchSpy.mockResolvedValueOnce({ ok: true, status: 204, json: jsonSpy });
      await expect(client.deleteIssue('ENG/1?x=2')).resolves.toBeNull();
      expect(jsonSpy).not.toHaveBeenCalled();
      expect(fetchSpy.mock.calls.at(-1)[0]).toContain('/issues/ENG%2F1%3Fx%3D2');
      expect(fetchSpy.mock.calls.at(-1)[1].signal).toBeInstanceOf(AbortSignal);

      fetchSpy.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [] }) });
      await client.search('ws/1', 'a&b', 'issue type');
      expect(fetchSpy.mock.calls.at(-1)[0]).toBe(
        'http://localhost:5000/api/v1/workspaces/ws%2F1/search?q=a%26b&type=issue%20type'
      );

      fetchSpy.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [] }) });
      await client.listLabels('ws/1', 'team&2');
      expect(fetchSpy.mock.calls.at(-1)[0]).toBe(
        'http://localhost:5000/api/v1/workspaces/ws%2F1/labels?teamId=team%262'
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

