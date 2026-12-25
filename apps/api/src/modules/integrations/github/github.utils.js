import { Buffer } from 'node:buffer';
import crypto from 'crypto';

export function verifyGithubSignature(rawBody, signatureHeader, secret) {
  if (!rawBody || !signatureHeader || !secret) return false;
  if (typeof signatureHeader !== 'string' || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(bodyBuf).digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signatureHeader, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function computeContentHash(payload) {
  const normalized = JSON.stringify(payload ?? {});
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function mapOrbitalCategoryToGithub(category) {
  switch (category) {
    case 'backlog':
      return { state: 'open', state_reason: null, label: 'status:backlog' };
    case 'unstarted':
      return { state: 'open', state_reason: null, label: 'status:todo' };
    case 'started':
      return { state: 'open', state_reason: null, label: 'status:in-progress' };
    case 'completed':
      return { state: 'closed', state_reason: 'completed', label: 'status:done' };
    case 'canceled':
      return { state: 'closed', state_reason: 'not_planned', label: 'status:canceled' };
    default:
      return { state: 'open', state_reason: null, label: 'status:todo' };
  }
}

export function mapGithubToOrbitalCategory(state, stateReason = null, labels = []) {
  const labelNames = Array.isArray(labels)
    ? labels.map((l) => (typeof l === 'string' ? l : l?.name || '').toLowerCase())
    : [];

  // GitHub open/closed state wins on conflicts
  if (String(state).toLowerCase() === 'closed') {
    if (stateReason === 'not_planned' || labelNames.includes('status:canceled')) {
      return 'canceled';
    }
    return 'completed';
  }

  if (labelNames.includes('status:in-progress')) return 'started';
  if (labelNames.includes('status:backlog')) return 'backlog';
  if (labelNames.includes('status:todo')) return 'unstarted';
  return 'unstarted';
}

export function isBotEcho(sender, appSlug = process.env.GITHUB_APP_SLUG || '') {
  if (!sender || typeof sender !== 'object') return false;
  const login = String(sender.login || '').toLowerCase();
  const type = String(sender.type || '').toLowerCase();
  const slug = String(appSlug || '').trim().toLowerCase();

  if (slug && login === `${slug}[bot]`) return true;
  if (type === 'bot' && login.endsWith('[bot]') && slug && login.includes(slug)) {
    return true;
  }
  return false;
}

export function formatSyncedCommentBody(authorName, body) {
  const name = (authorName || 'Unknown').trim();
  const content = String(body || '').trim();
  return `**${name}** (via Orbital):\n\n${content}`;
}

export function canPublishToGithub(role, settings = {}) {
  const permission = settings?.publishPermission || 'admins';
  if (permission === 'all_members' || permission === 'members') {
    return ['owner', 'admin', 'member'].includes(role);
  }
  return ['owner', 'admin'].includes(role);
}
