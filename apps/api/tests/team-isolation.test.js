import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';
import { createServiceAdapter } from '../src/modules/mcp/serviceAdapter.js';
import { createWorkspaceSchema } from '../src/modules/workspaces/workspace.validation.js';

// Real database. One workspace, two teams:
//   Open team   - lead: owner, members: mia, liam
//   Secret team - lead: owner, members: sam
describe('Team, role and GitHub visibility isolation', () => {
  const ts = Date.now();
  const people = {};
  let workspace;
  let openTeam;
  let secretTeam;
  let secretIssue;
  let secretProject;
  let secretLabel;
  let sharedLabel;
  let openIssue;

  async function register(name) {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/register').send({
      name, email: `iso_${name}_${ts}@orbital.local`, password: 'StrongPassword123!',
    });
    people[name] = { agent, ...res.body.data.user };
  }
  const as = (name) => people[name].agent;
  const ws = (path = '') => `/api/v1/workspaces/${workspace.id}${path}`;
  const data = (res, status = 201) => {
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data ?? res.body;
  };
  const ids = (rows) => rows.map((row) => row.id);

  beforeAll(async () => {
    await connectDB();
    for (const name of ['owner', 'admin', 'mia', 'liam', 'sam']) await register(name);
    ({ workspace } = data(await as('owner').post('/api/v1/workspaces').send(
      createWorkspaceSchema.parse({ name: 'Isolation', slug: `iso-${ts}` })
    )));
    ({ team: openTeam } = data(await as('owner').post(ws('/teams')).send({ name: 'Open', key: 'OPEN' })));
    ({ team: secretTeam } = data(await as('owner').post(ws('/teams')).send({ name: 'Secret', key: 'SEC' })));
    await prisma.workspaceMembership.createMany({
      data: ['admin', 'mia', 'liam', 'sam'].map((name) => ({
        workspaceId: workspace.id, userId: people[name].id, role: name === 'admin' ? 'admin' : 'member',
      })),
    });
    await prisma.teamMembership.createMany({
      data: [
        { teamId: openTeam.id, userId: people.mia.id },
        { teamId: openTeam.id, userId: people.liam.id },
        { teamId: secretTeam.id, userId: people.sam.id },
      ],
    });
    ({ project: secretProject } = data(await as('owner').post(ws('/projects'))
      .send({ name: 'Zebra launch', teamId: secretTeam.id })));
    ({ issue: secretIssue } = data(await as('owner').post(`/api/v1/teams/${secretTeam.id}/issues`)
      .send({ title: 'Zebra breach', projectId: secretProject.id, assigneeId: people.sam.id })));
    ({ issue: openIssue } = data(await as('mia').post(`/api/v1/teams/${openTeam.id}/issues`)
      .send({ title: 'Public work' })));
    ({ label: secretLabel } = data(await as('sam').post(ws('/labels'))
      .send({ name: 'zebra', teamId: secretTeam.id })));
    ({ label: sharedLabel } = data(await as('mia').post(ws('/labels')).send({ name: 'shared' })));
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: workspace?.id } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'iso_', endsWith: `_${ts}@orbital.local` } } });
    await disconnectDB();
  });

  it('hides other teams from every list and from search', async () => {
    expect(ids(data(await as('mia').get(ws('/teams')), 200))).toEqual([openTeam.id]);
    expect(ids(data(await as('mia').get(ws('/issues')), 200))).toEqual([openIssue.id]);
    expect(data(await as('mia').get(ws(`/issues?teamId=${secretTeam.id}`)), 200)).toEqual([]);
    expect(data(await as('mia').get(ws('/projects')), 200)).toEqual([]);
    expect(ids(data(await as('mia').get(ws('/labels')), 200))).toEqual([sharedLabel.id]);
    expect(data(await as('mia').get(ws('/search?q=zebra')), 200)).toEqual({ issues: [], projects: [] });
  });

  it.each(['owner', 'admin', 'sam'])('still shows the team to %s', async (name) => {
    expect(ids(data(await as(name).get(ws('/teams')), 200))).toContain(secretTeam.id);
    expect(ids(data(await as(name).get(ws(`/issues?teamId=${secretTeam.id}`)), 200))).toEqual([secretIssue.id]);
    const found = data(await as(name).get(ws('/search?q=zebra')), 200);
    expect([found.issues.length, found.projects.length]).toEqual([1, 1]);
  });

  it('blocks every direct route into another team', async () => {
    const comment = data(await as('sam').post(`/api/v1/issues/${secretIssue.id}/comments`)
      .send({ body: 'classified' })).comment;
    const mia = as('mia');
    const attempts = [
      [() => mia.get(`/api/v1/teams/${secretTeam.id}`), 403],
      [() => mia.get(`/api/v1/teams/${secretTeam.id}/members`), 403],
      [() => mia.get(`/api/v1/teams/${secretTeam.id}/issues`), 403],
      [() => mia.post(`/api/v1/teams/${secretTeam.id}/issues`).send({ title: 'x' }), 403],
      [() => mia.get(`/api/v1/issues/${secretIssue.id}`), 404],
      [() => mia.get(`/api/v1/issues/${secretIssue.identifier}`), 404],
      [() => mia.patch(`/api/v1/issues/${secretIssue.id}`).send({ title: 'x' }), 404],
      [() => mia.delete(`/api/v1/issues/${secretIssue.id}`), 404],
      [() => mia.get(`/api/v1/issues/${secretIssue.id}/comments`), 404],
      [() => mia.get(`/api/v1/issues/${secretIssue.id}/activities`), 404],
      [() => mia.get(`/api/v1/issues/${secretIssue.id}/links`), 404],
      [() => mia.patch(`/api/v1/comments/${comment.id}`).send({ body: 'x' }), 404],
      [() => mia.get(`/api/v1/projects/${secretProject.id}`), 404],
      [() => mia.get(`/api/v1/projects/${secretProject.id}/issues`), 404],
      [() => mia.patch(`/api/v1/projects/${secretProject.id}`).send({ name: 'x' }), 404],
      [() => mia.delete(`/api/v1/projects/${secretProject.id}`), 404],
      [() => mia.patch(`/api/v1/labels/${secretLabel.id}`).send({ name: 'x' }), 404],
      [() => mia.post(ws('/projects')).send({ name: 'x', teamId: secretTeam.id }), 403],
      [() => mia.post(ws('/labels')).send({ name: 'x', teamId: secretTeam.id }), 403],
    ];
    for (const [call, status] of attempts) {
      const res = await call();
      expect(res.status, `${res.request.method} ${res.request.url}`).toBe(status);
      expect(JSON.stringify(res.body)).not.toMatch(/zebra|classified/i);
    }
  });

  it('applies the same rules to MCP tools', async () => {
    const mcp = createServiceAdapter(people.mia);
    expect(ids(await mcp.listTeams(workspace.id))).toEqual([openTeam.id]);
    expect(ids(await mcp.listIssues(workspace.id))).toEqual([openIssue.id]);
    expect(await mcp.listProjects(workspace.id)).toEqual([]);
    expect(ids(await mcp.listLabels(workspace.id))).toEqual([sharedLabel.id]);
    expect(await mcp.search(workspace.id, 'zebra')).toEqual({ issues: [], projects: [] });
    for (const call of [
      () => mcp.getTeam(secretTeam.id),
      () => mcp.getIssue(secretIssue.id),
      () => mcp.getIssue(secretIssue.identifier),
      () => mcp.updateIssue(secretIssue.id, { title: 'x' }),
      () => mcp.deleteIssue(secretIssue.id),
      () => mcp.addComment(secretIssue.id, 'x'),
      () => mcp.getProject(secretProject.id),
      () => mcp.updateProject(secretProject.id, { name: 'x' }),
    ]) await expect(call()).rejects.toMatchObject({ statusCode: 404 });
    await expect(mcp.createIssue(workspace.id, { teamId: secretTeam.id, title: 'x' }))
      .rejects.toMatchObject({ statusCode: 403 });
    await expect(mcp.createIssue(workspace.id, { teamId: openTeam.id, title: '' }))
      .rejects.toMatchObject({ name: 'ZodError' });
  });

  it('lets only the creator, a team lead or an admin delete work', async () => {
    const create = async (path, key, body) => data(await as('mia').post(path).send(body))[key];
    const issues = `/api/v1/teams/${openTeam.id}/issues`;
    const a = await create(issues, 'issue', { title: 'a' });
    const b = await create(issues, 'issue', { title: 'b' });
    const project = await create(ws('/projects'), 'project', { name: 'mine', teamId: openTeam.id });
    await as('liam').delete(`/api/v1/issues/${a.id}`).expect(403);
    await as('liam').delete(`/api/v1/projects/${project.id}`).expect(403);
    await expect(createServiceAdapter(people.liam).deleteIssue(a.id)).rejects.toMatchObject({ statusCode: 403 });
    await as('liam').patch(`/api/v1/issues/${a.id}`).send({ title: 'edited' }).expect(200);
    await as('mia').delete(`/api/v1/issues/${a.id}`).expect(200);
    await as('admin').delete(`/api/v1/issues/${b.id}`).expect(200);
    await as('mia').delete(`/api/v1/projects/${project.id}`).expect(200);
  });

  it('reserves label changes for managers', async () => {
    await as('mia').patch(`/api/v1/labels/${sharedLabel.id}`).send({ name: 'renamed' }).expect(403);
    await as('sam').delete(`/api/v1/labels/${secretLabel.id}`).expect(403);
    await as('admin').patch(`/api/v1/labels/${sharedLabel.id}`).send({ color: '#000000' }).expect(200);
  });

  it('keeps private views private from admins', async () => {
    const { view } = data(await as('mia').post(ws('/saved-views')).send({ name: 'Mine', filters: {} }));
    await as('admin').patch(`/api/v1/saved-views/${view.id}`).send({ visibility: 'workspace' }).expect(403);
    await as('admin').delete(`/api/v1/saved-views/${view.id}`).expect(403);
    await as('mia').delete(`/api/v1/saved-views/${view.id}`).expect(200);
  });

  it('rejects assignees and owners who cannot open the work', async () => {
    const assign = (userId) => as('owner').patch(`/api/v1/issues/${secretIssue.id}`).send({ assigneeId: userId });
    expect((await assign(people.mia.id)).body.error.code).toBe('INVALID_ASSIGNEE');
    await assign(people.admin.id).expect(200);
    await assign(people.sam.id).expect(200);
    const res = await as('owner').patch(`/api/v1/projects/${secretProject.id}`).send({ ownerId: people.mia.id });
    expect(res.body.error.code).toBe('INVALID_OWNER');
  });

  it('adds new members to the default team only', async () => {
    await register('newbie');
    const { invitationToken } = data(await as('owner').post(ws('/invitations'))
      .send({ email: people.newbie.email, role: 'member' }));
    await as('newbie').post('/api/v1/workspaces/invitations/accept').send({ token: invitationToken }).expect(200);
    const teams = data(await as('newbie').get(ws('/teams')), 200);
    expect(teams.map((team) => team.name)).toEqual(['Isolation']);
  });

  it('shows repository details only to the connector until they share the mapping', async () => {
    const issue = data(await as('mia').post(`/api/v1/teams/${openTeam.id}/issues`).send({ title: 'Linked' })).issue;
    const installation = await prisma.githubInstallation.create({
      data: {
        workspaceId: workspace.id, connectedById: people.admin.id, installationId: `iso-${ts}`,
        ownerGithubId: '7', ownerVerifiedAt: new Date(),
        accountLogin: 'acme', repoMappings: { 'acme/private-repo': { teamId: openTeam.id, syncMode: 'two_way' } },
        settings: { publishPermission: 'admins' },
      },
    });
    await prisma.issueLink.create({
      data: {
        workspaceId: workspace.id, issueId: issue.id, provider: 'github', type: 'issue',
        externalId: 'acme/private-repo#7', repoFullName: 'acme/private-repo', issueNumber: 7,
        title: 'Linked', url: 'https://github.com/acme/private-repo/issues/7', state: 'open',
        syncError: 'GitHub API error (404): private-repo',
      },
    });
    const reads = (name) => Promise.all([
      as(name).get(`/api/v1/issues/${issue.id}`),
      as(name).get(`/api/v1/issues/${issue.id}/links`),
      as(name).get(ws('/issues')),
      as(name).patch(`/api/v1/issues/${issue.id}`).send({ priority: 'low' }),
      createServiceAdapter(people[name]).getIssue(issue.id).then((body) => ({ body })),
    ]);

    // The owner is another admin with no GitHub connection of their own.
    for (const name of ['mia', 'owner']) {
      for (const res of await reads(name)) {
        const text = JSON.stringify(res.body);
        expect(text).not.toContain('private-repo');
        expect(text).toContain('"restricted":true');
      }
    }
    for (const res of await reads('admin')) expect(JSON.stringify(res.body)).toContain('acme/private-repo#7');

    await prisma.githubInstallation.update({
      where: { id: installation.id }, data: { settings: { publishPermission: 'all_members' } },
    });
    const [shared] = await reads('mia');
    expect(shared.body.data.issue.links[0].externalId).toBe('acme/private-repo#7');
    expect(shared.body.data.issue.links[0].syncError).toBe('GitHub sync failed');
    const config = data(await as('owner').get(ws('/integrations/github')), 200);
    expect(Object.keys(config.integration.repoMappings)).toEqual(['acme/private-repo']);
    expect(config.integrations).toEqual([]);
  });

  it('refuses to guess between workspaces that share an identifier', async () => {
    const { workspace: second } = data(await as('owner').post('/api/v1/workspaces').send({
      name: 'Other', slug: `iso2-${ts}`,
    }));
    const { team } = data(await as('owner').post(`/api/v1/workspaces/${second.id}/teams`)
      .send({ name: 'Secret', key: 'SEC' }));
    const other = data(await as('owner').post(`/api/v1/teams/${team.id}/issues`).send({ title: 'Other' })).issue;
    expect(other.identifier).toBe(secretIssue.identifier);
    const res = await as('owner').delete(`/api/v1/issues/${other.identifier}`);
    expect([res.status, res.body.error.code]).toEqual([409, 'AMBIGUOUS_IDENTIFIER']);
    const scoped = await as('owner').get(`/api/v1/issues/${other.identifier}?workspaceId=${second.id}`);
    expect(data(scoped, 200).issue.id).toBe(other.id);
    await as('owner').get(`/api/v1/issues/${other.id}?workspaceId=${workspace.id}`).expect(404);
    // Someone in only one of them is not ambiguous.
    expect(data(await as('sam').get(`/api/v1/issues/${other.identifier}`), 200).issue.id).toBe(secretIssue.id);
    await as('owner').delete(`/api/v1/workspaces/${second.id}`).expect(200);
  });

  it('removes comment text from the activity log when the comment is deleted', async () => {
    const path = `/api/v1/issues/${openIssue.id}`;
    const { comment } = data(await as('mia').post(`${path}/comments`).send({ body: 'password hunter2' }));
    await as('mia').delete(`/api/v1/comments/${comment.id}`).expect(200);
    for (const part of ['comments', 'activities']) {
      expect(JSON.stringify((await as('mia').get(`${path}/${part}`)).body)).not.toContain('hunter2');
    }
  });

  it('blocks cookie-authenticated writes from other sites', async () => {
    const post = (origin) => as('mia').post(ws('/labels')).set('Origin', origin).type('form').send({ name: `csrf-${ts}` });
    expect((await post('https://evil.example')).body.error.code).toBe('ORIGIN_NOT_ALLOWED');
    await post('http://localhost:5173').expect(201);
  });

  it('never falls back to a cookie when a supplied token is invalid', async () => {
    const res = await as('mia').get('/api/v1/auth/me').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBeGreaterThanOrEqual(401);
  });

  it('refuses to delete a team that still holds work', async () => {
    const res = await as('owner').delete(`/api/v1/teams/${secretTeam.id}`);
    expect([res.status, res.body.error.code]).toEqual([409, 'TEAM_NOT_EMPTY']);
  });

  it('withdraws open work and notifications when a person leaves the team', async () => {
    const before = await as('sam').get(ws('/notifications'));
    const assigned = before.body.data.find((n) => n.type === 'issue.assigned');
    expect(assigned).toMatchObject({ issueId: secretIssue.id, issueIdentifier: secretIssue.identifier });
    await as('owner').delete(`/api/v1/teams/${secretTeam.id}/members/${people.sam.id}`).expect(200);
    const after = await as('sam').get(ws('/notifications'));
    expect([after.body.data, after.body.unreadCount]).toEqual([[], 0]);
    expect((await prisma.issue.findUnique({ where: { id: secretIssue.id } })).assigneeId).toBeNull();
  });

  it('deletes an emptied team together with its labels and GitHub mappings', async () => {
    await prisma.githubInstallation.updateMany({
      where: { workspaceId: workspace.id },
      data: { defaultTeamId: secretTeam.id, repoMappings: { 'acme/a': { teamId: secretTeam.id }, 'acme/b': { teamId: openTeam.id } } },
    });
    await as('owner').delete(`/api/v1/issues/${secretIssue.id}`).expect(200);
    await as('owner').delete(`/api/v1/projects/${secretProject.id}`).expect(200);
    await as('owner').delete(`/api/v1/teams/${secretTeam.id}`).expect(200);
    expect(await prisma.label.findUnique({ where: { id: secretLabel.id } })).toBeNull();
    const row = await prisma.githubInstallation.findFirst({ where: { workspaceId: workspace.id } });
    expect([Object.keys(row.repoMappings), row.defaultTeamId]).toEqual([['acme/b'], null]);
  });
});
