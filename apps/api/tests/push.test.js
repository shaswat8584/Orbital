import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  PUSH_ELIGIBLE_TYPES,
  isValidExpoPushToken,
  isValidPlatform,
  registerPushToken,
  unregisterPushToken,
  sendPushForNotification,
} from '../src/modules/notifications/push.service.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_ID = '33333333-3333-4333-8333-333333333333';
const TEAM_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_TEAM_ID = '55555555-5555-4555-8555-555555555555';
const ISSUE_ID = '66666666-6666-4666-8666-666666666666';
const COMMENT_ID = '77777777-7777-4777-8777-777777777777';
const NOTIF_ID = '88888888-8888-4888-8888-888888888888';

const TOKEN_1 = 'ExpoPushToken[abc12345_XYZ-99]';
const TOKEN_2 = 'ExponentPushToken[def67890_ABC-11]';

function createInMemoryPushDb({
  issues = [],
  comments = [],
  workspaceMemberships = [],
  teamMemberships = [],
  pushTokens = [],
} = {}) {
  const tokens = pushTokens.map((t) => ({ ...t }));
  let seq = 1;

  const db = {
    _tokens: tokens,
    pushToken: {
      upsert: vi.fn(async ({ where, create, update }) => {
        const idx = tokens.findIndex((t) => t.token === where.token);
        const now = new Date(1700000000000 + seq * 1000);
        seq += 1;
        if (idx >= 0) {
          tokens[idx] = { ...tokens[idx], ...update, updatedAt: now };
          return tokens[idx];
        }
        const row = {
          id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
          ...create,
          createdAt: now,
          updatedAt: now,
        };
        tokens.push(row);
        return row;
      }),
      findMany: vi.fn(async ({ where }) => {
        return tokens
          .filter((t) => {
            if (where?.userId && t.userId !== where.userId) return false;
            if (where?.id?.in && !where.id.in.includes(t.id)) return false;
            return true;
          })
          .map((t) => ({
            id: t.id,
            userId: t.userId,
            token: t.token,
            updatedAt: t.updatedAt,
          }));
      }),
      deleteMany: vi.fn(async ({ where }) => {
        const before = tokens.length;
        for (let i = tokens.length - 1; i >= 0; i -= 1) {
          const t = tokens[i];
          const matchesId = where.id === undefined || t.id === where.id;
          const matchesUser = where.userId === undefined || t.userId === where.userId;
          const matchesToken = where.token === undefined || t.token === where.token;
          const matchesUpdatedAt =
            where.updatedAt === undefined ||
            (t.updatedAt instanceof Date && where.updatedAt instanceof Date
              ? t.updatedAt.getTime() === where.updatedAt.getTime()
              : t.updatedAt === where.updatedAt);
          if (matchesId && matchesUser && matchesToken && matchesUpdatedAt) {
            tokens.splice(i, 1);
          }
        }
        return { count: before - tokens.length };
      }),
    },
    issue: {
      findUnique: vi.fn(async ({ where }) => issues.find((i) => i.id === where.id) || null),
    },
    comment: {
      findUnique: vi.fn(async ({ where }) => comments.find((c) => c.id === where.id) || null),
    },
    workspaceMembership: {
      findUnique: vi.fn(async ({ where }) => {
        const key = where.workspaceId_userId;
        return (
          workspaceMemberships.find(
            (m) => m.workspaceId === key.workspaceId && m.userId === key.userId
          ) || null
        );
      }),
    },
    teamMembership: {
      findMany: vi.fn(async ({ where }) => {
        return teamMemberships
          .filter((m) => m.userId === where.userId && m.workspaceId === where.team.workspaceId)
          .map((m) => ({ teamId: m.teamId }));
      }),
    },
  };

  return db;
}

describe('push.service validation', () => {
  it('accepts valid Expo and Exponent push tokens', () => {
    expect(isValidExpoPushToken(TOKEN_1)).toBe(true);
    expect(isValidExpoPushToken(TOKEN_2)).toBe(true);
    expect(isValidExpoPushToken(`  ${TOKEN_1}  `)).toBe(true);
  });

  it('rejects malformed, oversized, non-string, and injection tokens', () => {
    expect(isValidExpoPushToken('')).toBe(false);
    expect(isValidExpoPushToken(null)).toBe(false);
    expect(isValidExpoPushToken(12345)).toBe(false);
    expect(isValidExpoPushToken('ExpoPushToken[short]')).toBe(false);
    expect(isValidExpoPushToken(`ExpoPushToken[${'a'.repeat(129)}]`)).toBe(false);
    expect(isValidExpoPushToken('ExpoPushToken[abc12345;DROP TABLE]')).toBe(false);
    expect(isValidExpoPushToken('FakePushToken[abc12345]')).toBe(false);
    expect(isValidExpoPushToken(`${TOKEN_1}\nextra`)).toBe(false);
  });

  it('accepts only ios and android platforms', () => {
    expect(isValidPlatform('ios')).toBe(true);
    expect(isValidPlatform('android')).toBe(true);
    expect(isValidPlatform('web')).toBe(false);
    expect(isValidPlatform('IOS')).toBe(false);
    expect(isValidPlatform('')).toBe(false);
    expect(isValidPlatform(undefined)).toBe(false);
  });

  it('exports the expected push-eligible notification types', () => {
    expect([...PUSH_ELIGIBLE_TYPES]).toEqual(['issue.assigned', 'comment.created']);
  });
});

