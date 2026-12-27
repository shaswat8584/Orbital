import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import {
  canPublishToGithub,
  computeContentHash,
  formatSyncedCommentBody,
  isSentByOrbital,
  mapGithubToOrbitalCategory,
  mapOrbitalCategoryToGithub,
  signInstallState,
  verifyGithubSignature,
  verifyInstallState,
} from '../src/modules/integrations/github/github.utils.js';

describe('github.utils', () => {
  it('verifies valid and invalid HMAC-SHA256 webhook signatures', () => {
    const secret = 'test-webhook-secret';
    const payload = Buffer.from(JSON.stringify({ action: 'opened' }), 'utf8');
    const validSig =
      'sha256=' + crypto.createHmac('sha256', secret).update(payload).digest('hex');

    expect(verifyGithubSignature(payload, validSig, secret)).toBe(true);
    expect(verifyGithubSignature(payload, 'sha256=deadbeef', secret)).toBe(false);
    expect(verifyGithubSignature(payload, '', secret)).toBe(false);
    expect(verifyGithubSignature(payload, validSig, '')).toBe(false);
    expect(verifyGithubSignature(null, validSig, secret)).toBe(false);
  });

  it('computes deterministic content hashes and normalizes CRLF', () => {
    const a = computeContentHash({ title: 'Bug', body: 'Details\nLine 2', state: 'open' });
    const b = computeContentHash({ title: 'Bug', body: 'Details\r\nLine 2', state: 'open' });
    const c = computeContentHash({ title: 'Bug 2', body: 'Details', state: 'open' });

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toHaveLength(64);
  });

  it('maps all 5 Orbital categories to GitHub state/label payloads', () => {
    expect(mapOrbitalCategoryToGithub('backlog')).toEqual({
      state: 'open',
      state_reason: null,
      label: 'status:backlog',
    });
    expect(mapOrbitalCategoryToGithub('unstarted')).toEqual({
      state: 'open',
      state_reason: null,
      label: 'status:todo',
    });
    expect(mapOrbitalCategoryToGithub('started')).toEqual({
      state: 'open',
      state_reason: null,
      label: 'status:in-progress',
    });
    expect(mapOrbitalCategoryToGithub('completed')).toEqual({
      state: 'closed',
      state_reason: 'completed',
      label: 'status:done',
    });
    expect(mapOrbitalCategoryToGithub('canceled')).toEqual({
      state: 'closed',
      state_reason: 'not_planned',
      label: 'status:canceled',
    });
  });

  it('maps GitHub state/state_reason/labels back to Orbital categories (GitHub wins)', () => {
    expect(mapGithubToOrbitalCategory('closed', 'completed', [])).toBe('completed');
    expect(mapGithubToOrbitalCategory('closed', 'not_planned', [])).toBe('canceled');
    expect(mapGithubToOrbitalCategory('closed', null, [{ name: 'status:in-progress' }])).toBe(
      'completed'
    );
    expect(mapGithubToOrbitalCategory('closed', null, [{ name: 'status:canceled' }])).toBe(
      'canceled'
    );
    expect(mapGithubToOrbitalCategory('open', null, [{ name: 'status:in-progress' }])).toBe(
      'started'
    );
    expect(mapGithubToOrbitalCategory('open', null, ['status:backlog'])).toBe('backlog');
    expect(mapGithubToOrbitalCategory('open', null, ['status:todo'])).toBe('unstarted');
    expect(mapGithubToOrbitalCategory('open', null, [])).toBe('unstarted');
    expect(mapGithubToOrbitalCategory('CLOSED', 'completed', [])).toBe('completed');
    expect(mapGithubToOrbitalCategory('CLOSED', 'not_planned', [])).toBe('canceled');
  });

  it('recognises only events sent by the configured GitHub App', () => {
    expect(isSentByOrbital({ login: 'orbital-app[bot]', type: 'Bot' }, 'orbital-app')).toBe(true);
    expect(isSentByOrbital({ login: 'Orbital-App[bot]', type: 'Bot' }, 'orbital-app')).toBe(true);
    expect(isSentByOrbital({ login: 'dependabot[bot]', type: 'Bot' }, 'orbital-app')).toBe(false);
    expect(isSentByOrbital({ login: 'octocat', type: 'User' }, 'orbital-app')).toBe(false);
    expect(isSentByOrbital(null, 'orbital-app')).toBe(false);
    expect(
      isSentByOrbital(
        { login: 'octocat', type: 'User' },
        'orbital-app',
        { performed_via_github_app: { slug: 'orbital-app' } }
      )
    ).toBe(true);
    expect(
      isSentByOrbital(
        { login: 'octocat', type: 'User' },
        'orbital-app',
        { comment: { body: '**Alice** (via Orbital):\n\nTyped by a person' } }
      )
    ).toBe(false);
    expect(isSentByOrbital({ login: 'my-orbital-app[bot]', type: 'Bot' }, 'orbital-app')).toBe(false);
    expect(isSentByOrbital({ login: '[bot]', type: 'Bot' }, '')).toBe(false);
  });

  it('formats outbound synced comments', () => {
    expect(formatSyncedCommentBody('Alice Dev', 'Shipped fix')).toBe(
      '**Alice Dev** (via Orbital):\n\nShipped fix'
    );
    expect(formatSyncedCommentBody(null, 'Anonymous note')).toBe(
      '**Unknown** (via Orbital):\n\nAnonymous note'
    );
  });

  it('evaluates publish permissions for admins vs all members', () => {
    expect(canPublishToGithub('owner', { publishPermission: 'admins' })).toBe(true);
    expect(canPublishToGithub('admin', { publishPermission: 'admins' })).toBe(true);
    expect(canPublishToGithub('member', { publishPermission: 'admins' })).toBe(false);
    expect(canPublishToGithub('member', { publishPermission: 'all_members' })).toBe(true);
    expect(canPublishToGithub('viewer', { publishPermission: 'all_members' })).toBe(false);
  });

  it('signs and verifies GitHub install state tokens (valid, tampered, expired, malformed)', () => {
    const secret = 'state-signing-secret';
    const payload = { workspaceId: 'ws-1', workspaceSlug: 'acme', userId: 'user-1' };

    const token = signInstallState(payload, secret, 60_000);
    const verified = verifyInstallState(token, secret);
    expect(verified).toMatchObject(payload);
    expect(typeof verified.exp).toBe('number');

    // Tampered signature
    const [data] = token.split('.');
    expect(verifyInstallState(`${data}.tampered_sig`, secret)).toBeNull();
    // Wrong secret
    expect(verifyInstallState(token, 'wrong-secret')).toBeNull();
    // Expired
    const expired = signInstallState(payload, secret, -1000);
    expect(verifyInstallState(expired, secret)).toBeNull();
    // Malformed
    expect(verifyInstallState('not-a-valid-token', secret)).toBeNull();
    expect(verifyInstallState('', secret)).toBeNull();
    expect(verifyInstallState(token, '')).toBeNull();
  });
});
