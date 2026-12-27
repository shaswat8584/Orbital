import { env } from '../../../config/env.js';
import prisma from '../../../database/prisma.js';
import { isValidUUID, serialize } from '../../../database/utils.js';
import { isWorkspaceAdminRole, resolveTeamAccess } from '../../../access/teamAccess.js';
import * as githubClient from './github.client.js';
import { belongsToAccount, findMappingKey, redactIssueLinks } from './github.visibility.js';
import {
  canPublishToGithub,
  computeContentHash,
  formatSyncedCommentBody,
  isBotEcho,
  isStatusLabel,
  mapGithubToOrbitalCategory,
  mapOrbitalCategoryToGithub,
  signInstallState,
  signPickerToken,
  verifyInstallState,
  verifyPickerToken,
} from './github.utils.js';

const DEFAULT_SETTINGS = {
  publishPermission: 'admins',
  publishDefault: 'opt_in',
  deleteBehavior: 'unlink',
};

function parseGhDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function mergeSettings(base, updates) {
  return {
    ...DEFAULT_SETTINGS,
    ...(base && typeof base === 'object' ? base : {}),
    ...(updates && typeof updates === 'object' ? updates : {}),
  };
}

function getRepoMapping(installation, repoFullName) {
  const key = findMappingKey(installation, repoFullName);
  return key ? installation.repoMappings[key] : null;
}

function findStatusForCategory(statuses = [], category = 'unstarted') {
  return (
    statuses.find((s) => s.category === category) ||
    statuses.find((s) => s.category === 'unstarted') ||
    statuses[0] ||
    null
  );
}

async function resolveUserByGithubLogin(login, workspaceId) {
  if (!login) return null;
  const user = await prisma.user.findFirst({
    where: { githubUsername: { equals: login, mode: 'insensitive' } },
  });
  if (!user || !workspaceId) return null;

  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId: user.id,
      },
    },
    select: { id: true },
  });
  return membership ? user : null;
}

// Assigning someone outside the team would hand them an issue they cannot open.
async function resolveAssigneeByGithubLogin(login, { workspaceId, teamId }) {
  const user = await resolveUserByGithubLogin(login, workspaceId);
  if (!user) return null;
  return await resolveTeamAccess({ workspaceId, teamId, userId: user.id }) ? user : null;
}

async function validateMappedTeams({ workspaceId, defaultTeamId, repoMappings }) {
  const teamIds = new Set();
  if (defaultTeamId) teamIds.add(defaultTeamId);
  if (repoMappings && typeof repoMappings === 'object') {
    for (const mapping of Object.values(repoMappings)) {
      if (mapping?.teamId) teamIds.add(mapping.teamId);
    }
  }
  if (teamIds.size === 0) return;

  const idList = [...teamIds];
  const validTeams = await prisma.team.findMany({
    where: { id: { in: idList }, workspaceId },
    select: { id: true },
  });
  if (validTeams.length !== idList.length) {
    const error = new Error('One or more mapped teams do not belong to this workspace');
    error.statusCode = 400;
    error.code = 'INVALID_TEAM';
    throw error;
  }
}

async function resolveWorkspaceFallbackCreator(workspaceId) {
  const ownerMembership = await prisma.workspaceMembership.findFirst({
    where: { workspaceId, role: 'owner' },
    select: { userId: true },
  });
  if (ownerMembership) return ownerMembership.userId;

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { createdById: true },
  });
  return workspace?.createdById || null;
}

export async function linkGithubProfile({ userId, githubId, githubUsername, githubAvatar = null }) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      githubId: githubId || undefined,
      githubUsername: githubUsername.replace(/^@/, '').trim(),
      githubAvatar: githubAvatar ?? undefined,
    },
  });
  return serialize(user);
}

export async function unlinkGithubProfile(userId) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      githubId: null,
      githubUsername: null,
      githubAvatar: null,
    },
  });
  return serialize(user);
}

function ownedScope(workspaceId, actorId) {
  if (!workspaceId || !actorId) throw new Error('Missing GitHub connection owner');
  return { workspaceId, connectedById: actorId };
}

// Legacy mappings could reference a different account. Never disclose those entries.
function serializeConnection(row) {
  const data = serialize(row);
  data.repoMappings = Object.fromEntries(
    Object.entries(data.repoMappings || {}).filter(([repo]) => belongsToAccount(row, repo))
  );
  return data;
}

async function isWorkspaceAdmin(workspaceId, userId, db = prisma) {
  if (!userId) return false;
  const membership = await db.workspaceMembership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  return isWorkspaceAdminRole(membership?.role);
}

async function getWorkspaceInstallations(workspaceId, actorId) {
  const rows = await prisma.githubInstallation.findMany({
    where: ownedScope(workspaceId, actorId),
  });
  return rows.sort((a, b) =>
    String(a.accountLogin || '').localeCompare(String(b.accountLogin || ''), undefined, {
      sensitivity: 'base',
    })
  );
}

async function findInstallationForRepo(workspaceId, repoFullName, actorId) {
  const installations = await getWorkspaceInstallations(workspaceId, actorId);
  return installations.find(inst => belongsToAccount(inst, repoFullName)) || null;
}

// Existing issue links keep syncing regardless of who edits the workspace issue.
async function findSyncInstallation(workspaceId, repoFullName) {
  const installations = await prisma.githubInstallation.findMany({ where: { workspaceId } });
  const row = installations.find(inst => belongsToAccount(inst, repoFullName) && getRepoMapping(inst, repoFullName));
  return row && await isWorkspaceAdmin(workspaceId, row.connectedById) ? row : null;
}

