import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';

const SECRET = 'test-webhook-secret-12345';
const DAY = 24 * 60 * 60 * 1000;

// Real database, simulated GitHub. Workspaces A and B are both connected to repository acme/app.
describe('GitHub repositories shared by two workspaces', () => {
  const ts = Date.now();
  const installationId = String(ts);
  const saved = { fetch: globalThis.fetch };
  const envKeys = ['GITHUB_APP_ID', 'GITHUB_APP_SLUG', 'GITHUB_WEBHOOK_SECRET', 'GITHUB_PRIVATE_KEY'];
  const a = { name: 'a' };
  const b = { name: 'b' };
  let calls;
  let github; // Overrides the reply for "METHOD /path". Return undefined for the default reply.
  let nextNumber = 100;

  const data = (res, status = 200) => {
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data ?? res.body;
  };
  const issues = (side) => prisma.issue.findMany({
    where: { workspaceId: side.workspace.id }, include: { links: true, comments: true }, orderBy: { sequenceNumber: 'asc' },
  });
  const createIssue = async (side, body) =>
    data(await side.agent.post(`/api/v1/teams/${side.team.id}/issues`).send(body), 201).issue;
  const push = (side, issue) => side.agent.post(`/api/v1/issues/${issue.id}/links/github`).send({ repoFullName: 'acme/app' });
  const sent = (method, path) => calls.filter((call) => call.method === method && call.path === path);

  function deliver(event, payload) {
    const raw = JSON.stringify({
      sender: { login: 'orbital-sync[bot]', type: 'Bot' },
      installation: { id: Number(installationId) },
      repository: { full_name: 'acme/app' },
      ...payload,
    });
    const signature = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
    return request(app).post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json').set('X-GitHub-Event', event)
      .set('X-Hub-Signature-256', `sha256=${signature}`).send(raw).expect(200);
  }

  async function setUp(side) {
    side.agent = request.agent(app);
    side.user = data(await side.agent.post('/api/v1/auth/register').send({
      name: `Ada ${side.name}`, email: `share_${side.name}_${ts}@orbital.local`, password: 'StrongPassword123!',
    }), 201).user;
    const created = data(await side.agent.post('/api/v1/workspaces').send({
      name: `Share ${side.name}`, slug: `share-${side.name}-${ts}`,
    }), 201);
    side.workspace = created.workspace;
    side.team = created.team;
  }

  beforeAll(async () => {
    for (const key of envKeys) saved[key] = process.env[key];
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    Object.assign(process.env, {
      GITHUB_APP_ID: '1', GITHUB_APP_SLUG: 'orbital-sync', GITHUB_WEBHOOK_SECRET: SECRET, GITHUB_PRIVATE_KEY: privateKey,
    });
    await connectDB();
    await setUp(a);
    await setUp(b);
  });

  afterAll(async () => {
    globalThis.fetch = saved.fetch;
    for (const key of envKeys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    await prisma.workspace.deleteMany({ where: { id: { in: [a.workspace?.id, b.workspace?.id].filter(Boolean) } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: 'share_', endsWith: `_${ts}@orbital.local` } } });
    await disconnectDB();
  });

  beforeEach(async () => {
    calls = [];
    github = () => undefined;
    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = new URL(url).pathname;
      const method = options.method || 'GET';
      if (path.endsWith('/access_tokens')) return Response.json({ token: 't' }, { status: 201 });
      const body = options.body && JSON.parse(options.body);
      calls.push({ method, path, body });
      const reply = await github(`${method} ${path}`, body);
      if (reply) return reply;
      if (method === 'DELETE') return new Response(null, { status: 204 });
      if (method === 'POST' && path.endsWith('/comments')) return Response.json({ id: 9000 + calls.length }, { status: 201 });
      if (method === 'POST' && path.endsWith('/issues')) {
        return Response.json({ number: ++nextNumber, title: body.title, state: 'open' }, { status: 201 });
      }
      return Response.json({ number: Number(path.split('/').pop()), title: body?.title, state: body?.state, labels: [] });
    });
    for (const side of [a, b]) {
      await prisma.issue.deleteMany({ where: { workspaceId: side.workspace.id } });
      await prisma.githubInstallation.deleteMany({ where: { workspaceId: side.workspace.id } });
      side.installation = await prisma.githubInstallation.create({
        data: {
          workspaceId: side.workspace.id, connectedById: side.user.id, installationId, accountLogin: 'acme',
          ownerGithubId: '7', ownerVerifiedAt: new Date(),
          repoMappings: { 'acme/app': { teamId: side.team.id, syncMode: 'two_way', statusLabels: true } },
        },
      });
    }
  });

  // An issue that both workspaces have linked to the same GitHub issue.
  async function sharedIssue(title = 'Shared') {
    const issue = await createIssue(a, { title, description: 'Body' });
    const { link } = data(await push(a, issue), 201);
    const ghIssue = { number: link.issueNumber, title, body: 'Body', state: 'open', labels: [{ name: 'status:todo' }] };
    await deliver('issues', { action: 'opened', issue: ghIssue });
    return { issue, ghIssue, number: link.issueNumber };
  }

  it('creates one GitHub issue when two people push at the same time', async () => {
    const issue = await createIssue(a, { title: 'Race' });
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    github = async (call) => { if (call === 'POST /repos/acme/app/issues') await gate; };
    const first = push(a, issue).then((res) => res);
    await vi.waitFor(() => expect(sent('POST', '/repos/acme/app/issues')).toHaveLength(1), { timeout: 10000 });
    const second = await push(a, issue);
    expect([second.status, second.body.error.code]).toEqual([409, 'GITHUB_PUSH_IN_PROGRESS']);
    release();
    data(await first, 201);
    expect(sent('POST', '/repos/acme/app/issues')).toHaveLength(1);
    expect((await issues(a))[0].links).toHaveLength(1);
  });

  it('recovers when GitHub created the issue but the reply was lost', async () => {
    const issue = await createIssue(a, { title: 'Lost reply' });
    github = (call) => {
      if (call === 'POST /repos/acme/app/issues') throw new Error('timeout');
      return undefined;
    };
    expect(data(await push(a, issue), 201).link.syncError).toContain('timeout');
    await deliver('issues', { action: 'opened', issue: { number: 55, title: 'Lost reply', body: '', state: 'open' } });
    data(await a.agent.post(`/api/v1/issues/${issue.id}/links/github/retry`));
    expect(sent('POST', '/repos/acme/app/issues')).toHaveLength(1);
    expect(sent('PATCH', '/repos/acme/app/issues/55')).toHaveLength(1);
    const own = await issues(a);
    expect(own).toHaveLength(1);
    expect(own[0].links[0]).toMatchObject({ issueNumber: 55, externalId: 'acme/app#55', syncError: null });
  });

  it('delivers a change made in one workspace to the other, and never back to itself', async () => {
    const { issue, ghIssue } = await sharedIssue();
    expect((await issues(a))).toHaveLength(1);
    expect((await issues(b)).map((row) => row.title)).toEqual(['Shared']);

    data(await a.agent.patch(`/api/v1/issues/${issue.id}`).send({ title: 'First edit' }));
    data(await a.agent.patch(`/api/v1/issues/${issue.id}`).send({ title: 'Second edit' }));
    // The webhook for the first edit arrives after the second edit was saved.
    await deliver('issues', { action: 'edited', issue: { ...ghIssue, title: 'First edit', updated_at: '2026-01-01T00:00:01Z' } });
    expect((await issues(a))[0].title).toBe('Second edit');
    expect((await issues(b))[0].title).toBe('First edit');

    // B answers, then A returns to a title that B itself sent earlier.
    const [copy] = await issues(b);
    data(await b.agent.patch(`/api/v1/issues/${copy.id}`).send({ title: 'From B' }));
    await deliver('issues', { action: 'edited', issue: { ...ghIssue, title: 'From B', updated_at: '2026-01-01T00:00:02Z' } });
    expect((await issues(a))[0].title).toBe('From B');
    await deliver('issues', { action: 'edited', issue: { ...ghIssue, title: 'From A', updated_at: '2026-01-01T00:00:03Z' } });
    await deliver('issues', { action: 'edited', issue: { ...ghIssue, title: 'From B', updated_at: '2026-01-01T00:00:04Z' } });
    expect((await issues(b))[0].title).toBe('From B');
  });

  it('shares comments once and copies edits and deletions to GitHub', async () => {
    const { issue, number } = await sharedIssue();
    const path = `/repos/acme/app/issues/${number}/comments`;
    const { comment } = data(await a.agent.post(`/api/v1/issues/${issue.id}/comments`).send({ body: 'Hello' }), 201);
    const [{ body }] = sent('POST', path).map((call) => call.body);
    await deliver('issue_comment', { action: 'created', issue: { number }, comment: { id: 5001, body } });
    expect((await issues(a))[0].comments).toHaveLength(1);
    const [copy] = (await issues(b))[0].comments;
    expect(copy.body).toBe('**Ada a** (via Orbital):\n\nHello');

    const { githubCommentId } = await prisma.githubCommentReceipt.findFirst({ where: { commentId: comment.id } });
    const target = `/repos/acme/app/issues/comments/${githubCommentId}`;
    data(await a.agent.patch(`/api/v1/comments/${comment.id}`).send({ body: 'Edited' }));
    expect(sent('PATCH', target)[0].body.body).toBe('**Ada a** (via Orbital):\n\nEdited');
    data(await a.agent.delete(`/api/v1/comments/${comment.id}`));
    expect(sent('DELETE', target)).toHaveLength(1);

    // The imported copy belongs to someone else, so changing it stays local.
    calls = [];
    data(await b.agent.delete(`/api/v1/comments/${copy.id}`));
    expect(calls).toEqual([]);
  });

  it('relabels linked issues when the category of their status changes', async () => {
    const { number } = await sharedIssue();
    const { team } = data(await a.agent.get(`/api/v1/teams/${a.team.id}`));
    const statuses = team.statuses.map(({ id, name, category, position }) => ({
      id, name, position, category: { Todo: 'started', 'In Progress': 'unstarted' }[name] || category,
    }));
    calls = [];
    data(await a.agent.patch(`/api/v1/teams/${a.team.id}/statuses`).send({ statuses }));
    await vi.waitFor(() => expect(sent('POST', `/repos/acme/app/issues/${number}/labels`).map((call) => call.body))
      .toEqual([{ labels: ['status:in-progress'] }]), { timeout: 10000 });
    await vi.waitFor(async () => expect((await issues(a))[0].links[0].syncError).toBeNull());
  });

  it('follows renamed repositories and accounts', async () => {
    const { ghIssue, number } = await sharedIssue();
    await deliver('repository', {
      action: 'renamed', repository: { full_name: 'acme/web' }, changes: { repository: { name: { from: 'app' } } },
    });
    await deliver('installation_target', {
      action: 'renamed', repository: undefined, account: { login: 'NewCo' }, target_type: 'Organization',
      changes: { login: { from: 'acme' } },
    });
    for (const side of [a, b]) {
      const row = await prisma.githubInstallation.findUnique({ where: { id: side.installation.id } });
      expect([row.accountLogin, Object.keys(row.repoMappings)]).toEqual(['NewCo', ['NewCo/web']]);
      expect((await issues(side))[0].links[0]).toMatchObject({
        repoFullName: 'NewCo/web', externalId: `NewCo/web#${number}`, url: `https://github.com/NewCo/web/issues/${number}`,
      });
    }
    await deliver('issues', {
      action: 'edited', sender: { login: 'octocat', type: 'User' }, repository: { full_name: 'NewCo/web' },
      issue: { ...ghIssue, title: 'Still linked' },
    });
    expect((await issues(b))[0].title).toBe('Still linked');
  });

  describe('when the last ownership check is a day old', () => {
    const age = (ms, extra = {}) => prisma.githubInstallation.update({
      where: { id: a.installation.id }, data: { ownerVerifiedAt: new Date(Date.now() - ms), ...extra },
    });
    const current = () => prisma.githubInstallation.findUnique({ where: { id: a.installation.id } });
    const answer = (membership) => (call) => {
      if (call === `GET /app/installations/${installationId}`) {
        return Response.json({ account: { id: 1, login: 'acme', type: 'Organization' } });
      }
      if (call === 'GET /user/7') return Response.json({ id: 7, login: 'ada-renamed' });
      if (call === 'GET /orgs/acme/memberships/ada-renamed') return membership();
      return undefined;
    };
    const pushNew = async () => push(a, await createIssue(a, { title: 'Check' }));

    it('keeps the connection of someone who is still an admin', async () => {
      await age(2 * DAY);
      github = answer(() => Response.json({ state: 'active', role: 'admin' }));
      expect(data(await pushNew(), 201).link.syncError).toBeNull();
      expect(Date.now() - (await current()).ownerVerifiedAt.getTime()).toBeLessThan(60000);
      calls = [];
      await pushNew();
      expect(sent('GET', '/user/7')).toEqual([]);
    });

    it.each([
      ['demoted', () => Response.json({ state: 'active', role: 'member' })],
      ['removed', () => new Response('Not Found', { status: 404 })],
    ])('releases the connection of a %s admin and tells them', async (_name, membership) => {
      await age(2 * DAY);
      github = answer(membership);
      expect((await pushNew()).status).toBe(404);
      expect(sent('POST', '/repos/acme/app/issues')).toEqual([]);
      const row = await current();
      expect([row.connectedById, Object.keys(row.repoMappings)]).toEqual([null, ['acme/app']]);
      const inbox = await a.agent.get(`/api/v1/workspaces/${a.workspace.id}/notifications`);
      expect(inbox.body.data.map((n) => n.type)).toContain('github.disconnected');
      await prisma.notification.deleteMany({ where: { workspaceId: a.workspace.id } });
    });

    it('tolerates a GitHub outage for a week, then pauses without losing the connection', async () => {
      github = answer(() => new Response('Unavailable', { status: 503 }));
      await age(2 * DAY);
      data(await pushNew(), 201);
      await age(8 * DAY);
      expect((await pushNew()).status).toBe(404);
      expect((await current()).connectedById).toBe(a.user.id);
    });

    it('asks people who connected before this check existed to reconnect', async () => {
      await age(2 * DAY, { ownerGithubId: null });
      data(await pushNew(), 201);
      const config = data(await a.agent.get(`/api/v1/workspaces/${a.workspace.id}/integrations/github`));
      expect(config.integrations[0].needsReconnect).toBe(true);
      await age(8 * DAY);
      expect((await pushNew()).status).toBe(404);
    });
  });

  it('matches people by GitHub ID, not by username', async () => {
    await prisma.user.update({ where: { id: a.user.id }, data: { githubId: `id-${ts}`, githubUsername: `ada-${ts}` } });
    const opened = (number, user) => deliver('issues', {
      action: 'opened', sender: { login: 'octocat', type: 'User' }, issue: { number, title: `n${number}`, state: 'open', user },
    });
    await opened(1, { id: 'someone-else', login: `ada-${ts}` });
    await opened(2, { id: `id-${ts}`, login: 'new-name' });
    const links = await prisma.issueLink.findMany({
      where: { workspaceId: a.workspace.id }, orderBy: { issueNumber: 'asc' },
    });
    expect(links.map((link) => link.metadata.unmappedCreator)).toEqual([`@ada-${ts}`, undefined]);
  });

  it('says when a new issue could not be sent to GitHub', async () => {
    github = (call) => (call.startsWith('POST /repos') ? new Response('Bad Gateway', { status: 502 }) : undefined);
    const body = { title: 'Warn me', syncToGithub: true, githubRepo: 'acme/app' };
    expect((await createIssue(a, body)).githubSyncFailed).toBe(true);
    github = () => undefined;
    expect((await createIssue(a, body)).githubSyncFailed).toBeUndefined();
  });
});
