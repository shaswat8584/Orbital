import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';

describe('Reusable invite links', () => {
  const ts = Date.now();
  const people = {};
  let workspace;
  let defaultTeam;
  let otherTeam;
  let project;

  const data = (res, status = 200) => {
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data;
  };
  const ws = (path) => `/api/v1/workspaces/${workspace.id}${path}`;
  const createLink = async (path = '/invite-link') =>
    data(await people.owner.agent.post(ws(path)), 201).link.token;
  const accept = (name, token) =>
    people[name].agent.post('/api/v1/workspaces/invitations/accept').send({ token });
  const teamIdsOf = async (name) => (await prisma.teamMembership.findMany({
    where: { userId: people[name].id, team: { workspaceId: workspace.id } },
  })).map((row) => row.teamId);

  beforeAll(async () => {
    await connectDB();
    for (const name of ['owner', 'one', 'two', 'three', 'four']) {
      const agent = request.agent(app);
      const { user } = data(await agent.post('/api/v1/auth/register').send({
        name, email: `link_${name}_${ts}@orbital.local`, password: 'StrongPassword123!',
      }), 201);
      people[name] = { agent, ...user };
    }
    ({ workspace, team: defaultTeam } = data(await people.owner.agent.post('/api/v1/workspaces')
      .send({ name: 'Links', slug: `links-${ts}` }), 201));
    otherTeam = await prisma.team.create({
      data: { workspaceId: workspace.id, name: 'Other', key: 'OTH', createdById: people.owner.id },
    });
    project = await prisma.project.create({
      data: { workspaceId: workspace.id, teamId: otherTeam.id, name: 'Rover', createdById: people.owner.id },
    });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: workspace?.id } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'link_', endsWith: `_${ts}@orbital.local` } } });
    await disconnectDB();
  });

  it('lets several people join as members of the default team', async () => {
    expect(data(await people.owner.agent.get(ws('/invite-link'))).link).toBeNull();
    const token = await createLink();
    expect(data(await people.owner.agent.get(ws('/invite-link'))).link.token).toBe(token);

    const preview = data(await request(app).get(`/api/v1/workspaces/invitations/${token}`));
    expect(preview).toMatchObject({ kind: 'link', role: 'member', workspace: { name: 'Links' }, project: null });
    expect(JSON.stringify(preview)).not.toContain('@orbital.local');

    await request(app).post('/api/v1/workspaces/invitations/accept').send({ token }).expect(401);
    for (const name of ['one', 'two']) {
      expect(data(await accept(name, token)).membership)
        .toMatchObject({ role: 'member', workspace: { id: workspace.id } });
      expect(await teamIdsOf(name)).toEqual([defaultTeam.id]);
    }
  });

  it('never changes the role of someone who already belongs', async () => {
    const token = await createLink();
    expect(data(await accept('owner', token)).membership.role).toBe('owner');
  });

  it('adds people to the team of the project', async () => {
    const token = await createLink(`/projects/${project.id}/invite-link`);
    expect(data(await request(app).get(`/api/v1/workspaces/invitations/${token}`)).project.name).toBe('Rover');

    // New to the workspace, then already in it.
    expect(data(await accept('three', token)).membership.project.id).toBe(project.id);
    expect(await teamIdsOf('three')).toEqual([otherTeam.id]);
    data(await accept('one', token));
    expect((await teamIdsOf('one')).sort()).toEqual([defaultTeam.id, otherTeam.id].sort());
    data(await people.three.agent.get(`/api/v1/projects/${project.id}`));
  });

  it('handles the same person joining several times at once', async () => {
    const token = await createLink();
    const results = await Promise.all([1, 2, 3].map(() => accept('four', token)));
    expect(results.map((res) => res.status)).toEqual([200, 200, 200]);
    expect(await prisma.workspaceMembership.count({
      where: { workspaceId: workspace.id, userId: people.four.id },
    })).toBe(1);
  });

  it('stops working after a reset, after it is turned off and after the project is deleted', async () => {
    const old = await createLink();
    const current = await createLink();
    await request(app).get(`/api/v1/workspaces/invitations/${old}`).expect(404);
    await accept('two', old).expect(400);
    data(await people.owner.agent.delete(ws('/invite-link')));
    await request(app).get(`/api/v1/workspaces/invitations/${current}`).expect(404);

    const temporary = await prisma.project.create({
      data: { workspaceId: workspace.id, name: 'Gone', createdById: people.owner.id },
    });
    const token = await createLink(`/projects/${temporary.id}/invite-link`);
    await prisma.project.delete({ where: { id: temporary.id } });
    await request(app).get(`/api/v1/workspaces/invitations/${token}`).expect(404);
  });

  it('is managed only by admins and only for projects of the workspace', async () => {
    for (const path of ['/invite-link', `/projects/${project.id}/invite-link`]) {
      await people.one.agent.get(ws(path)).expect(403);
      await people.one.agent.post(ws(path)).expect(403);
      await people.one.agent.delete(ws(path)).expect(403);
    }
    const elsewhere = data(await people.one.agent.post('/api/v1/workspaces')
      .send({ name: 'Elsewhere', slug: `elsewhere-${ts}` }), 201).workspace;
    await people.one.agent
      .post(`/api/v1/workspaces/${elsewhere.id}/projects/${project.id}/invite-link`).expect(404);
    await prisma.workspace.delete({ where: { id: elsewhere.id } });
    await people.owner.agent.post(ws('/projects/not-an-id/invite-link')).expect(404);
  });

  it('saves the optional themes and rejects unknown ones', async () => {
    const patch = (theme) => people.owner.agent.patch('/api/v1/auth/me').send({ preferences: { theme } });
    for (const theme of ['sky-light', 'sky-dark', 'ink-light', 'ink-dark', 'sketch-lime', 'sketch-citrus', 'lagoon-dark', 'comic', 'retro']) {
      expect(data(await patch(theme)).user.preferences.theme).toBe(theme);
    }
    await patch('unknown').expect(400);
  });
});