// Mappings that an active connector shares with every member. Contains no connection details.
async function getSharedIntegration(workspaceId) {
  const allRows = await prisma.githubInstallation.findMany({ where: { workspaceId } });
  const mergedRepoMappings = {};
  let publishDefault = DEFAULT_SETTINGS.publishDefault;
  for (const row of allRows) {
    const rowSettings = mergeSettings(row.settings);
    if (rowSettings.publishPermission !== 'all_members') continue;
    if (!await isWorkspaceAdmin(workspaceId, row.connectedById)) continue;
    const safe = serializeConnection(row);
    Object.assign(mergedRepoMappings, safe.repoMappings);
    if (rowSettings.publishDefault === 'opt_out') publishDefault = 'opt_out';
  }
  if (Object.keys(mergedRepoMappings).length === 0) {
    return { integration: null, integrations: [] };
  }
  return {
    integration: {
      repoMappings: mergedRepoMappings,
      settings: { publishPermission: 'all_members', publishDefault },
    },
    integrations: [],
  };
}

export async function getWorkspaceGithubIntegration(workspaceId, actorId) {
  const shared = await getSharedIntegration(workspaceId);
  const installations = await isWorkspaceAdmin(workspaceId, actorId)
    ? await getWorkspaceInstallations(workspaceId, actorId)
    : [];
  if (installations.length === 0) return shared;

  const serializedList = installations.map(serializeConnection);
  const mergedRepoMappings = { ...shared.integration?.repoMappings };
  for (const inst of serializedList) {
    if (inst.repoMappings && typeof inst.repoMappings === 'object') {
      Object.assign(mergedRepoMappings, inst.repoMappings);
    }
  }

  return {
    integration: {
      ...serializedList[0],
      repoMappings: mergedRepoMappings,
    },
    integrations: serializedList,
  };
}

async function connectWorkspaceGithub({ workspaceId, userId, installationId, accountLogin }) {
  const owner = ownedScope(workspaceId, userId);
  try {
    const installation = await prisma.$transaction(async (tx) => {
      if (!await isWorkspaceAdmin(workspaceId, userId, tx)) {
        throw Object.assign(new Error('Workspace admin access is required.'), { statusCode: 403, code: 'FORBIDDEN' });
      }
      const key = { workspaceId_installationId: { workspaceId, installationId } };
      const existing = await tx.githubInstallation.findUnique({ where: key });
      const permitted = [{ connectedById: userId }, { connectedById: null }];
      // Recover rows orphaned before membership changes began releasing connections.
      if (existing?.connectedById && existing.connectedById !== userId &&
          !await isWorkspaceAdmin(workspaceId, existing.connectedById, tx)) {
        permitted.push({ connectedById: existing.connectedById });
      }
      return tx.githubInstallation.upsert({
        where: { ...key, OR: permitted },
        update: { accountLogin, connectedById: userId },
        create: { ...owner, installationId, accountLogin, settings: DEFAULT_SETTINGS, repoMappings: {} },
      });
    }, { isolationLevel: 'Serializable' });
    return serializeConnection(installation);
  } catch (err) {
    if (!['P2002', 'P2034'].includes(err.code)) throw err;
    throw Object.assign(new Error('This GitHub connection is unavailable. Choose another account.'), {
      statusCode: 409, code: 'GITHUB_CONNECTION_UNAVAILABLE',
    });
  }
}

