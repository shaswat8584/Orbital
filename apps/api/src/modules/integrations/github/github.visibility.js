import prisma from '../../../database/prisma.js';
import { isWorkspaceAdminRole } from '../../../access/teamAccess.js';

export function belongsToAccount(installation, repo) {
  const [owner, name, ...extra] = String(repo || '').split('/');
  return Boolean(name && name !== '.' && name !== '..' && !extra.length &&
    /^[a-z0-9_.-]+$/i.test(name) && owner.toLowerCase() === installation.accountLogin.toLowerCase());
}

// GitHub treats repository names as case-insensitive. Return the stored spelling.
export function findMappingKey(installation, repoFullName) {
  const target = String(repoFullName || '').toLowerCase();
  return Object.keys(installation?.repoMappings || {}).find((repo) => repo.toLowerCase() === target) || null;
}

function restrictLink(link) {
  return {
    id: link.id,
    _id: link.id,
    issueId: link.issueId,
    provider: link.provider,
    type: link.type,
    state: link.state,
    syncError: link.syncError ? 'GitHub sync failed' : null,
    restricted: true,
  };
}

// Repository names, URLs and GitHub errors belong to the person who connected the account.
// Everyone else sees them only while that person shares the mapping with all members.
export async function redactIssueLinks({ workspaceId, userId, links }) {
  const github = (links || []).filter((link) => link.provider === 'github');
  if (!github.length) return links || [];

  const installations = await prisma.githubInstallation.findMany({ where: { workspaceId } });
  const connectorIds = [...new Set(installations.map((row) => row.connectedById).filter(Boolean))];
  const activeConnectors = new Set();
  for (const connectorId of connectorIds) {
    const membership = await prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: connectorId } },
      select: { role: true },
    });
    if (isWorkspaceAdminRole(membership?.role)) activeConnectors.add(connectorId);
  }

  return links.map((link) => {
    if (link.provider !== 'github') return link;
    const owners = installations.filter((row) =>
      activeConnectors.has(row.connectedById) && belongsToAccount(row, link.repoFullName));
    if (owners.some((row) => row.connectedById === userId)) return link;
    const shared = owners.some((row) =>
      row.settings?.publishPermission === 'all_members' && findMappingKey(row, link.repoFullName));
    if (!shared) return restrictLink(link);
    return { ...link, syncError: link.syncError ? 'GitHub sync failed' : null };
  });
}

// One lookup for a whole page of issues.
export async function redactLinksOnIssues({ workspaceId, userId, issues }) {
  const links = issues.flatMap((issue) => issue.links || []);
  if (!links.length) return issues;
  const visible = new Map(
    (await redactIssueLinks({ workspaceId, userId, links })).map((link) => [link.id, link])
  );
  return issues.map((issue) =>
    issue.links ? { ...issue, links: issue.links.map((link) => visible.get(link.id)) } : issue);
}
