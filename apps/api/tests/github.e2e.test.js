import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const WEBHOOK_SECRET = 'test-webhook-secret-12345';
const APP_SLUG = 'orbital-sync';
const WS_ID = '11111111-1111-4111-8111-111111111111';
const TEAM_ID = '22222222-2222-4222-8222-222222222222';
const OWNER_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const MEMBER_ID = '55555555-5555-4555-8555-555555555555';
const ISSUE_ID = '66666666-6666-4666-8666-666666666666';

const state = vi.hoisted(() => ({
  currentUser: null,
  memberships: [],
  installation: null,
  team: null,
  issues: [],
  links: [],
  users: [],
}));

const prismaMock = vi.hoisted(() => {
  const mock = {
    $transaction: vi.fn(async (cb) => (Array.isArray(cb) ? Promise.all(cb) : cb(mock))),
    apiKey: {
      findUnique: vi.fn(async () => ({
        id: 'key-1',
        keyHash: 'hash',
        expiresAt: null,
        user: state.currentUser,
      })),
      update: vi.fn(async () => ({})),
    },
    user: {
      findUnique: vi.fn(async ({ where }) => {
        if (where.id) return state.users.find((u) => u.id === where.id) || null;
        if (where.githubId) return state.users.find((u) => u.githubId === where.githubId) || null;
        return null;
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
      update: vi.fn(async ({ where, data }) => {
        const u = state.users.find((x) => x.id === where.id);
        Object.assign(u, data);
        return u;
      }),
    },
    workspace: {
      findUnique: vi.fn(async ({ where }) =>
        where.id === WS_ID ? { id: WS_ID, slug: 'acme', createdById: OWNER_ID } : null
      ),
    },
    teamMembership: {
      deleteMany: vi.fn(),
      findUnique: vi.fn(async ({ where: { teamId_userId: key } }) =>
        state.teamMemberships.find((m) => m.teamId === key.teamId && m.userId === key.userId) || null
      ),
      findMany: vi.fn(async ({ where }) => state.teamMemberships.filter((m) => m.userId === where.userId)),
    },
    project: { updateMany: vi.fn(async () => ({ count: 0 })) },
    workspaceMembership: {
      update: vi.fn(async ({ where, data }) => Object.assign(state.memberships.find(m => m.id === where.id), data)),
      delete: vi.fn(async ({ where }) => { state.memberships = state.memberships.filter(m => m.id !== where.id); }),
      findUnique: vi.fn(async ({ where }) => {
        const pair = where.workspaceId_userId;
        if (!pair) return null;
        return (
          state.memberships.find(
            (m) => m.workspaceId === pair.workspaceId && m.userId === pair.userId
          ) || null
        );
      }),
      findFirst: vi.fn(async ({ where }) => {
        return (
          state.memberships.find(
            (m) =>
              (!where.id || m.id === where.id) &&
              (!where.workspaceId || m.workspaceId === where.workspaceId) &&
              (!where.userId || m.userId === where.userId) &&
              (!where.role || m.role === where.role)
          ) || null
        );
      }),
      findMany: vi.fn(async ({ where }) =>
        state.memberships.filter((m) => m.userId === where.userId)
      ),
    },
    githubInstallation: {
      updateMany: vi.fn(async ({ where, data }) => {
        for (const row of state.installations || [state.installation]) {
          if (row.workspaceId === where.workspaceId && row.connectedById === where.connectedById) Object.assign(row, data);
        }
      }),
      findUnique: vi.fn(async ({ where }) => {
        const list = state.installations || (state.installation ? [state.installation] : []);
        if (where.workspaceId_installationId) {
          const k = where.workspaceId_installationId;
          return (
            list.find((i) => i.workspaceId === k.workspaceId && i.installationId === k.installationId) ||
            null
          );
        }
        if (where.installationId) {
          return list.find((i) => i.installationId === where.installationId) || null;
        }
        if (where.workspaceId) {
          return list.find((i) => i.workspaceId === where.workspaceId) || null;
        }
        return null;
      }),
      findFirst: vi.fn(async ({ where }) => {
        const list = state.installations || (state.installation ? [state.installation] : []);
        return (
          list.find(
            (i) =>
              (!where.workspaceId || i.workspaceId === where.workspaceId) &&
              (!where.connectedById || i.connectedById === where.connectedById) &&
              (!where.installationId || i.installationId === where.installationId)
          ) || null
        );
      }),
      findMany: vi.fn(async ({ where }) => {
        const list = state.installations || (state.installation ? [state.installation] : []);
        return list.filter(
          (i) =>
            (!where?.workspaceId || i.workspaceId === where.workspaceId) &&
            (!where?.connectedById || i.connectedById === where.connectedById) &&
            (!where?.installationId || i.installationId === where.installationId)
        );
      }),
      upsert: vi.fn(async ({ where, create, update }) => {
        const list = state.installations || (state.installation ? [state.installation] : []);
        const idx = list.findIndex((i) => {
          if (where.workspaceId_installationId) {
            const k = where.workspaceId_installationId;
            return i.workspaceId === k.workspaceId && i.installationId === k.installationId;
          }
          return where.installationId
            ? i.installationId === where.installationId
            : i.workspaceId === where.workspaceId;
        });
        if (idx >= 0) {
          if (where.OR && !where.OR.some(filter => filter.connectedById === list[idx].connectedById)) {
            throw Object.assign(new Error('Duplicate connection'), { code: 'P2002' });
          }
          const updated = { ...list[idx], ...update, updatedAt: new Date() };
          list[idx] = updated;
          if (state.installations) state.installations = list;
          state.installation = list[0] || null;
          return updated;
        }
        const created = {
          id: `inst-row-${list.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        if (state.installations) {
          state.installations.push(created);
        } else {
          state.installation = created;
        }
        return created;
      }),
      update: vi.fn(async ({ where, data }) => {
        if (state.installations) {
          const idx = state.installations.findIndex((i) => i.id === where.id);
          if (idx >= 0) {
            state.installations[idx] = { ...state.installations[idx], ...data, updatedAt: new Date() };
            return state.installations[idx];
          }
        }
        state.installation = { ...state.installation, ...data, updatedAt: new Date() };
        return state.installation;
      }),
      delete: vi.fn(async ({ where }) => {
        if (state.installations) {
          state.installations = state.installations.filter((i) => i.id !== where?.id);
          return {};
        }
        state.installation = null;
        return {};
      }),
      deleteMany: vi.fn(async ({ where }) => {
        if (state.installations) {
          const before = state.installations.length;
          state.installations = state.installations.filter(
            (i) =>
              (where.workspaceId && i.workspaceId !== where.workspaceId) ||
              (where.connectedById && i.connectedById !== where.connectedById) ||
              (where.installationId && i.installationId !== where.installationId)
          );
          return { count: before - state.installations.length };
        }
        state.installation = null;
        return { count: 1 };
      }),
    },
    team: {
      findMany: vi.fn(async ({ where }) => {
        if (!state.team) return [];
        const ids = where.id?.in;
        if (ids && !ids.includes(state.team.id)) return [];
        if (where.workspaceId && state.team.workspaceId !== where.workspaceId) return [];
        return [state.team];
      }),
      findFirst: vi.fn(async ({ where }) => {
        if (state.team && where.id === state.team.id) return state.team;
        return null;
      }),
      update: vi.fn(async ({ data }) => {
        if (data.issueCounter?.increment) {
          state.team.issueCounter += data.issueCounter.increment;
        }
        return state.team;
      }),
    },
    issue: {
      updateMany: vi.fn(async () => ({ count: 0 })),
      findFirst: vi.fn(async ({ where, include }) => {
        const found =
          state.issues.find(
            (i) =>
              (!where.id || i.id === where.id) &&
              (!where.identifier || i.identifier === where.identifier) &&
              (!where.workspaceId || i.workspaceId === where.workspaceId)
          ) || null;
        if (!found) return null;
        if (include?.links) {
          return {
            ...found,
            links: state.links.filter((l) => l.issueId === found.id),
          };
        }
        return found;
      }),
      findMany: vi.fn(async ({ where }) =>
        state.issues.filter(
          (i) =>
            (!where.identifier || i.identifier === where.identifier) &&
            (!where.workspaceId?.in || where.workspaceId.in.includes(i.workspaceId))
        )
      ),
      create: vi.fn(async ({ data }) => {
        const issue = {
          id: `issue-${state.issues.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.issues.push(issue);
        return issue;
      }),
      update: vi.fn(async ({ where, data }) => {
        const idx = state.issues.findIndex((i) => i.id === where.id);
        if (idx >= 0) {
          state.issues[idx] = { ...state.issues[idx], ...data, updatedAt: new Date() };
          return state.issues[idx];
        }
        return { id: where.id, ...data };
      }),
      delete: vi.fn(async ({ where }) => {
        state.issues = state.issues.filter((i) => i.id !== where.id);
        state.links = state.links.filter((l) => l.issueId !== where.id);
        return { id: where.id };
      }),
    },
    comment: {
      create: vi.fn(async ({ data }) => ({
        id: 'comment-1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        ...data,
        user: state.users.find((u) => u.id === data.userId) || state.currentUser,
      })),
    },
    githubCommentReceipt: { createMany: vi.fn() },
    githubOutboundWrite: {
      findUnique: vi.fn(async ({ where: { issueLinkId_fingerprint: key } }) =>
        state.outbound.find((w) => w.issueLinkId === key.issueLinkId && w.fingerprint === key.fingerprint) || null),
      upsert: vi.fn(async ({ create }) => { state.outbound.push(create); }),
      deleteMany: vi.fn(async ({ where }) => {
        if (where.fingerprint) state.outbound = state.outbound.filter((w) => w.issueLinkId !== where.issueLinkId);
      }),
    },
    activity: {
      create: vi.fn(async ({ data }) => ({ id: 'act-1', createdAt: new Date(), ...data })),
    },
    notification: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }) => ({ id: 'notif-1', createdAt: new Date(), ...data })),
      findMany: vi.fn(async () => []),
    },
    issueLink: {
      findUnique: vi.fn(async ({ where, include }) => {
        const key = where.workspaceId_provider_type_externalId || where.provider_type_externalId;
        if (!key) return null;
        const found =
          state.links.find(
            (l) =>
              (!key.workspaceId || l.workspaceId === key.workspaceId) &&
              l.provider === key.provider &&
              l.type === key.type &&
              l.externalId === key.externalId
          ) || null;
        if (!found) return null;
        if (include?.issue) {
          const issue = state.issues.find((i) => i.id === found.issueId) || null;
          return {
            ...found,
            issue: issue
              ? { ...issue, team: state.team }
              : null,
          };
        }
        return found;
      }),
      findFirst: vi.fn(async ({ where }) => {
        return (
          state.links.find(
            (l) =>
              (!where.workspaceId || l.workspaceId === where.workspaceId) &&
              (!where.issueId || l.issueId === where.issueId) &&
              (!where.provider || l.provider === where.provider) &&
              (!where.type || l.type === where.type) &&
              (!where.repoFullName || l.repoFullName === where.repoFullName) &&
              (!where.OR ||
                where.OR.some(
                  (clause) =>
                    (!clause.issueId || l.issueId === clause.issueId) &&
                    (!clause.repoFullName || l.repoFullName === clause.repoFullName) &&
                    (!clause.externalId || l.externalId === clause.externalId)
                ))
          ) || null
        );
      }),
      findMany: vi.fn(async ({ where }) => {
        return state.links.filter(
          (l) =>
            (!where.workspaceId || l.workspaceId === where.workspaceId) &&
            (!where.issueId || l.issueId === where.issueId) &&
            (!where.provider || l.provider === where.provider) &&
            (!where.type || l.type === where.type) &&
            (!('issueNumber' in where) || (l.issueNumber ?? null) === where.issueNumber) &&
            (!where.title || l.title === where.title)
        );
      }),
      create: vi.fn(async ({ data }) => {
        const link = {
          id: `link-${state.links.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.links.push(link);
        return link;
      }),
      updateMany: vi.fn(async ({ where, data }) => {
        const link = state.links.find((l) => l.id === where.id && (l.issueNumber ?? null) === where.issueNumber);
        if (!link || (where.OR && !link.syncError)) return { count: 0 };
        Object.assign(link, data);
        return { count: 1 };
      }),
      update: vi.fn(async ({ where, data }) => {
        const idx = state.links.findIndex((l) => l.id === where.id);
        state.links[idx] = { ...state.links[idx], ...data, updatedAt: new Date() };
        return state.links[idx];
      }),
    },
  };
  return mock;
});

vi.mock('../src/database/prisma.js', () => ({ default: prismaMock }));
const supabaseMock = vi.hoisted(() => ({
  auth: {
    getUser: vi.fn(async () => ({ data: { user: null }, error: new Error('not configured') })),
  },
}));
vi.mock('../src/database/supabase.js', () => ({
  supabaseAdmin: supabaseMock,
  default: supabaseMock,
}));

import app from '../src/app.js';
import { updateMemberRole, removeMemberFromWorkspace } from '../src/modules/workspaces/workspace.service.js';
import { syncCommentToGithub, syncIssueUpdateToGithub } from '../src/modules/integrations/github/github.service.js';
import { hashBrowserKey, signInstallState, signPickerToken } from '../src/modules/integrations/github/github.utils.js';
import { env } from '../src/config/env.js';

const BROWSER_KEY = 'b'.repeat(64);
const browserKeyHash = hashBrowserKey(BROWSER_KEY);
const signPicker = (payload) => signPickerToken({ browserKeyHash, ...payload }, env.SESSION_SECRET);

function signWebhook(bodyObj, secret = WEBHOOK_SECRET) {
  const raw = JSON.stringify(bodyObj);
  const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return { raw, sig };
}

function deliverIssue(action, issue) {
  const { raw, sig } = signWebhook({
    action, issue, sender: { login: 'octocat', type: 'User' },
    installation: { id: 98765 }, repository: { full_name: 'acme-org/api' },
  });
  return request(app).post('/api/v1/integrations/github/webhook')
    .set('Content-Type', 'application/json').set('X-GitHub-Event', 'issues')
    .set('X-Hub-Signature-256', sig).send(raw);
}

function resetFixture() {
  state.installations = null;
  state.outbound = [];
  state.users = [
    { id: OWNER_ID, name: 'Ada Lovelace', email: 'ada@orbital.dev', githubUsername: 'adalovelace', githubId: '1' },
    { id: ADMIN_ID, name: 'Grace Hopper', email: 'grace@orbital.dev', githubUsername: null },
    { id: MEMBER_ID, name: 'Alan Turing', email: 'alan@orbital.dev', githubUsername: null },
  ];
  state.currentUser = state.users[1]; // admin by default
  state.memberships = [
    { id: 'm-1', workspaceId: WS_ID, userId: OWNER_ID, role: 'owner' },
    { id: 'm-2', workspaceId: WS_ID, userId: ADMIN_ID, role: 'admin' },
    { id: 'm-3', workspaceId: WS_ID, userId: MEMBER_ID, role: 'member' },
  ];
  state.teamMemberships = [OWNER_ID, ADMIN_ID, MEMBER_ID].map((userId) => ({
    teamId: TEAM_ID, userId, role: 'member',
  }));
  state.team = {
    id: TEAM_ID,
    workspaceId: WS_ID,
    key: 'ENG',
    issueCounter: 1,
    createdById: OWNER_ID,
    statuses: [
      { id: 'st-1', name: 'Backlog', category: 'backlog', position: 0 },
      { id: 'st-2', name: 'Todo', category: 'unstarted', position: 1 },
      { id: 'st-3', name: 'In Progress', category: 'started', position: 2 },
      { id: 'st-4', name: 'Done', category: 'completed', position: 3 },
      { id: 'st-5', name: 'Canceled', category: 'canceled', position: 4 },
    ],
  };
  state.installation = {
    id: 'inst-row-1',
    connectedById: ADMIN_ID,
    ownerGithubId: '7',
    ownerVerifiedAt: new Date(),
    workspaceId: WS_ID,
    installationId: '98765',
    accountLogin: 'acme-org',
    defaultTeamId: TEAM_ID,
    repoMappings: {
      'acme-org/api': { teamId: TEAM_ID, syncMode: 'two_way', statusLabels: true },
    },
    settings: {
      publishPermission: 'admins',
      publishDefault: 'opt_in',
      deleteBehavior: 'unlink',
    },
  };
  state.issues = [
    {
      id: ISSUE_ID,
      workspaceId: WS_ID,
      teamId: TEAM_ID,
      sequenceNumber: 1,
      identifier: 'ENG-1',
      title: 'Fix webhook retry backoff',
      description: 'Add exponential backoff',
      statusName: 'In Progress',
      statusCategory: 'started',
      statusId: 'st-3',
      priority: 'high',
      creatorId: OWNER_ID,
      assigneeId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];
  state.links = [];
}

describe('GitHub Integration E2E (offline mocked Prisma + fetch)', () => {
  const originalFetch = globalThis.fetch;
  const savedEnv = {
    GITHUB_APP_ID: process.env.GITHUB_APP_ID,
    GITHUB_APP_SLUG: process.env.GITHUB_APP_SLUG,
    GITHUB_WEBHOOK_SECRET: process.env.GITHUB_WEBHOOK_SECRET,
    GITHUB_PRIVATE_KEY: process.env.GITHUB_PRIVATE_KEY,
  };
  let fetchMock;

  beforeAll(() => {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    process.env.GITHUB_APP_ID = '123456';
    process.env.GITHUB_APP_SLUG = APP_SLUG;
    process.env.GITHUB_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.GITHUB_PRIVATE_KEY = privateKey;
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    resetFixture();
    fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/access_tokens')) {
        return new Response(JSON.stringify({ token: 'ghs_mock_token' }), { status: 201 });
      }
      return new Response(
        JSON.stringify({
          number: 42,
          title: 'Fix webhook retry backoff',
          html_url: 'https://github.com/acme-org/api/issues/42',
          state: 'open',
        }),
        { status: 201 }
      );
    });
    globalThis.fetch = fetchMock;
  });

  it('rejects invalid HMAC webhook signature with 401', async () => {
    const payload = { action: 'opened', issue: { number: 1, title: 'Hack' } };
    const res = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set('X-Hub-Signature-256', 'sha256=deadbeef')
      .send(JSON.stringify(payload));

    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('INVALID_SIGNATURE');
  });

  it('rejects missing X-Hub-Signature-256 header with 401', async () => {
    const res = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .send(JSON.stringify({ action: 'opened' }));

    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('INVALID_SIGNATURE');
  });

  it('imports signed issues.opened and deduplicates repeated opens and unchanged edits', async () => {
    const payload = {
      action: 'opened',
      sender: { login: 'octocat', type: 'User' },
      installation: { id: 98765 },
      repository: { full_name: 'acme-org/api' },
      issue: {
        number: 99,
        title: 'Bug from GitHub',
        body: 'Steps to reproduce',
        state: 'open',
        state_reason: null,
        html_url: 'https://github.com/acme-org/api/issues/99',
        labels: [{ name: 'status:in-progress' }],
        user: { login: 'octocat' },
        assignee: { login: 'stranger' },
      },
    };
    const { raw, sig } = signWebhook(payload);

    const res = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set('X-Hub-Signature-256', sig)
      .send(raw);

    expect(res.status).toBe(200);
    expect(res.body.data.handled).toBe(true);
    expect(res.body.data.issue.statusCategory).toBe('started');
    expect(res.body.data.issue.creatorId).toBe(OWNER_ID);
    expect(res.body.data.issue.assigneeId).toBeNull();
    expect(res.body.data.link.metadata).toEqual({
      unmappedCreator: '@octocat',
      unmappedAssignee: '@stranger',
    });

    // Duplicate issues.opened is skipped
    const dupRes = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set('X-Hub-Signature-256', sig)
      .send(raw);

    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.handled).toBe(false);
    expect(dupRes.body.data.reason).toBe('duplicate_content');
    expect(state.issues).toHaveLength(2);

    // Unchanged issues.edited with identical contentHash is skipped
    const editPayload = { ...payload, action: 'edited' };
    const { raw: editRaw, sig: editSig } = signWebhook(editPayload);
    const editRes = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set('X-Hub-Signature-256', editSig)
      .send(editRaw);

    expect(editRes.status).toBe(200);
    expect(editRes.body.data.handled).toBe(false);
    expect(editRes.body.data.reason).toBe('duplicate_content');
  });

  it('keeps omitted descriptions, clears explicit null, and ignores older retries', async () => {
    const issue = { number: 42, title: 'Imported', state: 'open' };
    await deliverIssue('opened', { ...issue, body: 'Keep me' }).expect(200);
    await deliverIssue('edited', { ...issue, title: 'Renamed' }).expect(200);
    expect(state.issues[1].description).toBe('Keep me');
    const cleared = { ...issue, body: null, updated_at: '2026-01-03T00:00:00Z' };
    await deliverIssue('edited', cleared).expect(200);
    expect(state.issues[1].description).toBe('');
    const retry = await deliverIssue('edited', cleared).expect(200);
    expect(retry.body.data.reason).toBe('duplicate_content');
    await deliverIssue('edited', { ...issue, body: 'Old', updated_at: '2026-01-02T00:00:00Z' }).expect(200);
    expect(state.issues[1].description).toBe('');
  });

  it('delivers to healthy workspaces and safely retries a failed workspace', async () => {
    const broken = {
      ...state.installation, workspaceId: 'other', id: 'other-install',
      repoMappings: { 'acme-org/api': { teamId: 'deleted', syncMode: 'two_way' } },
    };
    state.memberships.push({ workspaceId: 'other', userId: ADMIN_ID, role: 'admin' });
    state.installations = [broken, state.installation];
    const issue = { number: 42, title: 'Original', state: 'open' };
    try {
      const failed = await deliverIssue('opened', issue).expect(503);
      expect(failed.body.error.code).toBe('GITHUB_DELIVERY_FAILED');
      expect(state.links.map((l) => l.workspaceId)).toEqual([WS_ID]);
      state.issues[1].title = 'Updated since first delivery';
      broken.repoMappings['acme-org/api'].teamId = TEAM_ID;
      await deliverIssue('opened', issue).expect(200);
      expect(state.links.map((l) => l.workspaceId)).toEqual([WS_ID, 'other']);
      expect(state.issues[1].title).toBe('Updated since first delivery');
    } finally {
      state.installations = null;
    }
  });

  it('handles installation.deleted webhook and removes workspace installation', async () => {
    const payload = {
      action: 'deleted',
      installation: { id: 98765 },
      sender: { login: 'octocat', type: 'User' },
    };
    const { raw, sig } = signWebhook(payload);

    const res = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'installation')
      .set('X-Hub-Signature-256', sig)
      .send(raw);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ handled: true, event: 'installation.deleted' });
    expect(state.installation).toBeNull();
  });

  it('respects syncMode off (ignores inbound) and inbound (skips outbound comments)', async () => {
    state.installation.repoMappings['acme-org/api'].syncMode = 'off';
    const payload = {
      action: 'opened',
      sender: { login: 'octocat', type: 'User' },
      installation: { id: 98765 },
      repository: { full_name: 'acme-org/api' },
      issue: { number: 12, title: 'Ignored', state: 'open' },
    };
    const { raw, sig } = signWebhook(payload);

    const offRes = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set('X-Hub-Signature-256', sig)
      .send(raw);
    expect(offRes.status).toBe(200);
    expect(offRes.body.data).toEqual({ handled: false, reason: 'sync_disabled' });

    state.installation.repoMappings['acme-org/api'].syncMode = 'inbound';
    state.links.push({
      id: 'link-in-1',
      workspaceId: WS_ID,
      issueId: ISSUE_ID,
      provider: 'github',
      type: 'issue',
      externalId: 'acme-org/api#42',
      repoFullName: 'acme-org/api',
      issueNumber: 42,
      state: 'open',
      syncError: null,
    });

    const commentRes = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/comments`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ body: 'Should stay local only' });
    expect(commentRes.status).toBe(201);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores bot-echo webhooks to prevent sync loops', async () => {
    await request(app).post(`/api/v1/issues/${ISSUE_ID}/links/github`)
      .set('Authorization', 'Bearer orb_test_key').send({ repoFullName: 'acme-org/api' }).expect(201);
    const { title, description } = state.issues[0];
    state.issues[0].title = 'Edited again before the echo arrived';
    const payload = {
      action: 'labeled',
      sender: { login: `${APP_SLUG}[bot]`, type: 'Bot' },
      installation: { id: 98765 },
      repository: { full_name: 'acme-org/api' },
      issue: { number: 42, title, body: description, state: 'open', labels: [] },
    };
    const { raw, sig } = signWebhook(payload);

    const res = await request(app)
      .post('/api/v1/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set('X-Hub-Signature-256', sig)
      .send(raw);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ handled: false, reason: 'bot_echo' });
    expect(state.issues).toMatchObject([{ title: 'Edited again before the echo arrived', statusCategory: 'started' }]);
  });

  it('pushes Orbital issue to GitHub on success and records retryable syncError on failure', async () => {
    // 1. Success path
    const okRes = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/links/github`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ repoFullName: 'acme-org/api' });

    expect(okRes.status).toBe(201);
    expect(okRes.body.data.link.issueNumber).toBe(42);
    expect(okRes.body.data.link.syncError).toBeNull();

    // 2. Failure path keeps Orbital issue & stores syncError
    state.links = [];
    fetchMock.mockImplementationOnce(async () =>
      new Response(JSON.stringify({ token: 'ghs_mock_token' }), { status: 201 })
    );
    fetchMock.mockImplementationOnce(async () => new Response('Bad Gateway', { status: 502 }));

    const failRes = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/links/github`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ repoFullName: 'acme-org/api' });

    expect(failRes.status).toBe(201);
    expect(state.issues).toHaveLength(1);
    expect(failRes.body.data.link.syncError).toContain('502');

    // 3. Retry succeeds and clears syncError
    const retryRes = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/links/github/retry`)
      .set('Authorization', 'Bearer orb_test_key');

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.link.issueNumber).toBe(42);
    expect(retryRes.body.data.link.syncError).toBeNull();
  });

  it('only changes managed status labels on imported issues, leaving custom labels intact', async () => {
    await deliverIssue('opened', { number: 42, title: 'Imported', state: 'open' }).expect(200);
    const calls = [];
    fetchMock.mockImplementation(async (url, options) => {
      if (url.endsWith('/access_tokens')) return Response.json({ token: 'token' });
      calls.push([options.method, new URL(url).pathname, options.body && JSON.parse(options.body)]);
      return Response.json({ labels: [{ name: 'bug' }, 'status:triage', { name: 'status:todo' }] });
    });
    await syncIssueUpdateToGithub({ issue: { ...state.issues[1], statusCategory: 'started' } });
    expect(calls).toEqual([
      ['PATCH', '/repos/acme-org/api/issues/42', { title: 'Imported', body: '', state: 'open' }],
      ['POST', '/repos/acme-org/api/issues/42/labels', { labels: ['status:in-progress'] }],
      ['DELETE', '/repos/acme-org/api/issues/42/labels/status%3Atodo', undefined],
    ]);
    expect(state.links[0].syncError).toBeNull();
  });

  it('moves an issue only on state changes and managed status labels', async () => {
    const gh = { number: 42, title: 'Imported', state: 'open' };
    await deliverIssue('opened', gh).expect(200);
    Object.assign(state.issues[1], { statusCategory: 'started', statusName: 'In review' });
    const at = (n) => new Date(Date.now() + n * 60000).toISOString();

    await deliverIssue('edited', { ...gh, title: 'Renamed', updated_at: at(1) }).expect(200);
    expect(state.issues[1]).toMatchObject({ title: 'Renamed', statusCategory: 'started', statusName: 'In review' });
    await deliverIssue('closed', {
      ...gh, title: 'Renamed', state: 'closed', state_reason: 'completed', updated_at: at(2),
    }).expect(200);
    expect(state.issues[1].statusCategory).toBe('completed');
  });

  it('refuses to push to a repository that is not two-way', async () => {
    state.installation.repoMappings['acme-org/api'].syncMode = 'inbound';
    const res = await request(app).post(`/api/v1/issues/${ISSUE_ID}/links/github`)
      .set('Authorization', 'Bearer orb_test_key').send({ repoFullName: 'acme-org/api' });
    expect([res.status, res.body.error.code]).toEqual([409, 'GITHUB_SYNC_DISABLED']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets another admin publish only through a mapping shared with all members', async () => {
    state.currentUser = state.users.find((user) => user.id === OWNER_ID);
    const push = () => request(app).post(`/api/v1/issues/${ISSUE_ID}/links/github`)
      .set('Authorization', 'Bearer orb_test_key').send({ repoFullName: 'ACME-org/API' });
    await push().expect(404);
    expect(fetchMock).not.toHaveBeenCalled();
    state.installation.settings = { ...state.installation.settings, publishPermission: 'all_members' };
    const res = await push().expect(201);
    expect(res.body.data.link.repoFullName).toBe('acme-org/api');
  });

  it('skips automatic edits and comments when a mapping has been removed', async () => {
    state.installation.repoMappings = {};
    state.links.push({
      id: 'link-1', workspaceId: WS_ID, issueId: ISSUE_ID, provider: 'github',
      type: 'issue', repoFullName: 'acme-org/api', issueNumber: 42,
    });
    const issue = state.issues[0];
    await syncIssueUpdateToGithub({ issue });
    await syncCommentToGithub({ issue, comment: { body: 'Internal note' }, authorName: 'Ada' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retries a failed close without creating a second GitHub issue', async () => {
    state.issues[0].statusCategory = 'completed';
    const methods = [];
    fetchMock.mockImplementation(async (url, options) => {
      if (url.endsWith('/access_tokens')) return Response.json({ token: 'token' });
      methods.push(options.method);
      if (options.method === 'POST') return Response.json({ number: 42, state: 'open' });
      expect(url).toMatch(/issues\/42$/);
      expect(state.links[0].issueNumber).toBe(42);
      expect(JSON.parse(options.body)).toMatchObject({ state: 'closed', state_reason: 'completed' });
      if (methods.length === 2) return new Response('Bad Gateway', { status: 502 });
      return Response.json({ number: 42, state: 'closed', labels: [{ name: 'status:done' }] });
    });
    const path = `/api/v1/issues/${ISSUE_ID}/links/github`;
    const failed = await request(app).post(path).set('Authorization', 'Bearer orb_test_key')
      .send({ repoFullName: 'acme-org/api' }).expect(201);
    expect(failed.body.data.link).toMatchObject({
      externalId: 'acme-org/api#42', issueNumber: 42, syncError: expect.stringContaining('502'),
    });
    const retried = await request(app).post(`${path}/retry`).set('Authorization', 'Bearer orb_test_key').expect(200);
    expect(retried.body.data.link).toMatchObject({ issueNumber: 42, state: 'closed', syncError: null });
    expect(methods).toEqual(['POST', 'PATCH', 'PATCH']);
    expect(state.links).toHaveLength(1);
  });

  it('imports subsequent pages even when all 100 first-page entries are pull requests', async () => {
    const pages = [];
    fetchMock.mockImplementation(async (url) => {
      if (url.endsWith('/access_tokens')) return Response.json({ token: 'token' });
      const params = new URL(url).searchParams;
      pages.push(params.get('page'));
      expect(params.get('state')).toBe('all');
      if (pages.length === 1) return Response.json(Array(100).fill({ pull_request: {} }));
      return Response.json([{ number: 123, title: 'Older issue', state: 'open' }]);
    });
    const res = await request(app).post(`/api/v1/workspaces/${WS_ID}/integrations/github/import`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ repoFullName: 'acme-org/api', includeClosed: true }).expect(200);
    expect(pages).toEqual(['1', '2']);
    expect(res.body.data).toMatchObject({ imported: 1, skipped: 0, total: 1 });
    expect(state.links[0].issueNumber).toBe(123);
  });

  it('formats outbound synced comments via POST /issues/:id/comments', async () => {
    state.currentUser = state.users[0]; // Ada Lovelace
    state.links.push({
      id: 'link-1',
      workspaceId: WS_ID,
      issueId: ISSUE_ID,
      provider: 'github',
      type: 'issue',
      externalId: 'acme-org/api#42',
      repoFullName: 'acme-org/api',
      issueNumber: 42,
      state: 'open',
      syncError: null,
    });

    const res = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/comments`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ body: 'Shipped the fix' });

    expect(res.status).toBe(201);
    const commentCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/issues/42/comments'));
    expect(commentCall).toBeTruthy();
    const sentBody = JSON.parse(commentCall[1].body);
    expect(sentBody.body).toBe('**Ada Lovelace** (via Orbital):\n\nShipped the fix');
  });

  it.each(['off', 'inbound', 'unmapped', 'failed delete'])('never closes GitHub on %s', async (mode) => {
    state.links.push({
      workspaceId: WS_ID, issueId: ISSUE_ID, provider: 'github', type: 'issue',
      repoFullName: 'acme-org/api', issueNumber: 42,
    });
    state.installation.settings.deleteBehavior = 'close_not_planned';
    if (mode === 'failed delete') prismaMock.issue.delete.mockRejectedValueOnce(new Error('delete failed'));
    else if (mode === 'unmapped') state.installation.repoMappings = {};
    else state.installation.repoMappings['acme-org/api'].syncMode = mode;
    const res = await request(app).delete(`/api/v1/issues/${ISSUE_ID}`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(res.status).toBe(mode === 'failed delete' ? 500 : 200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent GitHub comments and respects older metadata', async () => {
    state.links.push({
      id: 'link-1', workspaceId: WS_ID, issueId: ISSUE_ID, provider: 'github',
      type: 'issue', externalId: 'acme-org/api#42', metadata: { syncedCommentIds: ['7'] },
    });
    prismaMock.githubCommentReceipt.createMany
      .mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const deliver = (id) => {
      const { raw, sig } = signWebhook({
        action: 'created', sender: { login: 'adalovelace', type: 'User' },
        installation: { id: 98765 }, repository: { full_name: 'acme-org/api' },
        issue: { number: 42 }, comment: { id, user: { id: 1, login: 'renamed-ada' }, body: 'hello' },
      });
      return request(app).post('/api/v1/integrations/github/webhook')
        .set('Content-Type', 'application/json').set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', sig).send(raw).expect(200);
    };
    const responses = await Promise.all([deliver(8), deliver(8), deliver(7)]);
    expect(responses.filter((r) => r.body.data.handled)).toHaveLength(1);
    expect(prismaMock.githubCommentReceipt.createMany).toHaveBeenCalledTimes(2);
    expect(prismaMock.githubCommentReceipt.createMany).toHaveBeenCalledWith({
      data: [{ issueLinkId: 'link-1', githubCommentId: '8' }], skipDuplicates: true,
    });
    expect(prismaMock.comment.create).toHaveBeenCalledTimes(1);
  });

  it('respects deleteBehavior setting via DELETE /issues/:id (unlink vs close_not_planned)', async () => {
    state.links.push({
      id: 'link-1',
      workspaceId: WS_ID,
      issueId: ISSUE_ID,
      provider: 'github',
      type: 'issue',
      externalId: 'acme-org/api#42',
      repoFullName: 'acme-org/api',
      issueNumber: 42,
      state: 'open',
      syncError: null,
    });

    // unlink -> no GH PATCH
    state.installation.settings.deleteBehavior = 'unlink';
    const unlinkRes = await request(app)
      .delete(`/api/v1/issues/${ISSUE_ID}`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(unlinkRes.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();

    // close_not_planned -> PATCH closed/not_planned
    resetFixture();
    state.links.push({
      id: 'link-2',
      workspaceId: WS_ID,
      issueId: ISSUE_ID,
      provider: 'github',
      type: 'issue',
      externalId: 'acme-org/api#42',
      repoFullName: 'acme-org/api',
      issueNumber: 42,
      state: 'open',
      syncError: null,
    });
    state.installation.settings.deleteBehavior = 'close_not_planned';
    const closeRes = await request(app)
      .delete(`/api/v1/issues/${ISSUE_ID}`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(closeRes.status).toBe(200);
    const patchCall = fetchMock.mock.calls.find(([, opts]) => opts?.method === 'PATCH');
    expect(patchCall).toBeTruthy();
    expect(JSON.parse(patchCall[1].body)).toEqual({
      state: 'closed',
      state_reason: 'not_planned',
    });
  });

  it('rejects unverified profile linking and links only verified Supabase GitHub identity', async () => {
    state.currentUser = state.users[2]; // Alan Turing
    const unverifiedRes = await request(app)
      .post('/api/v1/integrations/github/profile')
      .set('Authorization', 'Bearer orb_test_key')
      .send({ githubId: 'gh-spoof', githubUsername: 'adalovelace' });

    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error.code).toBe('GITHUB_VERIFICATION_REQUIRED');

    supabaseMock.auth.getUser.mockResolvedValueOnce({
      data: {
        user: {
          id: state.currentUser.id,
          email: state.currentUser.email,
          identities: [
            {
              provider: 'github',
              id: 'gh-99',
              identity_data: {
                provider_id: 'gh-99',
                user_name: 'alanturing',
                avatar_url: 'https://avatars.githubusercontent.com/u/99',
              },
            },
          ],
        },
      },
      error: null,
    });

    const linkRes = await request(app)
      .post('/api/v1/integrations/github/profile')
      .set('Authorization', 'Bearer supabase-verified-jwt')
      .send({ githubId: 'gh-spoof', githubUsername: 'adalovelace' });

    expect(linkRes.status).toBe(200);
    expect(linkRes.body.data.user.githubUsername).toBe('alanturing');
    expect(linkRes.body.data.user.githubId).toBe('gh-99');

    const unlinkRes = await request(app)
      .delete('/api/v1/integrations/github/profile')
      .set('Authorization', 'Bearer orb_test_key');

    expect(unlinkRes.status).toBe(200);
    expect(unlinkRes.body.data.user.githubUsername).toBeNull();
  });

  it('enforces publishPermission admins on push and retry endpoints', async () => {
    state.currentUser = state.users[2]; // member
    state.links.push({
      id: 'link-err',
      workspaceId: WS_ID,
      issueId: ISSUE_ID,
      provider: 'github',
      type: 'issue',
      externalId: 'acme-org/api#pending:1',
      repoFullName: 'acme-org/api',
      issueNumber: null,
      state: 'pending',
      syncError: 'Bad Gateway',
    });

    const pushRes = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/links/github`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ repoFullName: 'acme-org/api' });
    expect(pushRes.status).toBe(403);

    const retryRes = await request(app)
      .post(`/api/v1/issues/${ISSUE_ID}/links/github/retry`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(retryRes.status).toBe(403);
  });

  it('enforces owner/admin role guard on PATCH /workspaces/:workspaceId/integrations/github', async () => {
    state.currentUser = state.users[2]; // member
    const memberRes = await request(app)
      .patch(`/api/v1/workspaces/${WS_ID}/integrations/github`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ settings: { publishPermission: 'all_members' } });

    expect(memberRes.status).toBe(403);

    state.currentUser = state.users[1]; // admin
    const adminRes = await request(app)
      .patch(`/api/v1/workspaces/${WS_ID}/integrations/github`)
      .set('Authorization', 'Bearer orb_test_key')
      .send({ settings: { publishPermission: 'all_members' } });

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.integration.settings.publishPermission).toBe('all_members');
  });

  it('builds install-url for admins, blocks members (403), and returns 503 when slug missing', async () => {
    state.currentUser = state.users[2]; // member
    const memberRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github/install-url`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(memberRes.status).toBe(403);

    state.currentUser = state.users[1]; // admin
    const adminRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github/install-url`)
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.url).toContain(`https://github.com/apps/${APP_SLUG}/installations/new?state=`);

    const prevSlug = process.env.GITHUB_APP_SLUG;
    delete process.env.GITHUB_APP_SLUG;
    try {
      const missingRes = await request(app)
        .get(`/api/v1/workspaces/${WS_ID}/integrations/github/install-url`)
        .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY);
      expect(missingRes.status).toBe(503);
      expect(missingRes.body.error?.code).toBe('GITHUB_NOT_CONFIGURED');
    } finally {
      process.env.GITHUB_APP_SLUG = prevSlug;
    }
  });

  it('handles GitHub install callback redirects (OAuth verification, invalid state, request, demoted)', async () => {
    const validState = signInstallState(
      { workspaceId: WS_ID, workspaceSlug: 'acme', userId: ADMIN_ID },
      env.SESSION_SECRET
    );

    process.env.GITHUB_CLIENT_ID = 'Iv1.testclientid';
    process.env.GITHUB_CLIENT_SECRET = 'test_client_secret';
    const before = structuredClone(state.installation);
    const okRes = await request(app)
      .get('/api/v1/integrations/github/callback')
      .query({ installation_id: '77777', state: validState });
    expect(okRes.status).toBe(302);
    expect(okRes.headers.location).toContain('https://github.com/login/oauth/authorize?');
    expect(state.installation).toEqual(before);
    expect(prismaMock.githubInstallation.upsert).not.toHaveBeenCalled();

    // 2. Invalid state
    const badStateRes = await request(app)
      .get('/api/v1/integrations/github/callback')
      .query({ installation_id: '55555', state: 'bad.state' });
    expect(badStateRes.status).toBe(302);
    expect(badStateRes.headers.location).toContain('github=error&reason=invalid_state');

    // 3. setup_action=request
    const reqRes = await request(app)
      .get('/api/v1/integrations/github/callback')
      .query({ state: validState, setup_action: 'request' });
    expect(reqRes.status).toBe(302);
    expect(reqRes.headers.location).toContain('github=error&reason=approval_required');

    // 4. Demoted user
    const memberState = signInstallState(
      { workspaceId: WS_ID, workspaceSlug: 'acme', userId: MEMBER_ID },
      env.SESSION_SECRET
    );
    const demotedRes = await request(app)
      .get('/api/v1/integrations/github/callback')
      .query({ installation_id: '55555', state: memberState });
    expect(demotedRes.status).toBe(302);
    expect(demotedRes.headers.location).toContain('github=error&reason=forbidden');

  });

  it.each([
    ['access_denied', 'oauth_cancelled'],
    ['redirect_uri_mismatch', 'oauth_redirect_mismatch'],
    ['unexpected', 'oauth_failed'],
    [undefined, 'oauth_failed'],
  ])('returns a workspace error for picker callback %s without connecting', async (error, reason) => {
    const state = signInstallState(
      { workspaceId: WS_ID, workspaceSlug: 'acme', userId: ADMIN_ID, mode: 'picker' },
      env.SESSION_SECRET
    );
    const response = await request(app).get('/api/v1/integrations/github/callback')
      .query({ state, error, installation_id: '12345', error_description: 'provider detail' });
    expect(response.status).toBe(302);
    const url = new URL(response.headers.location);
    expect(url.pathname).toBe('/acme/settings/integrations');
    expect(url.search).toBe('?github=error&reason=' + reason);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a redirect mismatch during the OAuth code exchange', async () => {
    process.env.GITHUB_CLIENT_ID = 'Iv1.testclientid';
    process.env.GITHUB_CLIENT_SECRET = 'test_client_secret';
    const state = signInstallState(
      { workspaceId: WS_ID, workspaceSlug: 'acme', userId: ADMIN_ID, mode: 'picker' },
      env.SESSION_SECRET
    );
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'redirect_uri_mismatch' })));
    const response = await request(app).get('/api/v1/integrations/github/callback')
      .query({ state, code: 'test' });
    expect(response.headers.location).toContain('/acme/settings/integrations?github=error&reason=oauth_redirect_mismatch');
  });

  it('supports OAuth picker URL, callback, available-installations, and verified connect across workspaces', async () => {
    process.env.GITHUB_CLIENT_ID = 'Iv1.testclientid';
    process.env.GITHUB_CLIENT_SECRET = 'test_client_secret';

    const urlRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github/oauth-url`)
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY);
    expect(urlRes.status).toBe(200);
    expect(urlRes.body.data.url).toContain('github.com/login/oauth/authorize');

    const oauthUrl = new URL(urlRes.body.data.url);
    const pickerState = oauthUrl.searchParams.get('state');

    fetchMock.mockImplementation(async (url) => {
      const target = String(url);
      if (target.includes('/login/oauth/access_token')) {
        return new Response(JSON.stringify({ access_token: 'ghu_mock_token' }), { status: 200 });
      }
      if (target.endsWith('/user')) {
        return new Response(JSON.stringify({ id: 4242, login: 'acme-org' }), { status: 200 });
      }
      if (target.includes('/user/installations')) {
        return new Response(
          JSON.stringify({
            installations: [
              { id: 55555, account: { login: 'pinout-org', type: 'Organization', avatar_url: null } },
              { id: 98765, account: { login: 'acme-org', type: 'User', avatar_url: null } },
              { id: 197402750, account: { login: 'LostRunes', type: 'User', avatar_url: null } },
            ],
          }),
          { status: 200 }
        );
      }
      if (target.includes('/user/memberships/orgs/pinout-org')) {
        return new Response(JSON.stringify({ state: 'active', role: 'admin' }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });

    const cbRes = await request(app)
      .get('/api/v1/integrations/github/callback')
      .query({ code: 'oauth_code_123', state: pickerState });
    expect(cbRes.status).toBe(302);
    const cbUrl = new URL(cbRes.headers.location);
    expect(cbUrl.searchParams.get('github')).toBe('pick');
    expect(cbUrl.searchParams.has('picker')).toBe(false);
    const pickerToken = new URLSearchParams(cbUrl.hash.slice(1)).get('picker');
    expect(pickerToken).toBeTruthy();

    // The link alone is useless in any other browser.
    for (const key of [undefined, 'x'.repeat(64)]) {
      const stolen = request(app).post(`/api/v1/workspaces/${WS_ID}/integrations/github/connect-verified`)
        .set('Authorization', 'Bearer orb_test_key').send({ picker: pickerToken, installationId: '55555' });
      if (key) stolen.set('X-Github-Browser-Key', key);
      expect((await stolen).status).toBe(key ? 401 : 400);
    }

    const availRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github/available-installations`)
      .set('Authorization', 'Bearer orb_test_key')
      .set('X-Github-Browser-Key', BROWSER_KEY).set('X-Github-Picker', pickerToken);
    expect(availRes.status).toBe(200);
    expect(availRes.body.data.installations.map((i) => i.accountLogin)).toEqual([
      'acme-org',
      'pinout-org',
    ]);

    // Reject linking an installationId not present in the verified picker token
    const badRes = await request(app)
      .post(`/api/v1/workspaces/${WS_ID}/integrations/github/connect-verified`)
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY)
      .send({ picker: pickerToken, installationId: '999999' });
    expect(badRes.status).toBe(403);

    // Connect a verified installation
    const okRes = await request(app)
      .post(`/api/v1/workspaces/${WS_ID}/integrations/github/connect-verified`)
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY)
      .send({ picker: pickerToken, installationId: '55555' });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.integration).toMatchObject({
      accountLogin: 'pinout-org', ownerGithubId: '4242', needsReconnect: false,
    });
  });

  it('fans out webhooks only to workspaces that mapped the repository', async () => {
    const OTHER_WS = '55555555-5555-4555-8555-555555555555';
    state.installations = [
      { ...state.installation, workspaceId: WS_ID, repoMappings: { 'acme-org/api': { teamId: TEAM_ID, syncMode: 'two_way' } } },
      { ...state.installation, id: 'inst-other', workspaceId: OTHER_WS, repoMappings: { 'acme-org/other': { teamId: TEAM_ID, syncMode: 'two_way' } } },
    ];
    state.links = [
      {
        id: 'link-shared-1',
        workspaceId: WS_ID,
        issueId: ISSUE_ID,
        provider: 'github',
        type: 'issue',
        externalId: 'acme-org/api#42',
        repoFullName: 'acme-org/api',
        issueNumber: 42,
        title: 'Initial',
        state: 'open',
        contentHash: 'old_hash',
        metadata: {},
      },
    ];
    const payload = {
      action: 'edited',
      sender: { login: 'octocat', type: 'User' },
      installation: { id: 98765 },
      repository: { full_name: 'acme-org/api' },
      issue: { number: 42, title: 'Updated via webhook', body: 'hi', state: 'open' },
    };
    const { raw, sig } = signWebhook(payload);
    try {
      const res = await request(app)
        .post('/api/v1/integrations/github/webhook')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', sig)
        .send(raw);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ handled: true, action: 'updated', externalId: 'acme-org/api#42' });
    } finally {
      state.installations = null;
    }
  });

  it.each(['removed', 'demoted'])('releases only the %s admin?s connections in this workspace', async change => {
    const otherWorkspace = { ...state.installation, workspaceId: 'other' };
    const otherAccount = { ...state.installation, connectedById: OWNER_ID };
    state.installations = [state.installation, otherWorkspace, otherAccount];
    const args = { workspaceId: WS_ID, membershipId: 'm-2', actorRole: 'owner' };
    if (change === 'removed') await removeMemberFromWorkspace(args);
    else await updateMemberRole({ ...args, role: 'member' });
    expect(state.installation.connectedById).toBeNull();
    expect(otherWorkspace.connectedById).toBe(ADMIN_ID);
    expect(otherAccount.connectedById).toBe(OWNER_ID);
    expect(state.installation.repoMappings['acme-org/api']).toBeDefined();
  });

  it.each(['removed', 'demoted', 'unclaimed', 'unmapped'])('pauses both sync directions when %s', async change => {
    await deliverIssue('opened', { number: 81, title: 'Original', state: 'open' }).expect(200);
    if (change === 'removed') state.memberships = state.memberships.filter(m => m.userId !== ADMIN_ID);
    if (change === 'demoted') state.memberships[1].role = 'member';
    if (change === 'unclaimed') state.installation.connectedById = null;
    if (change === 'unmapped') state.installation.repoMappings = {};
    await deliverIssue('edited', { number: 81, title: 'Changed', state: 'open' }).expect(200);
    await deliverIssue('opened', { number: 82, title: 'New', state: 'open' }).expect(200);
    expect(state.issues).toHaveLength(2);
    expect(state.issues[1].title).toBe('Original');
    const issue = { ...state.issues[1], title: 'Local change' };
    await syncIssueUpdateToGithub({ issue });
    await syncCommentToGithub({ issue, comment: { body: 'Internal note' }, authorName: 'Ada' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['removed', 'demoted'])('allows verified recovery of a stale %s owner without losing mappings', async change => {
    if (change === 'removed') state.memberships = state.memberships.filter(m => m.userId !== ADMIN_ID);
    else state.memberships[1].role = 'member';
    state.currentUser = state.users[0];
    const base = '/api/v1/workspaces/' + WS_ID + '/integrations/github';
    const installations = [{ installationId: '98765', accountLogin: 'acme-org' }];
    const picker = signPicker({ workspaceId: WS_ID, userId: OWNER_ID, installations });
    const options = await request(app).get(base + '/available-installations')
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY)
      .set('X-Github-Picker', picker).expect(200);
    expect(options.body.data.installations).toEqual(installations);
    await request(app).post(base + '/connect-verified').set('Authorization', 'Bearer orb_test_key')
      .set('X-Github-Browser-Key', BROWSER_KEY).send({ picker, installationId: '98765' }).expect(201);
    expect(state.installation.connectedById).toBe(OWNER_ID);
    expect(state.installation.repoMappings['acme-org/api'].teamId).toBe(TEAM_ID);
    await deliverIssue('opened', { number: 84, title: 'Resumed', state: 'open' }).expect(200);
    expect(state.issues[1].title).toBe('Resumed');
  });

  it('never auto-imports new issues from unmapped or unclaimed repositories', async () => {
    const mapping = state.installation.repoMappings;
    state.installation.repoMappings = {};
    await deliverIssue('opened', { number: 80, title: 'Unmapped', state: 'open' }).expect(200);
    state.installation.repoMappings = mapping;
    state.installation.connectedById = null;
    await deliverIssue('opened', { number: 81, title: 'Unclaimed', state: 'open' }).expect(200);
    expect(state.links).toHaveLength(0);
    expect(state.issues).toHaveLength(1);
  });

  it('isolates two admins in one workspace across configuration, repo access, imports and writes', async () => {
    const base = '/api/v1/workspaces/' + WS_ID + '/integrations/github';
    const call = (method, path = '') => request(app)[method](base + path)
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY);
    const other = { ...state.installation, id: 'second', connectedById: OWNER_ID,
      accountLogin: 'private-org', installationId: '333',
      repoMappings: { 'private-org/private': { teamId: TEAM_ID } } };
    const original = structuredClone(other);
    state.installation.repoMappings['private-org/old'] = { teamId: TEAM_ID };
    state.installations = [state.installation, other];
    const cfg = await call('get').expect(200);
    expect(cfg.body.data.integrations.map(row => row.installationId)).toEqual(['98765']);
    expect(JSON.stringify(cfg.body)).not.toContain('private-org');
    await call('post', '/import').send({ repoFullName: 'acme-org/unmapped', teamId: TEAM_ID }).expect(400);
    await call('post', '/connect').send({ installationId: '333', accountLogin: 'private-org' }).expect(403);
    await call('post', '/import').send({ repoFullName: 'private-org/private', teamId: TEAM_ID }).expect(404);
    await call('patch').send({ installationId: '333', repoMappings: {} }).expect(404);
    await call('patch').send({ installationId: '98765', repoMappingPatch: {
      repoFullName: 'private-org/private', mapping: { teamId: TEAM_ID },
    } }).expect(400);
    await call('delete', '?installationId=333').expect(404);
    const picker = signPicker({ workspaceId: WS_ID, userId: ADMIN_ID,
      installations: [{ installationId: '333', accountLogin: 'private-org' }] });
    const options = await call('get', '/available-installations').set('X-Github-Picker', picker).expect(200);
    expect(options.body.data.installations).toEqual([]);
    await call('post', '/connect-verified').send({ picker, installationId: '333' }).expect(409);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockImplementation(async url => {
      if (String(url).includes('/access_tokens')) return Response.json({ token: 'test' });
      return Response.json({ repositories: [{ full_name: 'acme-org/api', name: 'api' }] });
    });
    const repos = await call('get', '/repos').expect(200);
    expect(repos.body.data.repos.map(repo => repo.fullName)).toEqual(['acme-org/api']);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/333/'))).toBe(false);
    await call('patch').send({ settings: { publishDefault: 'opt_out' } }).expect(200);
    await call('delete').expect(200);
    expect(state.installations).toEqual([original]);
    state.currentUser = state.users[0];
    const own = await call('get').expect(200);
    expect(own.body.data.integrations.map(row => row.installationId)).toEqual(['333']);
    await call('post', '/import').send({ repoFullName: 'acme-org/api' }).expect(404);
  });

  it('hides legacy connections until verified, preserving existing mappings', async () => {
    const base = '/api/v1/workspaces/' + WS_ID + '/integrations/github';
    state.installation.connectedById = null;
    const before = structuredClone(state.installation.repoMappings);
    const cfg = await request(app).get(base).set('Authorization', 'Bearer orb_test_key').expect(200);
    expect(cfg.body.data).toEqual({ integration: null, integrations: [] });
    await request(app).get(base + '/repos').set('Authorization', 'Bearer orb_test_key').expect(404);
    const picker = signPicker({ workspaceId: WS_ID, userId: ADMIN_ID,
      installations: [{ installationId: '98765', accountLogin: 'acme-org' }] });
    const connect = () => request(app).post(base + '/connect-verified')
      .set('Authorization', 'Bearer orb_test_key').set('X-Github-Browser-Key', BROWSER_KEY)
      .send({ picker, installationId: '98765' });
    state.currentUser = state.users[0];
    await connect().expect(401);
    state.currentUser = state.users[1];
    await connect().expect(201);
    expect(state.installation.connectedById).toBe(ADMIN_ID);
    expect(state.installation.repoMappings).toEqual(before);
  });

  it('lists installation repos and returns 404 when workspace is disconnected', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).includes('/access_tokens')) {
        return new Response(JSON.stringify({ token: 'ghs_mock_token' }), { status: 201 });
      }
      if (String(url).includes('/installation/repositories')) {
        return new Response(
          JSON.stringify({
            repositories: [
              { full_name: 'acme-org/api', name: 'api', private: true, default_branch: 'main' },
              { full_name: 'acme-org/web', name: 'web', private: false, default_branch: 'main' },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 200 });
    });

    const reposRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github/repos`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(reposRes.status).toBe(200);
    expect(reposRes.body.data.repos).toEqual([
      {
        fullName: 'acme-org/api',
        name: 'api',
        private: true,
        defaultBranch: 'main',
        installationId: state.installation.installationId,
        accountLogin: state.installation.accountLogin,
      },
      {
        fullName: 'acme-org/web',
        name: 'web',
        private: false,
        defaultBranch: 'main',
        installationId: state.installation.installationId,
        accountLogin: state.installation.accountLogin,
      },
    ]);

    state.installation = null;
    const discRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github/repos`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(discRes.status).toBe(404);
    expect(discRes.body.error?.code).toBe('GITHUB_NOT_CONNECTED');
  });

  it('supports multiple installations per workspace with merged repoMappings, per-repo routing, and single disconnect', async () => {
    state.installations = [
      {
        id: 'inst-row-1',
        workspaceId: WS_ID,
        connectedById: ADMIN_ID,
        ownerVerifiedAt: new Date(),
        installationId: '10001',
        accountLogin: 'beta-org',
        defaultTeamId: TEAM_ID,
        repoMappings: {
          'beta-org/api': { teamId: TEAM_ID, syncMode: 'two_way', statusLabels: true },
        },
        settings: { publishPermission: 'admins', publishDefault: 'opt_in', deleteBehavior: 'unlink' },
      },
      {
        id: 'inst-row-2',
        workspaceId: WS_ID,
        connectedById: ADMIN_ID,
        ownerVerifiedAt: new Date(),
        installationId: '10002',
        accountLogin: 'Alpha-Org',
        defaultTeamId: TEAM_ID,
        repoMappings: {
          'Alpha-Org/web': { teamId: TEAM_ID, syncMode: 'two_way', statusLabels: true },
        },
        settings: { publishPermission: 'admins', publishDefault: 'opt_in', deleteBehavior: 'unlink' },
      },
    ];

    try {
      const cfgRes = await request(app)
        .get(`/api/v1/workspaces/${WS_ID}/integrations/github`)
        .set('Authorization', 'Bearer orb_test_key');

      expect(cfgRes.status).toBe(200);
      expect(cfgRes.body.data.integrations.map((i) => i.accountLogin)).toEqual([
        'Alpha-Org',
        'beta-org',
      ]);
      expect(cfgRes.body.data.integration.repoMappings).toHaveProperty('Alpha-Org/web');
      expect(cfgRes.body.data.integration.repoMappings).toHaveProperty('beta-org/api');

      const patchRes = await request(app)
        .patch(`/api/v1/workspaces/${WS_ID}/integrations/github`)
        .set('Authorization', 'Bearer orb_test_key')
        .send({
          installationId: '10001',
          repoMappings: {
            'beta-org/api': { teamId: TEAM_ID, syncMode: 'inbound', statusLabels: false },
          },
        });
      expect(patchRes.status).toBe(200);
      expect(state.installations[0].repoMappings['beta-org/api'].syncMode).toBe('inbound');
      expect(state.installations[1].repoMappings['Alpha-Org/web'].syncMode).toBe('two_way');

      const delRes = await request(app)
        .delete(`/api/v1/workspaces/${WS_ID}/integrations/github?installationId=10002`)
        .set('Authorization', 'Bearer orb_test_key');
      expect(delRes.status).toBe(200);
      expect(state.installations).toHaveLength(1);
      expect(state.installations[0].installationId).toBe('10001');
    } finally {
      delete state.installations;
    }
  });

  it('syncs settings across all installations, supports atomic repoMappingPatch, rejects unmatched repo, and surfaces partial repo errors', async () => {
    state.installations = [
      {
        id: 'inst-row-1',
        workspaceId: WS_ID,
        connectedById: ADMIN_ID,
        ownerVerifiedAt: new Date(),
        installationId: '20001',
        accountLogin: 'alpha-org',
        defaultTeamId: TEAM_ID,
        repoMappings: {
          'alpha-org/api': { teamId: TEAM_ID, syncMode: 'two_way', statusLabels: true },
        },
        settings: { publishPermission: 'admins', publishDefault: 'opt_in', deleteBehavior: 'unlink' },
      },
      {
        id: 'inst-row-2',
        workspaceId: WS_ID,
        connectedById: ADMIN_ID,
        ownerVerifiedAt: new Date(),
        installationId: '20002',
        accountLogin: 'beta-org',
        defaultTeamId: TEAM_ID,
        repoMappings: {},
        settings: { publishPermission: 'admins', publishDefault: 'opt_in', deleteBehavior: 'unlink' },
      },
    ];

    try {
      // #1 Policy sync without installationId updates ALL installations
      const settingsRes = await request(app)
        .patch(`/api/v1/workspaces/${WS_ID}/integrations/github`)
        .set('Authorization', 'Bearer orb_test_key')
        .send({ settings: { publishPermission: 'all_members', deleteBehavior: 'close_not_planned' } });
      expect(settingsRes.status).toBe(200);
      expect(state.installations[0].settings.publishPermission).toBe('all_members');
      expect(state.installations[1].settings.publishPermission).toBe('all_members');
      expect(state.installations[1].settings.deleteBehavior).toBe('close_not_planned');

      // #3 Atomic repoMappingPatch set + delete without overwriting sibling keys
      const patchSet = await request(app)
        .patch(`/api/v1/workspaces/${WS_ID}/integrations/github`)
        .set('Authorization', 'Bearer orb_test_key')
        .send({
          installationId: '20001',
          repoMappingPatch: {
            repoFullName: 'alpha-org/web',
            mapping: { teamId: TEAM_ID, syncMode: 'inbound', statusLabels: false },
          },
        });
      expect(patchSet.status).toBe(200);
      expect(state.installations[0].repoMappings).toHaveProperty('alpha-org/api');
      expect(state.installations[0].repoMappings['alpha-org/web'].syncMode).toBe('inbound');

      const patchDel = await request(app)
        .patch(`/api/v1/workspaces/${WS_ID}/integrations/github`)
        .set('Authorization', 'Bearer orb_test_key')
        .send({
          installationId: '20001',
          repoMappingPatch: { repoFullName: 'alpha-org/web', mapping: null },
        });
      expect(patchDel.status).toBe(200);
      expect(state.installations[0].repoMappings).toHaveProperty('alpha-org/api');
      expect(state.installations[0].repoMappings).not.toHaveProperty('alpha-org/web');

      // #2 No wrong-token fallback for unmatched repo owner
      const pushUnknown = await request(app)
        .post(`/api/v1/issues/${ISSUE_ID}/links/github`)
        .set('Authorization', 'Bearer orb_test_key')
        .send({ repoFullName: 'stranger-org/secret' });
      expect(pushUnknown.status).toBe(404);
      expect(pushUnknown.body.error?.code).toBe('GITHUB_NOT_CONNECTED');
      expect(pushUnknown.body.error?.message).toContain('stranger-org/secret');

      // #4 Partial repo-fetch error surfaced in errors[]
      fetchMock.mockImplementation(async (url) => {
        if (String(url).includes('/20001/access_tokens')) {
          return new Response(JSON.stringify({ token: 'ghs_alpha' }), { status: 201 });
        }
        if (String(url).includes('/20002/access_tokens')) {
          return new Response('suspended', { status: 403 });
        }
        if (String(url).includes('/installation/repositories')) {
          return new Response(
            JSON.stringify({
              repositories: [
                { full_name: 'alpha-org/api', name: 'api', private: true, default_branch: 'main' },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response('{}', { status: 200 });
      });

      const reposRes = await request(app)
        .get(`/api/v1/workspaces/${WS_ID}/integrations/github/repos`)
        .set('Authorization', 'Bearer orb_test_key');
      expect(reposRes.status).toBe(200);
      expect(reposRes.body.data.repos.map((r) => r.fullName)).toEqual(['alpha-org/api']);
      expect(reposRes.body.data.errors).toHaveLength(1);
      expect(reposRes.body.data.errors[0]).toMatchObject({
        installationId: '20002',
        accountLogin: 'beta-org',
      });
    } finally {
      delete state.installations;
    }
  });

  it('returns sanitized repoMappings to non-admin members only when publishPermission is all_members', async () => {
    const member = state.users.find((u) => u.id === MEMBER_ID);
    state.currentUser = member;

    // Default admins-only policy stays hidden from members
    const hiddenRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(hiddenRes.status).toBe(200);
    expect(hiddenRes.body.data).toEqual({ integration: null, integrations: [] });

    // Switching to all_members exposes only sanitized publish metadata
    state.installation.settings = {
      ...state.installation.settings,
      publishPermission: 'all_members',
    };
    const visibleRes = await request(app)
      .get(`/api/v1/workspaces/${WS_ID}/integrations/github`)
      .set('Authorization', 'Bearer orb_test_key');
    expect(visibleRes.status).toBe(200);
    expect(visibleRes.body.data.integrations).toEqual([]);
    expect(visibleRes.body.data.integration.installationId).toBeUndefined();
    expect(visibleRes.body.data.integration.connectedById).toBeUndefined();
    expect(visibleRes.body.data.integration.settings.publishPermission).toBe('all_members');
    expect(visibleRes.body.data.integration.repoMappings['acme-org/api']).toBeDefined();
  });
});