export async function updateWorkspaceGithub({
  workspaceId,
  actorId,
  installationId,
  defaultTeamId,
  repoMappings,
  repoMappingPatch,
  settings,
}) {
  const mappingsToValidate = {
    ...(repoMappings && typeof repoMappings === 'object' ? repoMappings : {}),
    ...(repoMappingPatch?.mapping ? { [repoMappingPatch.repoFullName]: repoMappingPatch.mapping } : {}),
  };
  await validateMappedTeams({
    workspaceId,
    defaultTeamId,
    repoMappings: Object.keys(mappingsToValidate).length > 0 ? mappingsToValidate : undefined,
  });

  const updated = await prisma.$transaction(async (tx) => {
    const installations = installationId
      ? []
      : await tx.githubInstallation.findMany({ where: ownedScope(workspaceId, actorId) });
    const existing = installationId
      ? await tx.githubInstallation.findFirst({
          where: { ...ownedScope(workspaceId, actorId), installationId },
        })
      : [...installations].sort((a, b) =>
          String(a.accountLogin || '').localeCompare(String(b.accountLogin || ''), undefined, {
            sensitivity: 'base',
          })
        )[0] || null;

    if (!existing) {
      const error = new Error('GitHub integration is not connected for this workspace');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    if (Object.keys(mappingsToValidate).some(repo => !belongsToAccount(existing, repo))) {
      throw Object.assign(new Error('Choose a repository from your connected GitHub account.'), {
        statusCode: 400, code: 'INVALID_GITHUB_REPOSITORY',
      });
    }

    const data = {};
    if (defaultTeamId !== undefined) data.defaultTeamId = defaultTeamId;
    if (repoMappings !== undefined) {
      data.repoMappings = repoMappings;
    } else if (repoMappingPatch) {
      const nextMappings = {
        ...(existing.repoMappings && typeof existing.repoMappings === 'object'
          ? existing.repoMappings
          : {}),
      };
      if (repoMappingPatch.mapping === null) {
        delete nextMappings[repoMappingPatch.repoFullName];
      } else {
        nextMappings[repoMappingPatch.repoFullName] = repoMappingPatch.mapping;
      }
      data.repoMappings = nextMappings;
    }
    if (settings !== undefined) data.settings = mergeSettings(existing.settings, settings);

    const primary = await tx.githubInstallation.update({
      where: { id: existing.id },
      data,
    });

    if (settings !== undefined && !installationId && installations.length > 1) {
      for (const inst of installations) {
        if (inst.id === existing.id) continue;
        await tx.githubInstallation.update({
          where: { id: inst.id },
          data: { settings: mergeSettings(inst.settings, settings) },
        });
      }
    }

    return primary;
  });

  return serializeConnection(updated);
}

export async function disconnectWorkspaceGithub(workspaceId, installationId, actorId) {
  if (installationId) {
    const existing = await prisma.githubInstallation.findFirst({
      where: { ...ownedScope(workspaceId, actorId), installationId },
    });
    if (!existing) {
      const error = new Error('GitHub installation not found for this workspace');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }
    await prisma.githubInstallation.delete({ where: { id: existing.id } });
    return { success: true };
  }

  const installations = await getWorkspaceInstallations(workspaceId, actorId);
  if (installations.length === 0) {
    const error = new Error('GitHub integration is not connected for this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  await prisma.githubInstallation.deleteMany({ where: ownedScope(workspaceId, actorId) });
  return { success: true };
}

export async function listIssueLinks({ issueId, workspaceId, userId }) {
  const isUUID = isValidUUID(issueId);
  const issue = await prisma.issue.findFirst({
    where: isUUID
      ? { id: issueId, workspaceId }
      : { identifier: issueId.toUpperCase(), workspaceId },
    select: { id: true },
  });
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const links = await prisma.issueLink.findMany({
    where: { issueId: issue.id, workspaceId },
    orderBy: { createdAt: 'desc' },
  });
  return (await redactIssueLinks({ workspaceId, userId, links })).map(serialize);
}

export async function pushIssueToGithub({
  issueId,
  workspaceId,
  repoFullName: requestedRepo,
  actorId,
  actorRole = 'member',
}) {
  // Admins publish through their own connection first, then through one shared with all members.
  const own = actorRole === 'member'
    ? null
    : await findInstallationForRepo(workspaceId, requestedRepo, actorId);
  const installation = own || await findSyncInstallation(workspaceId, requestedRepo);
  if (!installation) {
    const error = new Error(
      `No connected GitHub installation matches repository '${requestedRepo}'`
    );
    error.statusCode = 404;
    error.code = 'GITHUB_NOT_CONNECTED';
    throw error;
  }

  if (!own && installation.settings?.publishPermission !== 'all_members') {
    // Do not confirm to other admins that a private connection exists.
    if (actorRole !== 'member') {
      throw Object.assign(
        new Error(`No connected GitHub installation matches repository '${requestedRepo}'`),
        { statusCode: 404, code: 'GITHUB_NOT_CONNECTED' }
      );
    }
  }

  const repoFullName = findMappingKey(installation, requestedRepo) || requestedRepo;
  if ((!own && (!installation.connectedById || !getRepoMapping(installation, repoFullName))) ||
      !canPublishToGithub(actorRole, installation.settings)) {
    const error = new Error('You do not have permission to publish issues to GitHub');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const syncMode = getRepoMapping(installation, repoFullName)?.syncMode;
  if (syncMode && syncMode !== 'two_way') {
    throw Object.assign(
      new Error('This repository is not set to two-way sync. Change its sync mode in GitHub settings.'),
      { statusCode: 409, code: 'GITHUB_SYNC_DISABLED' }
    );
  }

  const isUUID = isValidUUID(issueId);
  const issue = await prisma.issue.findFirst({
    where: isUUID
      ? { id: issueId, workspaceId }
      : { identifier: issueId.toUpperCase(), workspaceId },
  });
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  let existingLink = await prisma.issueLink.findFirst({
    where: {
      workspaceId,
      issueId: issue.id,
      provider: 'github',
      type: 'issue',
      repoFullName,
    },
  });

  const mapping = getRepoMapping(installation, repoFullName);
  const { state, state_reason, label } = mapOrbitalCategoryToGithub(issue.statusCategory);
  const labels = mapping?.statusLabels === false ? [] : [label];
  const contentHash = computeContentHash({
    title: issue.title,
    description: issue.description,
    statusCategory: issue.statusCategory,
  });

  try {
    let ghIssue;
    if (existingLink && existingLink.issueNumber) {
      ghIssue = await githubClient.updateGithubIssue({
        installationId: installation.installationId,
        repoFullName,
        issueNumber: existingLink.issueNumber,
        statusLabel: mapping?.statusLabels === false ? null : label,
        patch: {
          title: issue.title,
          body: issue.description || '',
          state,
          ...(state_reason ? { state_reason } : {}),
        },
      });
    } else {
      ghIssue = await githubClient.createGithubIssue({
        installationId: installation.installationId,
        repoFullName,
        title: issue.title,
        body: issue.description || '',
        labels,
      });
    }

    // GitHub creates issues open. Save the number before closing so a retry only PATCHes.
    const needsClose = !existingLink?.issueNumber && state === 'closed';
    const data = {
      externalId: `${repoFullName}#${ghIssue.number}`,
      issueNumber: ghIssue.number,
      title: ghIssue.title || issue.title,
      url: ghIssue.html_url || `https://github.com/${repoFullName}/issues/${ghIssue.number}`,
      state: ghIssue.state || state,
      contentHash,
      syncError: needsClose ? 'GitHub issue closure pending' : null,
      lastSyncedAt: needsClose ? null : new Date(),
    };
    if (existingLink) {
      existingLink = await prisma.issueLink.update({ where: { id: existingLink.id }, data });
    } else {
      try {
        existingLink = await prisma.issueLink.create({
          data: {
            ...data,
            workspaceId,
            issueId: issue.id,
            provider: 'github',
            type: 'issue',
            repoFullName,
            metadata: { pushedBy: actorId || null },
          },
        });
      } catch (createErr) {
        if (createErr?.code !== 'P2002') throw createErr;
        const raced = await prisma.issueLink.findFirst({
          where: {
            workspaceId,
            provider: 'github',
            type: 'issue',
            OR: [{ issueId: issue.id, repoFullName }, { externalId: data.externalId }],
          },
        });
        if (!raced || raced.issueId !== issue.id) throw createErr;
        existingLink = await prisma.issueLink.update({ where: { id: raced.id }, data });
      }
    }

    if (needsClose) {
      const closed = await githubClient.updateGithubIssue({
        installationId: installation.installationId,
        repoFullName,
        issueNumber: ghIssue.number,
        patch: { state, state_reason },
      });
      existingLink = await prisma.issueLink.update({
        where: { id: existingLink.id },
        data: { state: closed.state, syncError: null, lastSyncedAt: new Date() },
      });
    }
    return serialize(existingLink);
  } catch (err) {
    const syncError = err.message || 'GitHub sync failed';
    const pendingExternalId = existingLink?.externalId || `${repoFullName}#pending:${issue.id}`;

    let failedLink;
    if (existingLink) {
      failedLink = await prisma.issueLink.update({
        where: { id: existingLink.id },
        data: { syncError },
      });
    } else {
      try {
        failedLink = await prisma.issueLink.create({
          data: {
            workspaceId,
            issueId: issue.id,
            provider: 'github',
            type: 'issue',
            externalId: pendingExternalId,
            repoFullName,
            issueNumber: null,
            title: issue.title,
            url: `https://github.com/${repoFullName}/issues`,
            state: 'pending',
            contentHash,
            syncError,
            lastSyncedAt: null,
            metadata: { pushedBy: actorId || null },
          },
        });
      } catch (createErr) {
        if (createErr?.code !== 'P2002') throw createErr;
        const raced = await prisma.issueLink.findFirst({
          where: {
            workspaceId,
            provider: 'github',
            type: 'issue',
            OR: [{ issueId: issue.id, repoFullName }, { externalId: pendingExternalId }],
          },
        });
        if (!raced) throw createErr;
        failedLink = await prisma.issueLink.update({
          where: { id: raced.id },
          data: { syncError },
        });
      }
    }

    return serialize(failedLink);
  }
}

export async function retryIssueGithubSync({ issueId, workspaceId, actorId, actorRole = 'member' }) {
  const isUUID = isValidUUID(issueId);
  const issue = await prisma.issue.findFirst({
    where: isUUID
      ? { id: issueId, workspaceId }
      : { identifier: issueId.toUpperCase(), workspaceId },
    include: { links: { where: { provider: 'github', type: 'issue' } } },
  });
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const targetLink =
    issue.links.find((l) => Boolean(l.syncError)) || issue.links[0] || null;
  if (!targetLink) {
    const error = new Error('No GitHub link found to retry for this issue');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return pushIssueToGithub({
    issueId: issue.id,
    workspaceId,
    repoFullName: targetLink.repoFullName,
    actorId,
    actorRole,
  });
}

export async function syncIssueUpdateToGithub({ issue }) {
  if (!issue?.id || !issue?.workspaceId) return;
  try {
    const links = await prisma.issueLink.findMany({
      where: {
        workspaceId: issue.workspaceId,
        issueId: issue.id,
        provider: 'github',
        type: 'issue',
      },
    });
    if (links.length === 0) return;

    const { state, state_reason, label: statusLabel } = mapOrbitalCategoryToGithub(
      issue.statusCategory
    );
    const contentHash = computeContentHash({
      title: issue.title,
      description: issue.description,
      statusCategory: issue.statusCategory,
    });

    for (const link of links) {
      const installation = await findSyncInstallation(issue.workspaceId, link.repoFullName);
      if (!installation) continue;

      const mapping = getRepoMapping(installation, link.repoFullName);
      if (mapping?.syncMode !== 'two_way') continue;
      if (!link.issueNumber) continue;
      if (link.contentHash === contentHash && !link.syncError) continue;

      const patch = {
        title: issue.title,
        body: issue.description || '',
        state,
        ...(state_reason ? { state_reason } : {}),
      };
      try {
        const ghIssue = await githubClient.updateGithubIssue({
          installationId: installation.installationId,
          repoFullName: link.repoFullName,
          issueNumber: link.issueNumber,
          statusLabel: mapping.statusLabels === false ? null : statusLabel,
          patch,
        });
        await prisma.issueLink.update({
          where: { id: link.id },
          data: {
            title: ghIssue?.title || issue.title,
            state: ghIssue?.state || state,
            contentHash,
            syncError: null,
            lastSyncedAt: new Date(),
          },
        });
      } catch (err) {
        await prisma.issueLink.update({
          where: { id: link.id },
          data: { syncError: err.message || 'GitHub update sync failed' },
        });
      }
    }
  } catch (err) {
    console.warn('Best-effort GitHub issue update sync skipped:', err.message);
  }
}

export async function syncIssueDeleteToGithub({ issue }) {
  if (!issue?.id || !issue?.workspaceId) return;
  try {
    for (const link of issue.links ?? []) {
      if (!link.issueNumber) continue;
      const installation = await findSyncInstallation(issue.workspaceId, link.repoFullName);
      if (getRepoMapping(installation, link.repoFullName)?.syncMode !== 'two_way') continue;
      const deleteBehavior = installation.settings?.deleteBehavior || 'unlink';
      if (deleteBehavior !== 'close_not_planned') continue;
      try {
        await githubClient.updateGithubIssue({
          installationId: installation.installationId,
          repoFullName: link.repoFullName,
          issueNumber: link.issueNumber,
          patch: {
            state: 'closed',
            state_reason: 'not_planned',
          },
        });
      } catch (err) {
        console.warn(`Failed to close GitHub issue ${link.externalId}:`, err.message);
      }
    }
  } catch (err) {
    console.warn('Best-effort GitHub delete sync skipped:', err.message);
  }
}

export async function syncCommentToGithub({ issue, comment, authorName }) {
  if (!issue?.id || !issue?.workspaceId || !comment?.body) return;
  try {
    const links = await prisma.issueLink.findMany({
      where: {
        workspaceId: issue.workspaceId,
        issueId: issue.id,
        provider: 'github',
        type: 'issue',
      },
    });

    const formatted = formatSyncedCommentBody(authorName, comment.body);

    for (const link of links) {
      const installation = await findSyncInstallation(issue.workspaceId, link.repoFullName);
      if (!installation) continue;
      const mapping = getRepoMapping(installation, link.repoFullName);
      if (mapping?.syncMode !== 'two_way') continue;
      if (!link.issueNumber) continue;

      try {
        await githubClient.createGithubComment({
          installationId: installation.installationId,
          repoFullName: link.repoFullName,
          issueNumber: link.issueNumber,
          body: formatted,
        });
      } catch (err) {
        await prisma.issueLink.update({
          where: { id: link.id },
          data: { syncError: err.message || 'GitHub comment sync failed' },
        });
      }
    }
  } catch (err) {
    console.warn('Best-effort GitHub comment sync skipped:', err.message);
  }
}

async function importSingleGithubIssue({ installation, repoFullName, teamId, ghIssue, fallbackCreatorId }) {
  const externalId = `${repoFullName}#${ghIssue.number}`;
  const existingLink = await prisma.issueLink.findUnique({
    where: {
      workspaceId_provider_type_externalId: {
        workspaceId: installation.workspaceId,
        provider: 'github',
        type: 'issue',
        externalId,
      },
    },
  });
  if (existingLink) {
    return { status: 'skipped', link: serialize(existingLink) };
  }

  const team = await prisma.team.findFirst({
    where: { id: teamId, workspaceId: installation.workspaceId },
    include: { statuses: { orderBy: { position: 'asc' } } },
  });
  if (!team) {
    const error = new Error('Mapped team not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const targetCategory = mapGithubToOrbitalCategory(
    ghIssue.state,
    ghIssue.state_reason,
    ghIssue.labels
  );
  const statusObj = findStatusForCategory(team.statuses, targetCategory);

  const mappedCreator = await resolveUserByGithubLogin(
    ghIssue.user?.login,
    installation.workspaceId
  );
  const creatorId = mappedCreator?.id || fallbackCreatorId || team.createdById;

  const firstAssigneeLogin = ghIssue.assignee?.login || ghIssue.assignees?.[0]?.login || null;
  const mappedAssignee = firstAssigneeLogin
    ? await resolveAssigneeByGithubLogin(firstAssigneeLogin, {
        workspaceId: installation.workspaceId, teamId: team.id,
      })
    : null;

  const contentHash = computeContentHash({
    title: ghIssue.title,
    description: ghIssue.body || '',
    statusCategory: targetCategory,
  });

  const metadata = {};
  if (ghIssue.updated_at) metadata.githubUpdatedAt = ghIssue.updated_at;
  if (ghIssue.user?.login && !mappedCreator) {
    metadata.unmappedCreator = `@${ghIssue.user.login}`;
  }
  if (firstAssigneeLogin && !mappedAssignee) {
    metadata.unmappedAssignee = `@${firstAssigneeLogin}`;
  }

  const result = await prisma.$transaction(async (tx) => {
    const teamRecord = await tx.team.update({
      where: { id: team.id },
      data: { issueCounter: { increment: 1 } },
    });

    const ghCreatedAt = parseGhDate(ghIssue.created_at);
    const ghUpdatedAt = parseGhDate(ghIssue.updated_at) || ghCreatedAt;
    const ghClosedAt = parseGhDate(ghIssue.closed_at);

    const issue = await tx.issue.create({
      data: {
        workspaceId: installation.workspaceId,
        teamId: team.id,
        sequenceNumber: teamRecord.issueCounter,
        identifier: `${teamRecord.key}-${teamRecord.issueCounter}`,
        title: (ghIssue.title || 'Untitled GitHub issue').slice(0, 250),
        description: ghIssue.body || '',
        statusName: statusObj?.name || 'Todo',
        statusCategory: statusObj?.category || targetCategory,
        statusId: statusObj?.id || null,
        priority: 'none',
        creatorId,
        assigneeId: mappedAssignee?.id || null,
        ...(ghCreatedAt ? { createdAt: ghCreatedAt } : {}),
        ...(ghUpdatedAt ? { updatedAt: ghUpdatedAt } : {}),
        completedAt: targetCategory === 'completed' ? (ghClosedAt || new Date()) : null,
      },
    });

    const link = await tx.issueLink.create({
      data: {
        workspaceId: installation.workspaceId,
        issueId: issue.id,
        provider: 'github',
        type: 'issue',
        externalId,
        repoFullName,
        issueNumber: ghIssue.number,
        title: ghIssue.title || '',
        url: ghIssue.html_url || `https://github.com/${repoFullName}/issues/${ghIssue.number}`,
        state: ghIssue.state || 'open',
        contentHash,
        syncError: null,
        lastSyncedAt: new Date(),
        metadata,
      },
    });

    return { issue, link };
  });

  return {
    status: 'imported',
    issue: serialize(result.issue),
    link: serialize(result.link),
  };
}

export async function importGithubIssues({
  workspaceId,
  repoFullName,
  teamId,
  includeClosed = false,
  actorId,
}) {
  const installation = await findInstallationForRepo(workspaceId, repoFullName, actorId);
  if (!installation) {
    const error = new Error(
      `No connected GitHub installation matches repository '${repoFullName}'`
    );
    error.statusCode = 404;
    error.code = 'GITHUB_NOT_CONNECTED';
    throw error;
  }

  const mapping = getRepoMapping(installation, repoFullName);
  const targetTeamId = mapping && (teamId || mapping.teamId);
  if (!targetTeamId) {
    const error = new Error('No team mapped for this repository');
    error.statusCode = 400;
    error.code = 'MISSING_TEAM_MAPPING';
    throw error;
  }

  await validateMappedTeams({ workspaceId, defaultTeamId: targetTeamId });
  const fallbackCreatorId = actorId;
  const rawIssues = await githubClient.listGithubIssues({
    installationId: installation.installationId,
    repoFullName,
    state: includeClosed ? 'all' : 'open',
  });

  // Filter out pull requests (GitHub /issues returns PRs too)
  const ghIssues = (rawIssues || []).filter((item) => !item.pull_request);

  let imported = 0;
  let skipped = 0;
  for (const ghIssue of ghIssues) {
    try {
      const outcome = await importSingleGithubIssue({
        installation,
        repoFullName,
        teamId: targetTeamId,
        ghIssue,
        fallbackCreatorId,
      });
      if (outcome.status === 'imported') imported++;
      else skipped++;
    } catch (err) {
      if (err?.code === 'P2002') {
        skipped++;
        continue;
      }
      throw err;
    }
  }

  return {
    repoFullName,
    teamId: targetTeamId,
    imported,
    skipped,
    total: ghIssues.length,
  };
}

export async function handleGithubWebhook({ event, payload }) {
  if (!payload || typeof payload !== 'object') {
    return { handled: false, reason: 'empty_payload' };
  }

  if (event === 'installation' && payload.action === 'deleted') {
    const installationId = payload.installation?.id
      ? String(payload.installation.id)
      : null;
    if (installationId) {
      await prisma.githubInstallation.deleteMany({
        where: { installationId },
      });
    }
    return { handled: true, event: 'installation.deleted' };
  }

  if (isBotEcho(payload.sender, undefined, payload)) {
    return { handled: false, reason: 'bot_echo' };
  }

  const installationId = payload.installation?.id
    ? String(payload.installation.id)
    : null;
  if (!installationId) {
    return { handled: false, reason: 'missing_installation_id' };
  }

  const installations = await prisma.githubInstallation.findMany({
    where: { installationId },
  });
  if (installations.length === 0) {
    return { handled: false, reason: 'unknown_installation' };
  }

  const repoFullName = payload.repository?.full_name;
  if (!repoFullName) {
    return { handled: false, reason: 'missing_repository' };
  }

  const mapped = installations.filter(inst => getRepoMapping(inst, repoFullName));
  const eligible = await Promise.all(mapped.map(inst => isWorkspaceAdmin(inst.workspaceId, inst.connectedById)));
  const targetInstallations = mapped.filter((_, index) => eligible[index]);
  if (targetInstallations.length === 0) {
    return { handled: false, reason: 'repo_not_mapped' };
  }

  const deliveries = await Promise.allSettled(targetInstallations.map((installation) =>
    handleWebhookForInstallation({ installation, event, payload, repoFullName })
  ));
  const failures = deliveries.flatMap((delivery, index) =>
    delivery.status === 'rejected'
      ? [{ workspaceId: targetInstallations[index].workspaceId, cause: delivery.reason }]
      : []
  );
  if (failures.length) {
    throw Object.assign(new Error('GitHub delivery failed for one or more workspaces. Redeliver the event.'), {
      statusCode: 503, code: 'GITHUB_DELIVERY_FAILED', cause: failures,
    });
  }
  const results = deliveries.map((delivery) => delivery.value);
  return results.length === 1 ? results[0] : { handled: results.some((r) => r.handled), results };
}

async function handleWebhookForInstallation({ installation, event, payload, repoFullName }) {
  const mapping = getRepoMapping(installation, repoFullName);
  if (mapping?.syncMode === 'off') {
    return { handled: false, reason: 'sync_disabled' };
  }

  if (event === 'issues' && payload.issue) {
    const ghIssue = payload.issue;
    const externalId = `${repoFullName}#${ghIssue.number}`;
    const existingLink = await prisma.issueLink.findUnique({
      where: {
        workspaceId_provider_type_externalId: {
          workspaceId: installation.workspaceId,
          provider: 'github',
          type: 'issue',
          externalId,
        },
      },
      include: {
        issue: {
          include: {
            team: { include: { statuses: { orderBy: { position: 'asc' } } } },
          },
        },
      },
    });

    const supportedActions = new Set([
      'opened',
      'edited',
      'closed',
      'reopened',
      'labeled',
      'unlabeled',
      'assigned',
      'unassigned',
    ]);
    if (!supportedActions.has(payload.action)) {
      return { handled: false, reason: 'ignored_action' };
    }

    if (!existingLink && payload.action === 'opened') {
      const targetTeamId = mapping.teamId;
      if (!targetTeamId) {
        return { handled: false, reason: 'no_team_mapping' };
      }
      const fallbackCreatorId = await resolveWorkspaceFallbackCreator(installation.workspaceId);
      const outcome = await importSingleGithubIssue({
        installation,
        repoFullName,
        teamId: targetTeamId,
        ghIssue,
        fallbackCreatorId,
      });
      return { handled: true, action: 'created', ...outcome };
    }

    if (existingLink && existingLink.issue) {
      // A redelivered open must never undo edits made after the first import.
      if (payload.action === 'opened') return { handled: false, reason: 'duplicate_content', externalId };
      const incomingUpdatedAt = parseGhDate(ghIssue.updated_at);
      const existingUpdatedAt = parseGhDate(existingLink.metadata?.githubUpdatedAt);
      if (incomingUpdatedAt && existingUpdatedAt && incomingUpdatedAt.getTime() < existingUpdatedAt.getTime()) {
        return { handled: false, reason: 'stale_event', externalId };
      }
      const description = ghIssue.body === undefined ? existingLink.issue.description : ghIssue.body ?? '';
      const targetCategory = mapGithubToOrbitalCategory(
        ghIssue.state,
        ghIssue.state_reason,
        ghIssue.labels
      );
      const contentHash = computeContentHash({
        title: ghIssue.title,
        description,
        statusCategory: targetCategory,
      });

      if (existingLink.contentHash === contentHash && description === existingLink.issue.description &&
          payload.action !== 'assigned' && payload.action !== 'unassigned') {
        return { handled: false, reason: 'duplicate_content', externalId };
      }

      // Titles, bodies and assignees say nothing about workflow. Only a state change or a managed
      // status label may move the issue, and never between statuses of the same category.
      const changesStatus = ['closed', 'reopened'].includes(payload.action) ||
        (['labeled', 'unlabeled'].includes(payload.action) && isStatusLabel(payload.label));
      const moves = changesStatus && targetCategory !== existingLink.issue.statusCategory;
      const statusObj = moves
        ? findStatusForCategory(existingLink.issue.team?.statuses || [], targetCategory)
        : null;

      const firstAssigneeLogin = ghIssue.assignee?.login || ghIssue.assignees?.[0]?.login || null;
      const mappedAssignee = firstAssigneeLogin
        ? await resolveAssigneeByGithubLogin(firstAssigneeLogin, {
            workspaceId: installation.workspaceId, teamId: existingLink.issue.teamId,
          })
        : null;

      const updatedMetadata = { ...(existingLink.metadata || {}) };
      if (ghIssue.updated_at) updatedMetadata.githubUpdatedAt = ghIssue.updated_at;
      if (firstAssigneeLogin && !mappedAssignee) {
        updatedMetadata.unmappedAssignee = `@${firstAssigneeLogin}`;
      } else {
        delete updatedMetadata.unmappedAssignee;
      }

      const issueUpdate = {
        title: (ghIssue.title || existingLink.issue.title).slice(0, 250),
        description,
        ...(statusObj && {
          statusCategory: statusObj.category,
          statusName: statusObj.name,
          statusId: statusObj.id,
          completedAt: statusObj.category === 'completed'
            ? parseGhDate(ghIssue.closed_at) || new Date()
            : null,
        }),
      };
      if (payload.action === 'assigned' || payload.action === 'unassigned') {
        issueUpdate.assigneeId = mappedAssignee?.id || null;
      }

      await prisma.$transaction([
        prisma.issue.update({
          where: { id: existingLink.issue.id },
          data: issueUpdate,
        }),
        prisma.issueLink.update({
          where: { id: existingLink.id },
          data: {
            title: ghIssue.title || existingLink.title,
            state: ghIssue.state || existingLink.state,
            contentHash,
            syncError: null,
            lastSyncedAt: new Date(),
            metadata: updatedMetadata,
          },
        }),
      ]);

      return { handled: true, action: 'updated', externalId };
    }

    return { handled: false, reason: 'link_not_found' };
  }

  if (event === 'issue_comment' && payload.action === 'created' && payload.issue && payload.comment) {
    const externalId = `${repoFullName}#${payload.issue.number}`;
    const existingLink = await prisma.issueLink.findUnique({
      where: {
        workspaceId_provider_type_externalId: {
          workspaceId: installation.workspaceId,
          provider: 'github',
          type: 'issue',
          externalId,
        },
      },
    });
    if (!existingLink) {
      return { handled: false, reason: 'link_not_found' };
    }

    if (!payload.comment.id) return { handled: false, reason: 'missing_comment_id' };
    const githubCommentId = String(payload.comment.id);
    // Older imports recorded only the most recent IDs in link metadata.
    const legacyIds = existingLink.metadata?.syncedCommentIds;
    if (Array.isArray(legacyIds) && legacyIds.includes(githubCommentId)) {
      return { handled: false, reason: 'duplicate_comment', externalId };
    }

    const mappedAuthor = await resolveUserByGithubLogin(
      payload.comment.user?.login,
      installation.workspaceId
    );
    const authorId =
      mappedAuthor?.id || (await resolveWorkspaceFallbackCreator(installation.workspaceId));

    const rawBody = payload.comment.body ?? '';
    const commentBody = mappedAuthor
      ? rawBody
      : `**@${payload.comment.user?.login || 'github'}** (via GitHub):\n\n${rawBody}`;

    const comment = await prisma.$transaction(async (tx) => {
      const receipt = await tx.githubCommentReceipt.createMany({
        data: [{ issueLinkId: existingLink.id, githubCommentId }],
        skipDuplicates: true,
      });
      if (!receipt.count) return null;
      return tx.comment.create({
        data: { issueId: existingLink.issueId, userId: authorId, body: commentBody },
      });
    });
    if (!comment) return { handled: false, reason: 'duplicate_comment', externalId };

    return { handled: true, action: 'comment_created', commentId: comment.id };
  }

  return {
    handled: false,
    reason: 'ignored_event',
  };
}

export async function buildGithubInstallUrl({ workspaceId, userId }) {
  const appSlug = (process.env.GITHUB_APP_SLUG || '').trim();
  if (!appSlug) {
    const error = new Error('GitHub App slug is not configured');
    error.statusCode = 503;
    error.code = 'GITHUB_NOT_CONFIGURED';
    throw error;
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true, slug: true },
  });
  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const state = signInstallState(
    {
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      userId,
    },
    env.SESSION_SECRET
  );

  return {
    url: `https://github.com/apps/${encodeURIComponent(appSlug)}/installations/new?state=${encodeURIComponent(state)}`,
  };
}

export async function buildGithubOAuthPickerUrl({ workspaceId, userId, callbackUrl }) {
  const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    const error = new Error(
      'GitHub OAuth credentials (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET) are not configured'
    );
    error.statusCode = 503;
    error.code = 'GITHUB_NOT_CONFIGURED';
    throw error;
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true, slug: true },
  });
  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const state = signInstallState(
    {
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      userId,
      mode: 'picker',
    },
    env.SESSION_SECRET
  );

  const params = new URLSearchParams({
    client_id: clientId,
    state,
    ...(callbackUrl ? { redirect_uri: callbackUrl } : {}),
  });
  return {
    url: `https://github.com/login/oauth/authorize?${params.toString()}`,
  };
}

export async function getVerifiedPickerInstallations({ workspaceId, userId, picker }) {
  const payload = verifyPickerToken(picker, env.SESSION_SECRET);
  if (!payload || payload.workspaceId !== workspaceId || payload.userId !== userId) {
    const error = new Error('GitHub verification session is invalid or expired. Start again.');
    error.statusCode = 401;
    error.code = 'INVALID_PICKER_TOKEN';
    throw error;
  }
  const existing = await prisma.githubInstallation.findMany({
    where: { workspaceId }, select: { installationId: true, connectedById: true },
  });
  const others = existing.filter(row => row.connectedById && row.connectedById !== userId);
  const active = await Promise.all(others.map(row => isWorkspaceAdmin(workspaceId, row.connectedById)));
  const unavailable = new Set(others.filter((_, index) => active[index]).map(row => row.installationId));
  return { installations: payload.installations.filter(row => !unavailable.has(row.installationId)) };
}

export async function connectVerifiedInstallation({ workspaceId, userId, picker, installationId }) {
  const payload = verifyPickerToken(picker, env.SESSION_SECRET);
  if (!payload || payload.workspaceId !== workspaceId || payload.userId !== userId) {
    const error = new Error('GitHub verification session is invalid or expired. Start again.');
    error.statusCode = 401;
    error.code = 'INVALID_PICKER_TOKEN';
    throw error;
  }

  const normalizedId = String(installationId || '').trim();
  const matched = payload.installations.find(
    (inst) => String(inst.installationId) === normalizedId
  );
  if (!matched) {
    const error = new Error('Selected GitHub installation is not in your verified account list');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  return connectWorkspaceGithub({
    workspaceId,
    userId,
    installationId: normalizedId,
    accountLogin: matched.accountLogin,
  });
}

export async function handleGithubInstallCallback({
  installationId,
  code,
  state,
  setupAction,
  oauthError,
  callbackUrl,
}) {
  const baseOrigin = env.WEB_ORIGIN.replace(/\/+$/, '');
  const fallbackError = (reason) => ({
    redirectUrl: `${baseOrigin}/settings/integrations?github=error&reason=${reason}`,
  });

  const payload = verifyInstallState(state, env.SESSION_SECRET);
  if (!payload) {
    return fallbackError('invalid_state');
  }

  const wsRedirect = (query) => ({
    redirectUrl: `${baseOrigin}/${encodeURIComponent(payload.workspaceSlug)}/settings/integrations?${query}`,
  });

  if (setupAction === 'request') {
    return wsRedirect('github=error&reason=approval_required');
  }

  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: payload.workspaceId,
        userId: payload.userId,
      },
    },
    select: { role: true },
  });
  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return wsRedirect('github=error&reason=forbidden');
  }

  // OAuth account-picker flow: exchange code once, discard token, return signed list
  if (payload.mode === 'picker') {
    if (oauthError === 'access_denied') return wsRedirect('github=error&reason=oauth_cancelled');
    if (oauthError === 'redirect_uri_mismatch') return wsRedirect('github=error&reason=oauth_redirect_mismatch');
    if (oauthError || !code) return wsRedirect('github=error&reason=oauth_failed');
    try {
      const userAccessToken = await githubClient.exchangeGithubOAuthCode({
        code: String(code),
        redirectUri: callbackUrl,
      });
      const installations = await githubClient.listUserInstallations(userAccessToken);
      const pickerToken = signPickerToken(
        {
          workspaceId: payload.workspaceId,
          userId: payload.userId,
          installations,
        },
        env.SESSION_SECRET
      );
      return wsRedirect(`github=pick&picker=${encodeURIComponent(pickerToken)}`);
    } catch (error) {
      if (error.code === 'GITHUB_REDIRECT_MISMATCH') return wsRedirect('github=error&reason=oauth_redirect_mismatch');
      return wsRedirect('github=error&reason=oauth_failed');
    }
  }

  // An installation callback alone does not prove who controls the GitHub account.
  if (!installationId) return wsRedirect('github=error&reason=github_error');
  try {
    const { url } = await buildGithubOAuthPickerUrl({
      workspaceId: payload.workspaceId, userId: payload.userId, callbackUrl,
    });
    return { redirectUrl: url };
  } catch {
    return wsRedirect('github=error&reason=oauth_failed');
  }
}