describe('registerPushToken / unregisterPushToken', () => {
  it('transfers device token ownership from user A to user B via upsert', async () => {
    const db = createInMemoryPushDb();

    const first = await registerPushToken(
      { userId: USER_A, token: `  ${TOKEN_1}  `, platform: 'ios' },
      db
    );
    expect(first).toEqual({ registered: true, platform: 'ios' });
    expect(db._tokens).toHaveLength(1);
    expect(db._tokens[0].userId).toBe(USER_A);
    expect(db._tokens[0].token).toBe(TOKEN_1);

    const second = await registerPushToken(
      { userId: USER_B, token: TOKEN_1, platform: 'android' },
      db
    );
    expect(second).toEqual({ registered: true, platform: 'android' });
    expect(db._tokens).toHaveLength(1);
    expect(db._tokens[0].userId).toBe(USER_B);
    expect(db._tokens[0].platform).toBe('android');
  });

  it('rejects invalid token or platform with 400 VALIDATION_ERROR', async () => {
    const db = createInMemoryPushDb();
    await expect(
      registerPushToken({ userId: USER_A, token: 'bad', platform: 'ios' }, db)
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
    await expect(
      registerPushToken({ userId: USER_A, token: TOKEN_1, platform: 'desktop' }, db)
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
    await expect(
      unregisterPushToken({ userId: USER_A, token: 'bad' }, db)
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
  });

  it('scopes DELETE to userId so delayed logout from A cannot remove B registration', async () => {
    const db = createInMemoryPushDb({
      pushTokens: [
        { id: 'reg-1', userId: USER_B, token: TOKEN_1, platform: 'ios', updatedAt: new Date(1000) },
      ],
    });

    await unregisterPushToken({ userId: USER_A, token: TOKEN_1 }, db);
    expect(db.pushToken.deleteMany).toHaveBeenCalledWith({
      where: { token: TOKEN_1, userId: USER_A },
    });
    expect(db._tokens).toHaveLength(1);
    expect(db._tokens[0].userId).toBe(USER_B);

    await unregisterPushToken({ userId: USER_B, token: TOKEN_1 }, db);
    expect(db._tokens).toHaveLength(0);
  });
});

describe('sendPushForNotification', () => {
  const baseIssue = { id: ISSUE_ID, workspaceId: WORKSPACE_ID, teamId: TEAM_ID };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends redacted payload with fixed copy and opaque UUIDs only', async () => {
    const t1 = new Date('2026-12-30T10:00:00.000Z');
    const db = createInMemoryPushDb({
      issues: [baseIssue],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens: [{ id: 'reg-1', userId: USER_A, token: TOKEN_1, updatedAt: t1 }],
    });
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ status: 'ok', id: 'receipt-1' }] }),
    });
    const schedule = vi.fn();

    const result = await sendPushForNotification(
      {
        id: NOTIF_ID,
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        type: 'issue.assigned',
        resourceId: ISSUE_ID,
        title: 'Secret Issue Title',
        body: 'Confidential body with user@example.com',
      },
      { db, fetchImpl, schedule }
    );

    expect(result).toEqual({ sent: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const sentBody = JSON.parse(options.body);
    expect(sentBody).toEqual([
      {
        to: TOKEN_1,
        title: 'Orbital',
        body: 'New assignment in Orbital',
        sound: 'default',
        data: {
          notificationId: NOTIF_ID,
          issueId: ISSUE_ID,
          workspaceId: WORKSPACE_ID,
        },
      },
    ]);
    expect(options.body).not.toContain('Secret Issue Title');
    expect(options.body).not.toContain('Confidential body');
    expect(options.body).not.toContain('user@example.com');
  });

  it('resolves comment.created resourceId to parent issue and sends comment copy', async () => {
    const db = createInMemoryPushDb({
      comments: [{ id: COMMENT_ID, deletedAt: null, issue: baseIssue }],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'admin' }],
      pushTokens: [{ id: 'reg-1', userId: USER_A, token: TOKEN_2, updatedAt: new Date(1000) }],
    });
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ status: 'ok', id: 'receipt-c1' }] }),
    });

    const result = await sendPushForNotification(
      {
        id: NOTIF_ID,
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        type: 'comment.created',
        resourceId: COMMENT_ID,
      },
      { db, fetchImpl, schedule: vi.fn() }
    );

    expect(result).toEqual({ sent: 1 });
    const sentBody = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(sentBody[0].body).toBe('New comment in Orbital');
    expect(sentBody[0].data.issueId).toBe(ISSUE_ID);
  });

  it('suppresses push for non-eligible types', async () => {
    const db = createInMemoryPushDb();
    const fetchImpl = vi.fn();

    const result = await sendPushForNotification(
      {
        id: NOTIF_ID,
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        type: 'issue.status_changed',
        resourceId: ISSUE_ID,
      },
      { db, fetchImpl }
    );

    expect(result).toEqual({ sent: 0 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('suppresses push when issue is deleted or recipient lost team visibility', async () => {
    const fetchImpl = vi.fn();
    const deletedIssueDb = createInMemoryPushDb({
      issues: [],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens: [{ id: 'reg-1', userId: USER_A, token: TOKEN_1, updatedAt: new Date(1000) }],
    });

    expect(
      await sendPushForNotification(
        {
          id: NOTIF_ID,
          workspaceId: WORKSPACE_ID,
          userId: USER_A,
          type: 'issue.assigned',
          resourceId: ISSUE_ID,
        },
        { db: deletedIssueDb, fetchImpl }
      )
    ).toEqual({ sent: 0 });

    const lostAccessDb = createInMemoryPushDb({
      issues: [{ id: ISSUE_ID, workspaceId: WORKSPACE_ID, teamId: OTHER_TEAM_ID }],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens: [{ id: 'reg-1', userId: USER_A, token: TOKEN_1, updatedAt: new Date(1000) }],
    });

    expect(
      await sendPushForNotification(
        {
          id: NOTIF_ID,
          workspaceId: WORKSPACE_ID,
          userId: USER_A,
          type: 'issue.assigned',
          resourceId: ISSUE_ID,
        },
        { db: lostAccessDb, fetchImpl }
      )
    ).toEqual({ sent: 0 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('deletes only the matching snapshot on DeviceNotRegistered receipt', async () => {
    const oldUpdatedAt = new Date('2026-12-30T10:00:00.000Z');
    const newUpdatedAt = new Date('2026-12-30T10:05:00.000Z');
    const db = createInMemoryPushDb({
      issues: [baseIssue],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens: [
        { id: 'reg-stale', userId: USER_A, token: TOKEN_1, updatedAt: oldUpdatedAt },
        { id: 'reg-reassigned', userId: USER_A, token: TOKEN_2, updatedAt: oldUpdatedAt },
      ],
    });

    let scheduledFn = null;
    const schedule = vi.fn((fn) => {
      scheduledFn = fn;
      return { unref: vi.fn() };
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { status: 'ok', id: 'receipt-stale' },
            { status: 'ok', id: 'receipt-reassigned' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            'receipt-stale': { status: 'error', details: { error: 'DeviceNotRegistered' } },
            'receipt-reassigned': { status: 'error', details: { error: 'DeviceNotRegistered' } },
          },
        }),
      });

    const result = await sendPushForNotification(
      {
        id: NOTIF_ID,
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        type: 'issue.assigned',
        resourceId: ISSUE_ID,
      },
      { db, fetchImpl, schedule }
    );
    expect(result).toEqual({ sent: 2 });
    expect(scheduledFn).toBeTypeOf('function');

    // Simulate reg-reassigned being transferred to USER_B with a newer updatedAt before receipt arrives.
    db._tokens[1].userId = USER_B;
    db._tokens[1].updatedAt = newUpdatedAt;

    await scheduledFn();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(db._tokens).toHaveLength(1);
    expect(db._tokens[0].id).toBe('reg-reassigned');
    expect(db._tokens[0].userId).toBe(USER_B);
  });

  it('re-verifies ownership before each batch and skips a token transferred between batch 1 and batch 2', async () => {
    const t1 = new Date('2026-12-30T10:00:00.000Z');
    const pushTokens = Array.from({ length: 101 }, (_, idx) => ({
      id: `reg-batch-${idx}`,
      userId: USER_A,
      token: `ExpoPushToken[token_${String(idx).padStart(6, '0')}]`,
      updatedAt: t1,
    }));
    const db = createInMemoryPushDb({
      issues: [baseIssue],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens,
    });

    const fetchImpl = vi.fn().mockImplementationOnce(async () => {
      // Simulate token 100 (in batch 2) being transferred to USER_B while batch 1 is in flight.
      db._tokens[100].userId = USER_B;
      db._tokens[100].updatedAt = new Date('2026-12-30T10:01:00.000Z');
      return {
        ok: true,
        json: async () => ({
          data: Array.from({ length: 100 }, (_, idx) => ({
            status: 'ok',
            id: `receipt-batch-${idx}`,
          })),
        }),
      };
    });

    const result = await sendPushForNotification(
      {
        id: NOTIF_ID,
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        type: 'issue.assigned',
        resourceId: ISSUE_ID,
      },
      { db, fetchImpl, schedule: vi.fn() }
    );

    expect(result).toEqual({ sent: 100 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(db.pushToken.findMany).toHaveBeenCalledTimes(3);
  });

  it('retries unresolved receipt IDs and deletes only matching snapshot on a later attempt', async () => {
    const oldUpdatedAt = new Date('2026-12-30T10:00:00.000Z');
    const newUpdatedAt = new Date('2026-12-30T10:05:00.000Z');
    const db = createInMemoryPushDb({
      issues: [baseIssue],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens: [
        { id: 'reg-late-stale', userId: USER_A, token: TOKEN_1, updatedAt: oldUpdatedAt },
        { id: 'reg-late-reassigned', userId: USER_A, token: TOKEN_2, updatedAt: oldUpdatedAt },
      ],
    });

    const scheduled = [];
    const schedule = vi.fn((fn, delay) => {
      scheduled.push({ fn, delay });
      return { unref: vi.fn() };
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { status: 'ok', id: 'receipt-late-stale' },
            { status: 'ok', id: 'receipt-late-reassigned' },
          ],
        }),
      })
      // Attempt 1: both receipt IDs are missing (unresolved).
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: {} }),
      })
      // Attempt 2: both resolve as DeviceNotRegistered.
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            'receipt-late-stale': { status: 'error', details: { error: 'DeviceNotRegistered' } },
            'receipt-late-reassigned': { status: 'error', details: { error: 'DeviceNotRegistered' } },
          },
        }),
      });

    const result = await sendPushForNotification(
      {
        id: NOTIF_ID,
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        type: 'issue.assigned',
        resourceId: ISSUE_ID,
      },
      { db, fetchImpl, schedule, receiptDelayMs: 2500, maxReceiptAttempts: 3 }
    );

    expect(result).toEqual({ sent: 2 });
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].delay).toBe(2500);

    // Attempt 1: unresolved -> nothing deleted, retry scheduled.
    await scheduled[0].fn();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(db._tokens).toHaveLength(2);
    expect(scheduled).toHaveLength(2);
    expect(scheduled[1].delay).toBe(2500);

    // Transfer reg-late-reassigned before attempt 2 resolves.
    db._tokens[1].userId = USER_B;
    db._tokens[1].updatedAt = newUpdatedAt;

    // Attempt 2: reg-late-stale deleted, reg-late-reassigned kept, no 3rd retry needed.
    await scheduled[1].fn();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(db._tokens).toHaveLength(1);
    expect(db._tokens[0].id).toBe('reg-late-reassigned');
    expect(db._tokens[0].userId).toBe(USER_B);
    expect(scheduled).toHaveLength(2);
  });

  it('isolates fetch errors and timeouts without throwing', async () => {
    const db = createInMemoryPushDb({
      issues: [baseIssue],
      workspaceMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, role: 'member' }],
      teamMemberships: [{ workspaceId: WORKSPACE_ID, userId: USER_A, teamId: TEAM_ID }],
      pushTokens: [{ id: 'reg-1', userId: USER_A, token: TOKEN_1, updatedAt: new Date(1000) }],
    });

    const failingFetch = vi.fn().mockRejectedValue(new Error('network down'));
    await expect(
      sendPushForNotification(
        {
          id: NOTIF_ID,
          workspaceId: WORKSPACE_ID,
          userId: USER_A,
          type: 'issue.assigned',
          resourceId: ISSUE_ID,
        },
        { db, fetchImpl: failingFetch, timeoutMs: 50 }
      )
    ).resolves.toEqual({ sent: 0 });
  });
});

