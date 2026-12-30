import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTapDeduplicator,
  extractPushTapRoute,
  formatRelativeTime,
  issueRoute,
  notificationBadgeLabel,
} from '../src/lib/notifications.js';
import { normalizeThemeMode, resolveThemeScheme } from '../src/lib/themeMode.js';

const WORKSPACE_UUID = '11111111-1111-4111-8111-111111111111';
const ISSUE_UUID = '22222222-2222-4222-8222-222222222222';
const NOTIFICATION_UUID = '33333333-3333-4333-8333-333333333333';

test('issueRoute accepts valid UUID issueId and workspaceId', () => {
  assert.deepEqual(issueRoute({ issueId: ISSUE_UUID, workspaceId: WORKSPACE_UUID }), {
    pathname: '/issues/[id]',
    params: { id: ISSUE_UUID, workspaceId: WORKSPACE_UUID },
  });
});

test('issueRoute accepts valid issueIdentifier when issueId is omitted', () => {
  assert.deepEqual(issueRoute({ issueIdentifier: 'TEAM-123', workspaceId: WORKSPACE_UUID }), {
    pathname: '/issues/[id]',
    params: { id: 'TEAM-123', workspaceId: WORKSPACE_UUID },
  });
});

test('issueRoute returns null for missing/invalid workspaceId or malformed id', () => {
  assert.equal(issueRoute({ issueId: ISSUE_UUID }), null);
  assert.equal(issueRoute({ issueId: ISSUE_UUID, workspaceId: 'not-a-uuid' }), null);
  assert.equal(issueRoute({ issueId: 'bad-id', workspaceId: WORKSPACE_UUID }), null);
  assert.equal(issueRoute({ issueIdentifier: '123-TEAM', workspaceId: WORKSPACE_UUID }), null);
  assert.equal(issueRoute({ issueIdentifier: 'ABCDEFGHI-1', workspaceId: WORKSPACE_UUID }), null);
  assert.equal(issueRoute({ workspaceId: WORKSPACE_UUID }), null);
});

test('issueRoute returns null for comment-only payloads without parent issueId', () => {
  assert.equal(issueRoute({ commentId: ISSUE_UUID, workspaceId: WORKSPACE_UUID }), null);
});

test('notificationBadgeLabel maps known types and defaults to Update', () => {
  assert.equal(notificationBadgeLabel('comment.created'), 'Comment');
  assert.equal(notificationBadgeLabel('issue.assigned'), 'Assigned');
  assert.equal(notificationBadgeLabel('issue.updated'), 'Update');
  assert.equal(notificationBadgeLabel(undefined), 'Update');
});

test('formatRelativeTime returns calm relative timestamps and empty string for invalid input', () => {
  const now = Date.parse('2026-12-30T12:00:00.000Z');
  assert.equal(formatRelativeTime('2026-12-30T11:59:30.000Z', now), 'just now');
  assert.equal(formatRelativeTime('2026-12-30T11:55:00.000Z', now), '5m ago');
  assert.equal(formatRelativeTime('2026-12-30T10:00:00.000Z', now), '2h ago');
  assert.equal(formatRelativeTime('2026-12-27T12:00:00.000Z', now), '3d ago');
  assert.equal(formatRelativeTime('', now), '');
  assert.equal(formatRelativeTime('not-a-date', now), '');
  assert.equal(formatRelativeTime(null, now), '');
});

test('extractPushTapRoute validates opaque UUIDs and strips extra fields', () => {
  const valid = extractPushTapRoute({
    notification: {
      request: {
        content: {
          data: {
            notificationId: NOTIFICATION_UUID,
            issueId: ISSUE_UUID,
            workspaceId: WORKSPACE_UUID,
            pathname: '/evil',
            extra: 'ignored',
          },
        },
      },
    },
  });

  assert.deepEqual(valid, {
    notificationId: NOTIFICATION_UUID,
    route: {
      pathname: '/issues/[id]',
      params: { id: ISSUE_UUID, workspaceId: WORKSPACE_UUID },
    },
  });

  assert.equal(
    extractPushTapRoute({
      notification: {
        request: {
          content: {
            data: {
              notificationId: 'not-a-uuid',
              issueId: ISSUE_UUID,
              workspaceId: WORKSPACE_UUID,
            },
          },
        },
      },
    }),
    null
  );

  assert.equal(
    extractPushTapRoute({
      notification: {
        request: {
          content: {
            data: {
              notificationId: NOTIFICATION_UUID,
              issueId: 'TEAM-123',
              workspaceId: WORKSPACE_UUID,
            },
          },
        },
      },
    }),
    null
  );

  assert.equal(extractPushTapRoute(null), null);
});

test('createTapDeduplicator fires each key at most once and resets on clear', () => {
  const dedupe = createTapDeduplicator();
  assert.equal(dedupe.shouldHandle(''), false);
  assert.equal(dedupe.shouldHandle(null), false);
  assert.equal(dedupe.shouldHandle(NOTIFICATION_UUID), true);
  assert.equal(dedupe.shouldHandle(NOTIFICATION_UUID), false);
  dedupe.clear();
  assert.equal(dedupe.shouldHandle(NOTIFICATION_UUID), true);
});

test('normalizeThemeMode and resolveThemeScheme resolve dark, light, and system modes', () => {
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('system'), 'system');
  assert.equal(normalizeThemeMode('unknown'), 'dark');
  assert.equal(normalizeThemeMode(undefined), 'dark');

  assert.equal(resolveThemeScheme('dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('light', 'dark'), 'light');
  assert.equal(resolveThemeScheme('system', 'dark'), 'dark');
  assert.equal(resolveThemeScheme('system', 'light'), 'light');
  assert.equal(resolveThemeScheme('system', null), 'dark');
  assert.equal(resolveThemeScheme(undefined, 'light'), 'dark');
});