export async function listWorkspaceGithubRepos(workspaceId, actorId) {
  const installations = await getWorkspaceInstallations(workspaceId, actorId);
  if (installations.length === 0) {
    const error = new Error('GitHub integration is not connected for this workspace');
    error.statusCode = 404;
    error.code = 'GITHUB_NOT_CONNECTED';
    throw error;
  }

  const settled = await Promise.allSettled(
    installations.map(async (inst) => {
      const repos = await githubClient.listInstallationRepositories(inst.installationId);
      return repos.filter(repo => belongsToAccount(inst, repo.fullName)).map((repo) => ({
        ...repo,
        installationId: inst.installationId,
        accountLogin: inst.accountLogin,
      }));
    })
  );

  const byFullName = new Map();
  const errors = [];
  let hadSuccess = false;
  for (let i = 0; i < settled.length; i++) {
    const result = settled[i];
    const inst = installations[i];
    if (result.status === 'fulfilled') {
      hadSuccess = true;
      for (const repo of result.value) {
        if (!byFullName.has(repo.fullName)) {
          byFullName.set(repo.fullName, repo);
        }
      }
    } else {
      errors.push({
        installationId: inst.installationId,
        accountLogin: inst.accountLogin,
        message: result.reason?.message || 'Failed to load repositories',
      });
    }
  }

  if (!hadSuccess) {
    const firstFailure = settled.find((r) => r.status === 'rejected');
    throw firstFailure?.reason || new Error('Failed to load GitHub repositories');
  }

  const repos = [...byFullName.values()].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' })
  );
  return { repos, errors };
}
