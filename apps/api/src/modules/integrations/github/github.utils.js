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
  const normalized = JSON.stringify(payload ?? {}, (_key, value) =>
    typeof value === 'string' ? value.replace(/\r\n/g, '\n') : value
  );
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

export function isStatusLabel(label) {
  return String(label?.name || '').toLowerCase().startsWith('status:');
}

export function isBotEcho(sender, appSlug = process.env.GITHUB_APP_SLUG || '', payload = null) {
  const slug = String(appSlug || '').trim().toLowerCase();

  if (sender && typeof sender === 'object') {
    const login = String(sender.login || '').toLowerCase();
    const type = String(sender.type || '').toLowerCase();
    if (slug && login === `${slug}[bot]`) return true;
    if (type === 'bot' && login.endsWith('[bot]') && slug && login.includes(slug)) {
      return true;
    }
  }

  if (payload && typeof payload === 'object') {
    const appFromPayload = String(payload.performed_via_github_app?.slug || '').trim().toLowerCase();
    if (slug && appFromPayload === slug) return true;
    const commentApp = String(payload.comment?.performed_via_github_app?.slug || '').trim().toLowerCase();
    if (slug && commentApp === slug) return true;
    // payload.issue.performed_via_github_app names who created the issue, not who sent this event.
    if (
      typeof payload.comment?.body === 'string' &&
      /^\*\*.+\*\* \(via Orbital\):(?:\r?\n){2}/.test(payload.comment.body)
    ) {
      return true;
    }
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
  if (permission === 'all_members') {
    return ['owner', 'admin', 'member'].includes(role);
  }
  return ['owner', 'admin'].includes(role);
}

export function signInstallState(
  { workspaceId, workspaceSlug, userId, mode = 'install' },
  secret,
  ttlMs = 15 * 60 * 1000
) {
  if (!secret || !workspaceId || !workspaceSlug || !userId) {
    throw new Error('Missing required fields to sign GitHub install state');
  }
  const payload = {
    workspaceId,
    workspaceSlug,
    userId,
    mode,
    exp: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function verifyInstallState(state, secret) {
  if (!state || typeof state !== 'string' || !secret) return null;
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  const actualBuf = Buffer.from(sigB64, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !payload ||
      typeof payload.workspaceId !== 'string' ||
      typeof payload.workspaceSlug !== 'string' ||
      typeof payload.userId !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (payload.exp <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function signPickerToken(
  { workspaceId, userId, installations },
  secret,
  ttlMs = 10 * 60 * 1000
) {
  if (!secret || !workspaceId || !userId || !Array.isArray(installations)) {
    throw new Error('Missing required fields to sign GitHub picker token');
  }
  const payload = {
    workspaceId,
    userId,
    installations,
    exp: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function verifyPickerToken(token, secret) {
  if (!token || typeof token !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  const actualBuf = Buffer.from(sigB64, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !payload ||
      typeof payload.workspaceId !== 'string' ||
      typeof payload.userId !== 'string' ||
      !Array.isArray(payload.installations) ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (payload.exp <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
