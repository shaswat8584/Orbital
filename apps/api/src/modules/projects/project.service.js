import prisma from '../../database/prisma.js';
import { runTransaction } from '../../database/transaction.js';
import { serialize } from '../../database/utils.js';
import {
  assertAssignable,
  assertTeamAccess,
  getVisibleTeamIds,
  optionalTeamWhere,
} from '../../access/teamAccess.js';

export async function calculateProjectStats(projectId) {
  const grouped = await prisma.issue.groupBy({
    by: ['statusCategory'],
    where: { projectId },
    _count: { _all: true },
  });

  let completedIssues = 0;
  let startedIssues = 0;
  let unstartedIssues = 0;
  let backlogIssues = 0;
  let canceledIssues = 0;

  for (const row of grouped) {
    const count = row._count._all;
    if (row.statusCategory === 'completed') completedIssues = count;
    else if (row.statusCategory === 'started') startedIssues = count;
    else if (row.statusCategory === 'unstarted') unstartedIssues = count;
    else if (row.statusCategory === 'backlog') backlogIssues = count;
    else if (row.statusCategory === 'canceled') canceledIssues = count;
  }

  const totalIssues =
    completedIssues + startedIssues + unstartedIssues + backlogIssues + canceledIssues;
  const progressPercentage =
    totalIssues > 0 ? Math.round((completedIssues / totalIssues) * 100) : 0;

  return {
    totalIssues,
    completedIssues,
    startedIssues,
    unstartedIssues,
    backlogIssues,
    canceledIssues,
    progressPercentage,
  };
}