describe('createNotification transaction gating', () => {
  it('does not dispatch push when db !== prisma (inside a transaction)', async () => {
    vi.resetModules();
    const fetchSpy = vi.fn();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy;

    try {
      const { createNotification } = await import(
        '../src/modules/notifications/notification.service.js'
      );
      const txDb = {
        notification: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({
            id: NOTIF_ID,
            workspaceId: WORKSPACE_ID,
            userId: USER_A,
            type: 'issue.assigned',
            title: 'Assigned',
            message: 'Body',
            resourceId: ISSUE_ID,
            read: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
      };

      const created = await createNotification(
        {
          workspaceId: WORKSPACE_ID,
          recipientId: USER_A,
          actorId: USER_B,
          type: 'issue.assigned',
          resourceId: ISSUE_ID,
          title: 'Assigned',
          body: 'Body',
        },
        txDb
      );

      expect(created.id).toBe(NOTIF_ID);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('markNotificationRead access enforcement', () => {
  afterEach(() => {
    vi.doUnmock('../src/database/prisma.js');
    vi.resetModules();
  });

  async function loadWithPrismaMock(mockPrisma) {
    vi.resetModules();
    vi.doMock('../src/database/prisma.js', () => ({ default: mockPrisma }));
    const mod = await import('../src/modules/notifications/notification.service.js');
    return mod.markNotificationRead;
  }

  it('rejects revoked workspace membership with 404 NOT_FOUND', async () => {
    const mockPrisma = {
      notification: {
        findFirst: vi.fn().mockResolvedValue({
          id: NOTIF_ID,
          workspaceId: WORKSPACE_ID,
          userId: USER_A,
          resourceId: ISSUE_ID,
          title: 'Secret title',
          message: 'Secret body',
        }),
        update: vi.fn(),
      },
      workspaceMembership: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const markNotificationRead = await loadWithPrismaMock(mockPrisma);

    await expect(markNotificationRead(NOTIF_ID, USER_A)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(mockPrisma.notification.update).not.toHaveBeenCalled();
  });

  it('rejects revoked team visibility with 404 NOT_FOUND', async () => {
    const mockPrisma = {
      notification: {
        findFirst: vi.fn().mockResolvedValue({
          id: NOTIF_ID,
          workspaceId: WORKSPACE_ID,
          userId: USER_A,
          resourceId: ISSUE_ID,
          title: 'Secret title',
          message: 'Secret body',
        }),
        update: vi.fn(),
      },
      workspaceMembership: {
        findUnique: vi.fn().mockResolvedValue({ role: 'member' }),
      },
      teamMembership: {
        findMany: vi.fn().mockResolvedValue([{ teamId: TEAM_ID }]),
      },
      issue: {
        findMany: vi.fn().mockResolvedValue([
          { id: ISSUE_ID, identifier: 'ENG-1', teamId: OTHER_TEAM_ID },
        ]),
      },
      comment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const markNotificationRead = await loadWithPrismaMock(mockPrisma);

    await expect(markNotificationRead(NOTIF_ID, USER_A)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(mockPrisma.notification.update).not.toHaveBeenCalled();
  });

  it('returns minimal acknowledgement without title or message', async () => {
    const updatedAt = new Date('2026-12-30T11:00:00.000Z');
    const mockPrisma = {
      notification: {
        findFirst: vi.fn().mockResolvedValue({
          id: NOTIF_ID,
          workspaceId: WORKSPACE_ID,
          userId: USER_A,
          resourceId: ISSUE_ID,
          title: 'Secret title',
          message: 'Secret body',
        }),
        update: vi.fn().mockResolvedValue({
          id: NOTIF_ID,
          read: true,
          updatedAt,
          title: 'Secret title',
          message: 'Secret body',
        }),
      },
      workspaceMembership: {
        findUnique: vi.fn().mockResolvedValue({ role: 'member' }),
      },
      teamMembership: {
        findMany: vi.fn().mockResolvedValue([{ teamId: TEAM_ID }]),
      },
      issue: {
        findMany: vi.fn().mockResolvedValue([
          { id: ISSUE_ID, identifier: 'ENG-1', teamId: TEAM_ID },
        ]),
      },
      comment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const markNotificationRead = await loadWithPrismaMock(mockPrisma);

    const ack = await markNotificationRead(NOTIF_ID, USER_A);
    expect(ack).toEqual({
      id: NOTIF_ID,
      read: true,
      isRead: true,
      readAt: updatedAt,
    });
    expect(ack).not.toHaveProperty('title');
    expect(ack).not.toHaveProperty('message');
    expect(ack).not.toHaveProperty('body');
    expect(ack).not.toHaveProperty('user');
  });
});
