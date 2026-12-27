import prisma from '../../../database/prisma.js';
import { isWorkspaceAdminRole } from '../../../access/teamAccess.js';
import { createNotification } from '../../notifications/notification.service.js';
import * as githubClient from './github.client.js';

const DAY = 24 * 60 * 60 * 1000;
// Ask GitHub once a day whether the connecting person still controls the account.
const RECHECK_AFTER = DAY;
// Tolerate a GitHub outage for this long. After that, no answer counts as no access.
const PAUSE_AFTER = 7 * DAY;
const RETRY_AFTER = 10 * 60 * 1000;

const lastAttempts = new Map();

export async function isWorkspaceAdmin(workspaceId, userId, db = prisma) {
  if (!userId) return false;
  const membership = await db.workspaceMembership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  return isWorkspaceAdminRole(membership?.role);
}

function verificationAge(row) {
  return row.ownerVerifiedAt ? Date.now() - new Date(row.ownerVerifiedAt).getTime() : Infinity;
}

export function isVerificationExpired(row) {
  return verificationAge(row) >= PAUSE_AFTER;
}

// True while the connecting person is a workspace admin here and still controls the GitHub account.
export async function isActiveConnection(row) {
  if (!row || !await isWorkspaceAdmin(row.workspaceId, row.connectedById)) return false;
  if (verificationAge(row) < RECHECK_AFTER) return true;
  // Connections made before GitHub users were recorded can only be confirmed by reconnecting.
  if (!row.ownerGithubId) return !isVerificationExpired(row);
  if (Date.now() - (lastAttempts.get(row.id) || 0) < RETRY_AFTER) return !isVerificationExpired(row);

  lastAttempts.set(row.id, Date.now());
  const { status, accountLogin } = await githubClient.checkInstallationOwner({
    installationId: row.installationId, githubUserId: row.ownerGithubId,
  });
  if (status === 'unknown') return !isVerificationExpired(row);

  lastAttempts.delete(row.id);
  if (status === 'revoked') {
    await releaseRevokedConnection(row);
    return false;
  }
  if (accountLogin.toLowerCase() !== row.accountLogin.toLowerCase()) {
    await renameGithubPath({
      installationId: row.installationId, from: row.accountLogin, to: accountLogin,
    });
  }
  await prisma.githubInstallation.update({
    where: { id: row.id }, data: { ownerVerifiedAt: new Date() },
  });
  return true;
}

// Mappings are kept, so another verified admin of the account can take over.
async function releaseRevokedConnection(row) {
  const { count } = await prisma.githubInstallation.updateMany({
    // Do not undo a reconnection that happened during the check.
    where: { id: row.id, connectedById: row.connectedById, ownerVerifiedAt: row.ownerVerifiedAt },
    data: { connectedById: null, ownerGithubId: null, ownerVerifiedAt: null },
  });
  if (!count) return;
  await createNotification({
    workspaceId: row.workspaceId,
    recipientId: row.connectedById,
    type: 'github.disconnected',
    title: `GitHub account ${row.accountLogin} disconnected`,
    body: 'GitHub no longer lists you as an admin of this account. Syncing is paused until an admin reconnects it.',
  });
}

// Follows a renamed account ("old") or repository ("owner/old") in mappings and issue links.
export async function renameGithubPath({ installationId, from, to }) {
  if (!from || !to || from === to) return;
  const prefix = from.toLowerCase();
  const matches = (repo) => repo.toLowerCase() === prefix || repo.toLowerCase().startsWith(`${prefix}/`);
  const site = 'https://github.com/';

  await prisma.$transaction(async (tx) => {
    const rows = await tx.githubInstallation.findMany({ where: { installationId } });
    for (const row of rows) {
      const repoMappings = Object.fromEntries(Object.entries(row.repoMappings || {}).map(
        ([repo, mapping]) => [matches(repo) ? to + repo.slice(from.length) : repo, mapping]
      ));
      await tx.githubInstallation.update({
        where: { id: row.id },
        data: { repoMappings, ...(!from.includes('/') && { accountLogin: to }) },
      });
    }
    const workspaceIds = rows.map((row) => row.workspaceId);
    await tx.$executeRaw`
      UPDATE issue_links SET
        repo_full_name = ${to} || substr(repo_full_name, ${from.length + 1}::int),
        external_id = ${to} || substr(external_id, ${from.length + 1}::int),
        url = CASE WHEN starts_with(lower(url), ${site + prefix})
          THEN ${site + to} || substr(url, ${site.length + from.length + 1}::int) ELSE url END
      WHERE workspace_id = ANY(${workspaceIds}::uuid[]) AND provider = 'github'
        AND (lower(repo_full_name) = ${prefix} OR starts_with(lower(repo_full_name), ${`${prefix}/`}))`;
  });
}
