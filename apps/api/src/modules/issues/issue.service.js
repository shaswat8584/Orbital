import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { recordActivity } from '../activities/activity.service.js';
import { createNotification } from '../notifications/notification.service.js';
import {
  pushIssueToGithub,
  syncIssueDeleteToGithub,
  syncIssueUpdateToGithub,
} from '../integrations/github/github.service.js';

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
    const assigneeMembership = await prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: data.assigneeId,
        },
      },
    });

    if (!assigneeMembership) {
      const error = new Error('Assignee must be an active member of this workspace');
      error.statusCode = 400;
      error.code = 'INVALID_ASSIGNEE';
      throw error;
    }
  }

  // Validate project if provided
  if (data.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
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

  // Validate labels if provided
  let validatedLabelIds = [];
  if (data.labelIds && data.labelIds.length > 0) {
    const validLabels = await prisma.label.findMany({
      where: {
        id: { in: data.labelIds },
        workspaceId,
        OR: [{ teamId: null }, { teamId }],
      },
    });

    if (validLabels.length !== data.labelIds.length) {
      const error = new Error('One or more selected labels are invalid or not accessible');
      error.statusCode = 400;
      error.code = 'INVALID_LABELS';
      throw error;
    }
    validatedLabelIds = validLabels.map((l) => l.id);
  }

  // Atomic counter increment and issue creation
  const [, issue] = await prisma.$transaction(async (tx) => {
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
  }, { maxWait: 15000, timeout: 30000 });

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

  // Best-effort outbound GitHub sync on create when requested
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
    } catch (err) {
      if (err?.statusCode === 403 || err?.code === 'FORBIDDEN') {
        throw err;
      }
      console.warn('Best-effort GitHub issue creation sync failed:', err.message);
    }
  }

  return formatIssueOutput(issue);
}

export async function getIssueById(issueId, workspaceId) {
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

  return formatIssueOutput(issue);
}

export async function updateIssue(issueId, workspaceId, updates, actorId = null) {
  const isUUID = isValidUUID(issueId);
  const where = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await prisma.issue.findFirst({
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

  if (updates.title !== undefined && updates.title !== issue.title) {
    const oldTitle = issue.title;
    data.title = updates.title.trim();
    await recordActivity({
      workspaceId,
      issueId: issue.id,
      actorId,
      action: 'issue.title_changed',
      changes: { before: oldTitle, after: updates.title },
    });
  }

  if (updates.description !== undefined && updates.description !== issue.description) {
    const oldDesc = issue.description || '';
    data.description = updates.description;
    await recordActivity({
      workspaceId,
      issueId: issue.id,
      actorId,
      action: 'issue.description_changed',
      changes: { before: oldDesc.slice(0, 100), after: (updates.description || '').slice(0, 100) },
    });
  }

  if (updates.priority !== undefined && updates.priority !== issue.priority) {
    const oldPriority = issue.priority;
    data.priority = updates.priority;
    await recordActivity({
      workspaceId,
      issueId: issue.id,
      actorId,
      action: 'issue.priority_changed',
      changes: { before: oldPriority, after: updates.priority },
    });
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
        const assigneeMembership = await prisma.workspaceMembership.findUnique({
          where: {
            workspaceId_userId: {
              workspaceId,
              userId: updates.assigneeId,
            },
          },
        });
        if (!assigneeMembership) {
          const error = new Error('Assignee must be an active member of this workspace');
          error.statusCode = 400;
          error.code = 'INVALID_ASSIGNEE';
          throw error;
        }
        data.assigneeId = updates.assigneeId;
      }

      await recordActivity({
        workspaceId,
        issueId: issue.id,
        actorId,
        action: 'issue.assignee_changed',
        changes: { before: currentAssigneeStr, after: newAssigneeStr },
      });

      if (updates.assigneeId && updates.assigneeId !== actorId) {
        await createNotification({
          workspaceId,
          recipientId: updates.assigneeId,
          actorId,
          type: 'issue.assigned',
          resourceType: 'issue',
          resourceId: issue.id,
          title: `Assigned to ${issue.identifier}`,
          body: `You were assigned to "${issue.title}"`,
        });
      }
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

      await recordActivity({
        workspaceId,
        issueId: issue.id,
        actorId,
        action: 'issue.status_changed',
        changes: { before: oldStatus, after: matched.name },
      });
    }
  }

  if (updates.labelIds !== undefined) {
    const validLabels = await prisma.label.findMany({
      where: {
        id: { in: updates.labelIds },
        workspaceId,
        OR: [{ teamId: null }, { teamId: issue.teamId }],
      },
    });

    if (validLabels.length !== updates.labelIds.length) {
      const error = new Error('One or more selected labels are invalid or not accessible');
      error.statusCode = 400;
      error.code = 'INVALID_LABELS';
      throw error;
    }

    const oldLabels = (issue.labels || []).map((l) => l.id);
    data.labels = {
      set: updates.labelIds.map((id) => ({ id })),
    };

    await recordActivity({
      workspaceId,
      issueId: issue.id,
      actorId,
      action: 'issue.labels_changed',
      changes: { before: oldLabels, after: updates.labelIds },
    });
  }

  if (updates.projectId !== undefined) {
    const currentProjectStr = issue.projectId || null;
    const newProjectStr = updates.projectId || null;

    if (currentProjectStr !== newProjectStr) {
      if (updates.projectId === null) {
        data.projectId = null;
      } else {
        const project = await prisma.project.findUnique({
          where: { id: updates.projectId },
        });
        if (!project || project.workspaceId !== workspaceId) {
          const error = new Error('Project not found or does not belong to this workspace');
          error.statusCode = 400;
          error.code = 'PROJECT_WORKSPACE_MISMATCH';
          throw error;
        }
        if (project.teamId && project.teamId !== issue.teamId) {
          const error = new Error('Project belongs to a different team');
          error.statusCode = 400;
          error.code = 'PROJECT_TEAM_MISMATCH';
          throw error;
        }
        data.projectId = updates.projectId;
      }

      await recordActivity({
        workspaceId,
        issueId: issue.id,
        actorId,
        action: 'issue.project_changed',
        changes: { before: currentProjectStr, after: newProjectStr },
      });
    }
  }

  const updatedIssue = await prisma.issue.update({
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

  // Best-effort outbound GitHub sync on update
  await syncIssueUpdateToGithub({ issue: updatedIssue });

  return formatIssueOutput(updatedIssue);
}

export async function deleteIssue(issueId, workspaceId) {
  const isUUID = isValidUUID(issueId);
  const where = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await prisma.issue.findFirst({ where });
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // Best-effort outbound GitHub delete handling (before local delete removes IssueLink cascade)
  await syncIssueDeleteToGithub({ issue });

  await prisma.issue.delete({
    where: { id: issue.id },
  });

  return { success: true };
}

export async function listIssues({
  workspaceId,
  teamId,
  filters = {},
  pagination = {},
  sort = '-updatedAt',
}) {
  const where = { workspaceId };

  if (teamId) {
    where.teamId = teamId;
  }

  if (filters.status) {
    where.statusName = filters.status;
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
      orderBy,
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
    data: issues.map(formatIssueOutput),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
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
