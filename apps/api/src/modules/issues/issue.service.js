import prisma from '../../database/prisma.js';
import { runTransaction } from '../../database/transaction.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { recordActivity } from '../activities/activity.service.js';
import { createNotification } from '../notifications/notification.service.js';
import {
  assertAssignable,
  assertTeamAccess,
  getVisibleTeamIds,
  teamWhere,
} from '../../access/teamAccess.js';
import { redactLinksOnIssues } from '../integrations/github/github.visibility.js';
import {
  pushIssueToGithub,
  syncIssueDeleteToGithub,
  syncIssueUpdateToGithub,
} from '../integrations/github/github.service.js';

async function validateProjectTeam(tx, projectId, workspaceId, teamId) {
  const project = await tx.project.findUnique({
    where: { id: projectId },
  });

  if (!project || project.workspaceId !== workspaceId) {
    const error = new Error('Project not found or does not belong to this workspace');
    error.statusCode = 400;
    error.code = 'PROJECT_WORKSPACE_MISMATCH';
    throw error;
  }
  if (project.teamId && project.teamId !== teamId) {
    const error = new Error('Project belongs to a different team');
    error.statusCode = 400;
    error.code = 'PROJECT_TEAM_MISMATCH';
    throw error;
  }
}

export async function createIssue({ workspaceId, teamId, creatorId, actorRole = 'member', data }) {
  const team = await prisma.team.findFirst({
    where: { id: teamId, workspaceId },
    include: { statuses: { orderBy: { position: 'asc' } } },
  });

  if (!team) {
    const error = new Error('Team not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await assertTeamAccess({ workspaceId, teamId, userId: creatorId });

  // Determine status, statusCategory, and statusId
  let targetStatus = data.status;
  let statusCategory = 'unstarted';
  let statusId = null;

  if (targetStatus) {
    const matched = team.statuses.find(
      (s) => s.name.toLowerCase() === targetStatus.toLowerCase()
    );
    if (!matched) {
      const error = new Error(
        `Status '${targetStatus}' is not valid for team '${team.name}'. Available: ${team.statuses.map((s) => s.name).join(', ')}`
      );
      error.statusCode = 400;
      error.code = 'INVALID_STATUS';
      throw error;
    }
    targetStatus = matched.name;
    statusCategory = matched.category;
    statusId = matched.id;
  } else {
    const defaultStatus =
      team.statuses.find((s) => s.category === 'unstarted') || team.statuses[0];
    targetStatus = defaultStatus ? defaultStatus.name : 'Todo';
    statusCategory = defaultStatus ? defaultStatus.category : 'unstarted';
    statusId = defaultStatus ? defaultStatus.id : null;
  }

  // Validate assignee if provided
  if (data.assigneeId) {
    await assertAssignable({
      workspaceId, teamId, userId: data.assigneeId, code: 'INVALID_ASSIGNEE', subject: 'Assignee',
    });
  }

  // Validate labels if provided
  let validatedLabelIds = [];
  if (data.labelIds && data.labelIds.length > 0) {
    const uniqueLabelIds = [...new Set(data.labelIds)];
    const validLabels = await prisma.label.findMany({
      where: {
        id: { in: uniqueLabelIds },
        workspaceId,
        OR: [{ teamId: null }, { teamId }],
      },
    });

    if (validLabels.length !== uniqueLabelIds.length) {
      const error = new Error('One or more selected labels are invalid or not accessible');
      error.statusCode = 400;
      error.code = 'INVALID_LABELS';
      throw error;
    }
    validatedLabelIds = validLabels.map((l) => l.id);
  }

  // Atomic counter increment and issue creation
  const [, issue] = await runTransaction(async (tx) => {
    if (data.projectId) await validateProjectTeam(tx, data.projectId, workspaceId, teamId);
    const teamRecord = await tx.team.update({
      where: { id: teamId },
      data: { issueCounter: { increment: 1 } },
    });

    const sequence = teamRecord.issueCounter;
    const identifier = `${teamRecord.key}-${sequence}`;

    const newIssue = await tx.issue.create({
      data: {
        workspaceId,
        teamId,
        sequenceNumber: sequence,
        identifier,
        title: data.title.trim(),
        description: data.description || '',
        statusName: targetStatus,
        statusCategory,
        statusId,
        priority: data.priority || 'none',
        creatorId,
        assigneeId: data.assigneeId || null,
        projectId: data.projectId || null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        completedAt: statusCategory === 'completed' ? new Date() : null,
        labels: validatedLabelIds.length > 0 ? {
          connect: validatedLabelIds.map((id) => ({ id })),
        } : undefined,
      },
      include: {
        creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
        assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
        team: { select: { id: true, name: true, key: true, statuses: true } },
        project: { select: { id: true, name: true, status: true, targetDate: true } },
        labels: { select: { id: true, name: true, color: true, teamId: true } },
        links: true,
      },
    });

    return [teamRecord, newIssue];
  }, { maxWait: 15000, timeout: 30000, ...(data.projectId && { isolationLevel: 'Serializable' }) });

  // Best-effort outbound GitHub sync on create when requested
  let githubSyncFailed = false;
  if (data.syncToGithub && data.githubRepo) {
    try {
      const link = await pushIssueToGithub({
        issueId: issue.id,
        workspaceId,
        repoFullName: data.githubRepo,
        actorId: creatorId,
        actorRole,
      });
      issue.links = link ? [link] : [];
      githubSyncFailed = Boolean(link?.syncError);
    } catch (err) {
      if (err?.statusCode === 403 || err?.code === 'FORBIDDEN') {
        await prisma.issue.delete({ where: { id: issue.id } }).catch(() => {});
        throw err;
      }
      githubSyncFailed = true;
      console.warn('Best-effort GitHub issue creation sync failed:', err.message);
    }
  }

  // Record audit activity
  await recordActivity({
    workspaceId,
    issueId: issue.id,
    actorId: creatorId,
    action: 'issue.created',
    changes: {
      identifier: issue.identifier,
      title: issue.title,
      status: targetStatus,
      priority: issue.priority,
    },
  });

  // Notify assignee if not the creator
  if (issue.assigneeId && issue.assigneeId !== creatorId) {
    await createNotification({
      workspaceId,
      recipientId: issue.assigneeId,
      actorId: creatorId,
      type: 'issue.assigned',
      resourceType: 'issue',
      resourceId: issue.id,
      title: `Assigned to ${issue.identifier}`,
      body: `You were assigned to "${issue.title}"`,
    });
  }

  const presented = await presentIssue(issue, creatorId);
  // The issue is saved, so this is a warning and not a failure.
  return githubSyncFailed ? { ...presented, githubSyncFailed } : presented;
}

export async function getIssueById(issueId, workspaceId, userId) {
  const isUUID = isValidUUID(issueId);
  const where = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await prisma.issue.findFirst({
    where,
    include: {
      creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      team: {
        select: {
          id: true,
          name: true,
          key: true,
          statuses: { orderBy: { position: 'asc' } },
        },
      },
      project: { select: { id: true, name: true, status: true, targetDate: true } },
      labels: { select: { id: true, name: true, color: true, teamId: true } },
      links: true,
    },
  });

  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return presentIssue(issue, userId);
}

export async function updateIssue(issueId, workspaceId, updates, actorId = null) {
  const updatedIssue = await runTransaction(
    (tx) => updateIssueRecord(tx, issueId, workspaceId, updates, actorId),
    // Project attachment races with project moves. Other edits only need a stable issue snapshot.
    { isolationLevel: updates.projectId ? 'Serializable' : 'RepeatableRead', maxWait: 15000, timeout: 30000 }
  );
  await syncIssueUpdateToGithub({ issue: updatedIssue });
  return presentIssue(updatedIssue, actorId);
}

async function updateIssueRecord(tx, issueId, workspaceId, updates, actorId) {
  const isUUID = isValidUUID(issueId);
  const where = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await tx.issue.findFirst({
    where,
    include: {
      team: { include: { statuses: true } },
      labels: true,
    },
  });

  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const data = {};
  const activities = [];
  const track = (action, before, after) => activities.push({ action, changes: { before, after } });

  if (updates.title !== undefined && updates.title.trim() !== issue.title) {
    data.title = updates.title.trim();
    track('issue.title_changed', issue.title, data.title);
  }

  if (updates.description !== undefined && updates.description !== issue.description) {
    const oldDesc = issue.description || '';
    data.description = updates.description;
    track('issue.description_changed', oldDesc.slice(0, 100), (updates.description || '').slice(0, 100));
  }

  if (updates.priority !== undefined && updates.priority !== issue.priority) {
    data.priority = updates.priority;
    track('issue.priority_changed', issue.priority, data.priority);
  }

  if (updates.dueDate !== undefined) {
    data.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }

  if (updates.assigneeId !== undefined) {
    const currentAssigneeStr = issue.assigneeId || null;
    const newAssigneeStr = updates.assigneeId || null;

    if (currentAssigneeStr !== newAssigneeStr) {
      if (updates.assigneeId === null) {
        data.assigneeId = null;
      } else {
        await assertAssignable({
          workspaceId,
          teamId: issue.teamId,
          userId: updates.assigneeId,
          code: 'INVALID_ASSIGNEE',
          subject: 'Assignee',
        }, tx);
        data.assigneeId = updates.assigneeId;
      }

      track('issue.assignee_changed', currentAssigneeStr, newAssigneeStr);
    }
  }

  if (updates.status !== undefined) {
    const matched = issue.team.statuses.find(
      (s) => s.name.toLowerCase() === updates.status.toLowerCase()
    );
    if (!matched) {
      const error = new Error(`Status '${updates.status}' is not valid for this team`);
      error.statusCode = 400;
      error.code = 'INVALID_STATUS';
      throw error;
    }

    if (matched.name !== issue.statusName) {
      const oldStatus = issue.statusName;
      data.statusName = matched.name;
      data.statusCategory = matched.category;
      data.statusId = matched.id;

      if (matched.category === 'completed' && !issue.completedAt) {
        data.completedAt = new Date();
      } else if (matched.category !== 'completed') {
        data.completedAt = null;
      }

      track('issue.status_changed', oldStatus, matched.name);
    }
  }

  if (updates.labelIds !== undefined) {
    const uniqueLabelIds = [...new Set(updates.labelIds)];
    const validLabels = await tx.label.findMany({
      where: {
        id: { in: uniqueLabelIds },
        workspaceId,
        OR: [{ teamId: null }, { teamId: issue.teamId }],
      },
    });

    if (validLabels.length !== uniqueLabelIds.length) {
      const error = new Error('One or more selected labels are invalid or not accessible');
      error.statusCode = 400;
      error.code = 'INVALID_LABELS';
      throw error;
    }

    const oldLabels = (issue.labels || []).map((l) => l.id);
    if (oldLabels.length !== uniqueLabelIds.length || oldLabels.some((id) => !uniqueLabelIds.includes(id))) {
      data.labels = { set: uniqueLabelIds.map((id) => ({ id })) };
      track('issue.labels_changed', oldLabels, uniqueLabelIds);
    }
  }

  if (updates.projectId !== undefined && updates.projectId !== issue.projectId) {
    if (updates.projectId) await validateProjectTeam(tx, updates.projectId, workspaceId, issue.teamId);
    data.projectId = updates.projectId;
    track('issue.project_changed', issue.projectId || null, data.projectId);
  }

  const updatedIssue = await tx.issue.update({
    where: { id: issue.id },
    data,
    include: {
      creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      team: {
        select: {
          id: true,
          name: true,
          key: true,
          statuses: { orderBy: { position: 'asc' } },
        },
      },
      project: { select: { id: true, name: true, status: true, targetDate: true } },
      labels: { select: { id: true, name: true, color: true, teamId: true } },
      links: true,
    },
  });

  for (const activity of activities) {
    await recordActivity({ issueId: issue.id, actorId, ...activity }, tx);
  }
  if (data.assigneeId && data.assigneeId !== actorId) {
    await createNotification({
      workspaceId,
      recipientId: data.assigneeId,
      actorId,
      type: 'issue.assigned',
      resourceType: 'issue',
      resourceId: issue.id,
      title: `Assigned to ${updatedIssue.identifier}`,
      body: `You were assigned to "${updatedIssue.title}"`,
    }, tx);
  }
  return updatedIssue;
}

export async function deleteIssue(issueId, workspaceId) {
  const isUUID = isValidUUID(issueId);
  const where = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  // Capture the links before the cascade, but never close a remote issue on a failed delete.
  const issue = await prisma.issue.findFirst({
    where,
    include: { links: { where: { workspaceId, provider: 'github', type: 'issue' } } },
  });
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.issue.delete({
    where: { id: issue.id },
  });
  await syncIssueDeleteToGithub({ issue });

  return { success: true };
}

export async function listIssues({
  workspaceId,
  userId,
  teamId,
  filters = {},
  pagination = {},
  sort = '-updatedAt',
}) {
  const where = { workspaceId };
  // AND keeps a requested team inside the caller's own teams.
  where.AND = [teamWhere(await getVisibleTeamIds({ workspaceId, userId }))];

  if (teamId) {
    where.teamId = teamId;
  }

  if (filters.status) {
    where.statusName = { equals: filters.status, mode: 'insensitive' };
  }

  if (filters.statusCategory) {
    where.statusCategory = filters.statusCategory;
  }

  if (filters.priority) {
    where.priority = filters.priority;
  }

  if (filters.assigneeId) {
    where.assigneeId = filters.assigneeId === 'unassigned' ? null : filters.assigneeId;
  }

  if (filters.labelId) {
    where.labels = { some: { id: filters.labelId } };
  }

  if (filters.projectId) {
    where.projectId = filters.projectId;
  }

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: 'insensitive' } },
      { identifier: { contains: filters.q, mode: 'insensitive' } },
    ];
  }

  // Parse sorting
  let orderBy = { updatedAt: 'desc' };
  if (typeof sort === 'string') {
    const isDesc = sort.startsWith('-');
    const field = isDesc ? sort.slice(1) : sort;
    if (['createdAt', 'updatedAt', 'title', 'identifier', 'priority'].includes(field)) {
      orderBy = { [field]: isDesc ? 'desc' : 'asc' };
    }
  }

  const page = pagination.page || 1;
  const limit = pagination.limit || 50;
  const skip = (page - 1) * limit;

  const [total, issues] = await Promise.all([
    prisma.issue.count({ where }),
    prisma.issue.findMany({
      where,
      orderBy: [orderBy, { id: 'asc' }],
      skip,
      take: limit,
      include: {
        creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
        assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
        team: { select: { id: true, name: true, key: true } },
        project: { select: { id: true, name: true, status: true, targetDate: true } },
        labels: { select: { id: true, name: true, color: true, teamId: true } },
        links: true,
      },
    }),
  ]);

  return {
    data: (await redactLinksOnIssues({ workspaceId, userId, issues })).map(formatIssueOutput),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function presentIssue(issue, userId) {
  const [visible] = await redactLinksOnIssues({
    workspaceId: issue.workspaceId, userId, issues: [issue],
  });
  return formatIssueOutput(visible);
}

function formatIssueOutput(issue) {
  const serialized = serialize(issue);
  if (serialized.statusName) {
    serialized.status = serialized.statusName;
  }
  if (serialized.sequenceNumber && serialized.sequence === undefined) {
    serialized.sequence = serialized.sequenceNumber;
  }
  // Ensure backward compatibility fields expected by frontend and tests
  if (serialized.creator) {
    serialized.creatorId = serialized.creator;
  }
  if (serialized.assignee) {
    serialized.assigneeId = serialized.assignee;
  }
  if (serialized.team) {
    serialized.teamId = serialized.team;
  }
  if (serialized.project) {
    serialized.projectId = serialized.project;
  }
  if (serialized.labels) {
    serialized.labelIds = serialized.labels;
  }
  return serialized;
}
