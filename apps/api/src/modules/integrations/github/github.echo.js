import prisma from '../../../database/prisma.js';
import { computeContentHash } from './github.utils.js';

// GitHub reports Orbital's own changes back through webhooks. Several workspaces can share one
// repository, so "sent by Orbital" is not enough: only the workspace that made the change may
// ignore it. Each write is recorded before it is sent and compared when the webhook arrives.

const KEEP_FOR = 24 * 60 * 60 * 1000;

export function issueFingerprint({ title, body, state, state_reason }) {
  const outcome = state === 'closed'
    ? (state_reason === 'not_planned' ? 'canceled' : 'completed')
    : 'open';
  return `issue:${computeContentHash({ title, body: body || '', outcome })}`;
}

export function commentFingerprint(body) {
  return `comment:${computeContentHash({ body })}`;
}

export async function recordOutboundWrite(issueLinkId, fingerprint) {
  const now = new Date();
  await prisma.githubOutboundWrite.deleteMany({
    where: { issueLinkId, createdAt: { lt: new Date(now.getTime() - KEEP_FOR) } },
  });
  await prisma.githubOutboundWrite.upsert({
    where: { issueLinkId_fingerprint: { issueLinkId, fingerprint } },
    update: { createdAt: now },
    create: { issueLinkId, fingerprint, createdAt: now },
  });
}

export async function isOwnWrite(issueLinkId, fingerprint) {
  return Boolean(await prisma.githubOutboundWrite.findUnique({
    where: { issueLinkId_fingerprint: { issueLinkId, fingerprint } },
  }));
}

// Once someone else changes the issue, an older write of ours could legitimately return
// (for example when they undo their edit), so it must no longer count as an echo.
export function forgetIssueWrites(issueLinkId, db = prisma) {
  return db.githubOutboundWrite.deleteMany({
    where: { issueLinkId, fingerprint: { startsWith: 'issue:' } },
  });
}