export async function createProject({ workspaceId, data, createdBy }) {
  if (data.teamId) {
    const team = await prisma.team.findFirst({
      where: { id: data.teamId, workspaceId },
    });
    if (!team) {
      const error = new Error('Team not found or does not belong to this workspace');
      error.statusCode = 400;
      error.code = 'INVALID_TEAM';
      throw error;
    }
    await assertTeamAccess({ workspaceId, teamId: team.id, userId: createdBy });
  }

  if (data.ownerId) {
    await assertAssignable({
      workspaceId, teamId: data.teamId, userId: data.ownerId, code: 'INVALID_OWNER', subject: 'Owner',
    });
  }

  const existing = await prisma.project.findFirst({
    where: {
      workspaceId,
      teamId: data.teamId || null,
      name: { equals: data.name.trim(), mode: 'insensitive' },
    },
  });

  if (existing) {
    const error = new Error(`A project named '${data.name}' already exists in this team`);
    error.statusCode = 409;
    error.code = 'DUPLICATE_PROJECT_NAME';
    throw error;
  }

  const project = await prisma.project.create({
    data: {
      workspaceId,
      teamId: data.teamId || null,
      name: data.name.trim(),
      description: data.description || '',
      status: data.status || 'planned',
      ownerId: data.ownerId || null,
      createdById: createdBy,
      targetDate: data.targetDate ? new Date(data.targetDate) : null,
      completedAt: data.status === 'completed' ? new Date() : null,
    },
    include: {
      team: { select: { id: true, name: true, key: true } },
      owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
      createdBy: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  const stats = await calculateProjectStats(project.id);

  return {
    ...formatProject(project),
    stats,
  };
}

export async function getProject(projectId, workspaceId) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, workspaceId },
    include: {
      team: { select: { id: true, name: true, key: true } },
      owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
      createdBy: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  if (!project) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const stats = await calculateProjectStats(project.id);

  return {
    ...formatProject(project),
    stats,
  };
}

// The allowed values come from listProjectsQuerySchema.
function projectOrder(sort = '-updatedAt') {
  const field = sort.replace(/^-/, '');
  const direction = sort.startsWith('-') ? 'desc' : 'asc';
  // Projects without a target date go last in both directions.
  return { [field]: field === 'targetDate' ? { sort: direction, nulls: 'last' } : direction };
}

export async function listProjects({ workspaceId, userId, query = {} }) {
  const where = { workspaceId };
  where.AND = [optionalTeamWhere(await getVisibleTeamIds({ workspaceId, userId }))];

  if (query.teamId) {
    where.teamId = query.teamId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.ownerId) {
    where.ownerId = query.ownerId;
  }

  if (query.q) {
    where.name = { contains: query.q, mode: 'insensitive' };
  }

  const page = query.page || 1;
  const limit = query.limit || 50;
  const skip = (page - 1) * limit;

  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where,
      orderBy: [projectOrder(query.sort), { id: 'asc' }],
      skip,
      take: limit,
      include: {
        team: { select: { id: true, name: true, key: true } },
        owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
        createdBy: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    }),
    prisma.project.count({ where }),
  ]);

  const statsByProject = new Map();
  const projectIds = projects.map((p) => p.id);

  if (projectIds.length > 0) {
    const grouped = await prisma.issue.groupBy({
      by: ['projectId', 'statusCategory'],
      where: { projectId: { in: projectIds } },
      _count: { _all: true },
    });

    for (const row of grouped) {
      let counts = statsByProject.get(row.projectId);
      if (!counts) {
        counts = {
          completedIssues: 0,
          startedIssues: 0,
          unstartedIssues: 0,
          backlogIssues: 0,
          canceledIssues: 0,
        };
        statsByProject.set(row.projectId, counts);
      }
      const key = `${row.statusCategory}Issues`;
      if (key in counts) counts[key] += row._count._all;
    }
  }

  const projectsWithStats = projects.map((p) => {
    const counts = statsByProject.get(p.id) || {
      completedIssues: 0,
      startedIssues: 0,
      unstartedIssues: 0,
      backlogIssues: 0,
      canceledIssues: 0,
    };
    const totalIssues =
      counts.completedIssues +
      counts.startedIssues +
      counts.unstartedIssues +
      counts.backlogIssues +
      counts.canceledIssues;
    const progressPercentage =
      totalIssues > 0 ? Math.round((counts.completedIssues / totalIssues) * 100) : 0;

    return {
      ...formatProject(p),
      stats: {
        totalIssues,
        ...counts,
        progressPercentage,
      },
    };
  });

  return {
    projects: projectsWithStats,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

export async function updateProject({ projectId, workspaceId, updates, actorId }) {
  const updated = await runTransaction(
    (tx) => updateProjectRecord(tx, projectId, workspaceId, updates, actorId),
    { isolationLevel: 'Serializable' }
  );
  const stats = await calculateProjectStats(updated.id);
  return { ...formatProject(updated), stats };
}

async function updateProjectRecord(tx, projectId, workspaceId, updates, actorId) {
  const project = await tx.project.findFirst({
    where: { id: projectId, workspaceId },
  });

  if (!project) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const data = {};

  if (updates.teamId && updates.teamId !== project.teamId) {
    const team = await tx.team.findFirst({
      where: { id: updates.teamId, workspaceId },
    });
    if (!team) {
      const error = new Error('Target team not found or does not belong to this workspace');
      error.statusCode = 400;
      error.code = 'INVALID_TEAM';
      throw error;
    }
    await assertTeamAccess({ workspaceId, teamId: team.id, userId: actorId }, tx);
    const incompatibleIssue = await tx.issue.findFirst({
      where: { projectId, teamId: { not: updates.teamId } },
      select: { id: true },
    });
    if (incompatibleIssue) {
      const error = new Error('Unlink issues from other teams before moving this project.');
      error.statusCode = 409;
      error.code = 'PROJECT_TEAM_MISMATCH';
      throw error;
    }
    data.teamId = updates.teamId;
  }

  const name = updates.name?.trim() ?? project.name;
  if (data.teamId || name !== project.name) {
    const existing = await tx.project.findFirst({
      where: {
        id: { not: project.id },
        workspaceId,
        teamId: data.teamId || project.teamId,
        name: { equals: name, mode: 'insensitive' },
      },
    });
    if (existing) {
      const error = new Error(`A project named '${name}' already exists in this team`);
      error.statusCode = 409;
      error.code = 'DUPLICATE_PROJECT_NAME';
      throw error;
    }
    if (name !== project.name) data.name = name;
  }

  if (updates.description !== undefined) {
    data.description = updates.description;
  }

  if (updates.ownerId !== undefined) {
    if (updates.ownerId === null) {
      data.ownerId = null;
    } else {
      await assertAssignable({
        workspaceId,
        teamId: data.teamId || project.teamId,
        userId: updates.ownerId,
        code: 'INVALID_OWNER',
        subject: 'Owner',
      }, tx);
      data.ownerId = updates.ownerId;
    }
  }

  if (updates.status !== undefined && updates.status !== project.status) {
    data.status = updates.status;
    if (updates.status === 'completed' && !project.completedAt) {
      data.completedAt = new Date();
    } else if (updates.status !== 'completed') {
      data.completedAt = null;
    }
  }

  if (updates.targetDate !== undefined) {
    data.targetDate = updates.targetDate ? new Date(updates.targetDate) : null;
  }

  return tx.project.update({
    where: { id: projectId },
    data,
    include: {
      team: { select: { id: true, name: true, key: true } },
      owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
      createdBy: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });
}

export async function deleteProject(projectId, workspaceId) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, workspaceId },
  });

  if (!project) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.project.delete({
    where: { id: projectId },
  });

  return { success: true };
}

function formatProject(p) {
  const s = serialize(p);
  if (s.team && !s.teamId) s.teamId = s.team;
  if (s.owner && !s.ownerId) s.ownerId = s.owner;
  return s;
}
