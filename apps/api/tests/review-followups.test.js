import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';
import { PrismaSessionStore } from '../src/database/sessionStore.js';

describe('Sessions, invitations, labels, sorting and database rules', () => {
  const ts = Date.now();
  const email = (name) => `follow_${name}_${ts}@orbital.local`;
  const people = {};
  let workspace;
  let team;

  const data = (res, status = 200) => {
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data ?? res.body;
  };
  const ws = (path) => `/api/v1/workspaces/${workspace.id}${path}`;
  async function register(name) {
    const agent = request.agent(app);
    const user = data(await agent.post('/api/v1/auth/register').send({
      name, email: email(name), password: 'StrongPassword123!',
    }), 201).user;
    people[name] = { agent, ...user };
    return agent;
  }

  beforeAll(async () => {
    await connectDB();
    for (const name of ['owner', 'guest', 'leaver']) await register(name);
    ({ workspace, team } = data(await people.owner.agent.post('/api/v1/workspaces')
      .send({ name: 'Follow', slug: `follow-${ts}` }), 201));
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: workspace?.id } });
    const users = await prisma.user.findMany({ where: { email: { startsWith: 'follow_', endsWith: `_${ts}@orbital.local` } } });
    for (const { id } of users) {
      await prisma.session.deleteMany({ where: { data: { path: ['userId'], equals: id } } });
      await prisma.user.delete({ where: { id } });
    }
    await disconnectDB();
  });

  const sessionsOf = (userId) => prisma.session.findMany({ where: { data: { path: ['userId'], equals: userId } } });

  it('keeps sessions in the database and removes expired ones', async () => {
    const [row] = await sessionsOf(people.owner.id);
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);
    // A second server, or the same one after a restart.
    const other = new PrismaSessionStore();
    const read = (sid) => new Promise((resolve, reject) => {
      other.get(sid, (err, value) => (err ? reject(err) : resolve(value)));
    });
    expect((await read(row.sid)).userId).toBe(people.owner.id);

    const expired = `expired-${ts}`;
    await prisma.session.create({ data: { sid: expired, data: { userId: 'x' }, expiresAt: new Date(0) } });
    expect(await read(expired)).toBeNull();
    await other.removeExpired();
    expect(await prisma.session.findUnique({ where: { sid: expired } })).toBeNull();
    clearInterval(other.cleanup);
  });

  it('ends the session on sign-out even with an expired token', async () => {
    const { agent, id } = people.leaver;
    const res = await agent.post('/api/v1/auth/logout').set('Authorization', 'Bearer expired');
    data(res);
    expect(res.headers['set-cookie'][0]).toMatch(/orbital\.sid=;.*HttpOnly/);
    expect(await sessionsOf(id)).toEqual([]);
    await request(app).post('/api/v1/auth/logout').expect(200);
  });

  it('never stores or returns an invitation token after it was created', async () => {
    const { agent } = people.owner;
    const invited = data(await agent.post(ws('/invitations')).send({ email: email('guest') }), 201);
    const resent = data(await agent.post(ws(`/invitations/${invited.membership.id}/resend`)));
    const row = await prisma.workspaceInvitation.findUnique({ where: { id: invited.membership.id } });
    expect(row.tokenHash).not.toBe(resent.invitationToken);
    expect(JSON.stringify(resent.membership)).not.toContain(row.tokenHash);
    for (const res of [
      await agent.get(ws('/members')), await people.guest.agent.get('/api/v1/workspaces/invitations/my-pending'),
    ]) {
      expect(JSON.stringify(data(res))).toContain(row.id);
      for (const secret of [row.tokenHash, resent.invitationToken]) expect(res.text).not.toContain(secret);
    }
    await request(app).get(`/api/v1/workspaces/invitations/${row.tokenHash}`).expect(404);
    await request(app).get(`/api/v1/workspaces/invitations/${invited.invitationToken}`).expect(404);
    expect(data(await request(app).get(`/api/v1/workspaces/invitations/${resent.invitationToken}`)).id).toBe(row.id);
    data(await people.guest.agent.post(`/api/v1/workspaces/invitations/pending/${row.id}/accept`));
  });

  it('refuses to delete the last team', async () => {
    const res = await people.owner.agent.delete(`/api/v1/teams/${team.id}`);
    expect([res.status, res.body.error.code]).toEqual([409, 'LAST_TEAM']);
  });

  it('allows the same label name in two teams without revealing the other one', async () => {
    const { agent } = people.owner;
    const { team: hidden } = data(await agent.post(ws('/teams')).send({ name: 'Hidden', key: 'HID' }), 201);
    const create = (who, body) => people[who].agent.post(ws('/labels')).send(body);
    data(await create('owner', { name: 'Codename', teamId: hidden.id }), 201);
    const own = data(await create('guest', { name: 'codename', teamId: team.id }), 201).label;
    expect((await create('guest', { name: 'CODENAME', teamId: team.id })).status).toBe(409);
    data(await create('guest', { name: 'Everyone' }), 201);
    for (const body of [{ name: 'everyone' }, { name: 'everyone', teamId: team.id }]) {
      expect((await create('guest', body)).body.error.code).toBe('DUPLICATE_LABEL');
    }
    const rename = (name) => agent.patch(`/api/v1/labels/${own.id}`).send({ name });
    expect((await rename('Everyone')).body.error.code).toBe('DUPLICATE_LABEL');
    data(await rename('Codename'));
    // The database refuses duplicates even when two requests pass the check together.
    await expect(prisma.label.create({ data: { workspaceId: workspace.id, name: 'Everyone' } }))
      .rejects.toMatchObject({ code: 'P2002' });
  });

  it('sorts issues by urgency and projects by the requested field', async () => {
    const { agent } = people.owner;
    for (const priority of ['low', 'urgent', 'none', 'high', 'medium']) {
      data(await agent.post(`/api/v1/teams/${team.id}/issues`).send({ title: priority, priority }), 201);
    }
    const titles = async (path) => data(await agent.get(ws(path))).map((row) => row.title || row.name);
    expect(await titles('/issues?sort=-priority')).toEqual(['urgent', 'high', 'medium', 'low', 'none']);

    for (const [name, targetDate] of [['B', '2027-02-01T00:00:00.000Z'], ['C', null], ['A', '2027-03-01T00:00:00.000Z']]) {
      data(await agent.post(ws('/projects')).send({ name, teamId: team.id, targetDate }), 201);
    }
    expect(await titles('/projects?sort=name')).toEqual(['A', 'B', 'C']);
    expect(await titles('/projects?sort=targetDate')).toEqual(['B', 'A', 'C']);
    expect(await titles('/projects?sort=-targetDate')).toEqual(['A', 'B', 'C']);
  });

  // A new table needs ENABLE ROW LEVEL SECURITY in its migration.
  it('has row level security on every table', async () => {
    const open = await prisma.$queryRaw`
      SELECT relname FROM pg_class
      WHERE relnamespace = current_schema()::regnamespace AND relkind = 'r'
        AND NOT relrowsecurity AND relname <> '_prisma_migrations'`;
    expect(open).toEqual([]);
  });

  it('checks the GitHub settings at startup and ignores empty lines', () => {
    const base = {
      NODE_ENV: 'production', DATABASE_URL: 'postgresql://x', SESSION_SECRET: 'a-long-enough-secret', COOKIE_SAME_SITE: '',
    };
    expect(validateEnv(base).COOKIE_SAME_SITE).toBeUndefined();
    expect(() => validateEnv({ ...base, GITHUB_APP_ID: '1', GITHUB_APP_SLUG: '' })).toThrow(/GITHUB_APP_SLUG/);
    const github = { ...base, GITHUB_APP_ID: '1', GITHUB_APP_SLUG: 'orbital', GITHUB_CLIENT_ID: 'c' };
    expect(() => validateEnv(github)).toThrow(/API_PUBLIC_URL/);
    expect(() => validateEnv({ ...github, API_PUBLIC_URL: 'https://api.example.com' })).not.toThrow();
    expect(() => validateEnv({ ...github, RENDER_EXTERNAL_URL: 'https://x.onrender.com' })).not.toThrow();
  });
});
