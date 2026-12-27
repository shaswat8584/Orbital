import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';
import { accessError, getVisibleTeamIds, isWorkspaceAdminRole } from '../../access/teamAccess.js';
import { syncStatusesToGithub } from '../integrations/github/github.service.js';

export function generateDefaultTeamKey(workspaceName) {
  if (!workspaceName || typeof workspaceName !== 'string') return 'GEN';

  const validWords = workspaceName
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w));

  if (validWords.length >= 2) {
    const initials = validWords
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, '').charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 6);

    if (/^[A-Z][A-Z0-9]{1,5}$/.test(initials)) {
      return initials;
    }
  }

  // Single word or fallback: strip non-alphanumeric, find first letter
  const clean = workspaceName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const firstLetterIdx = clean.search(/[A-Z]/);
  if (firstLetterIdx !== -1) {
    const candidate = clean.slice(firstLetterIdx);
    if (candidate.length >= 3) {
      return candidate.slice(0, 3);
    }
    if (candidate.length === 2) {
      return candidate;
    }
  }

  return 'GEN';
}

export async function listWorkspaceTeams(workspaceId, userId) {
  const teamIds = await getVisibleTeamIds({ workspaceId, userId });
  const teams = await prisma.team.findMany({
    where: { workspaceId, ...(teamIds && { id: { in: teamIds } }) },
    include: {
      statuses: {
        orderBy: { position: 'asc' },
      },
      memberships: { where: { userId }, select: { role: true } },
      _count: {
        select: { memberships: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return teams.map(({ memberships, ...team }) => ({
    ...serialize(team),
    userRole: memberships[0]?.role || null,
    memberCount: team._count.memberships,
  }));
}

export async function createTeam({ workspaceId, name, key, description, userId }) {
  const formattedKey = key.trim().toUpperCase();

  const existingKey = await prisma.team.findUnique({
    where: {
      workspaceId_key: {
        workspaceId,
        key: formattedKey,
      },
    },
  });

  if (existingKey) {
    const error = new Error(`Team with key '${formattedKey}' already exists in this workspace`);
    error.statusCode = 409;
    error.code = 'TEAM_KEY_ALREADY_EXISTS';
    throw error;
  }

  const result = await prisma.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        workspaceId,
        name: name.trim(),
        key: formattedKey,
        description: description || '',
        createdById: userId,
        statuses: {
          create: [
            { name: 'Backlog', category: 'backlog', position: 0 },
            { name: 'Todo', category: 'unstarted', position: 1 },
            { name: 'In Progress', category: 'started', position: 2 },
            { name: 'Done', category: 'completed', position: 3 },
            { name: 'Canceled', category: 'canceled', position: 4 },
          ],
        },
      },
      include: {
        statuses: {
          orderBy: { position: 'asc' },
        },
      },
    });

    const membership = await tx.teamMembership.create({
      data: {
        teamId: team.id,
        userId,
        role: 'lead',
      },
    });

    return {
      team: serialize(team),
      membership: serialize(membership),
    };
  }, { maxWait: 15000, timeout: 30000 });

  return result;
}

export async function getTeamById(teamId, workspaceId = null) {
  const where = { id: teamId };
  if (workspaceId) {
    where.workspaceId = workspaceId;
  }

  const team = await prisma.team.findFirst({
    where,
    include: {
      statuses: {
        orderBy: { position: 'asc' },
      },
      _count: {
        select: { memberships: true },
      },
    },
  });

  if (!team) {
    const error = new Error('Team not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return {
    ...serialize(team),
    memberCount: team._count.memberships,
  };
}

export async function updateTeam(teamId, updates) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
  });

  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const data = {};
  if (updates.name !== undefined) data.name = updates.name.trim();
  if (updates.description !== undefined) data.description = updates.description;

  const updated = await prisma.team.update({
    where: { id: teamId },
    data,
    include: {
      statuses: {
        orderBy: { position: 'asc' },
      },
    },
  });

  return serialize(updated);
}

export async function listTeamMembers(teamId) {
  const memberships = await prisma.teamMembership.findMany({
    where: { teamId },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return memberships.map((m) => ({
    id: m.id,
    _id: m.id,
    role: m.role,
    user: serialize(m.user),
    createdAt: m.createdAt,
  }));
}

export async function addTeamMember({ workspaceId, teamId, userId, role = 'member' }) {
  const workspaceMembership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
  });

  if (!workspaceMembership) {
    const error = new Error('User must be an active workspace member before joining a team');
    error.statusCode = 400;
    error.code = 'USER_NOT_WORKSPACE_MEMBER';
    throw error;
  }

  const existing = await prisma.teamMembership.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
  });

  if (existing) {
    const error = new Error('User is already a member of this team');
    error.statusCode = 409;
    error.code = 'TEAM_MEMBER_ALREADY_EXISTS';
    throw error;
  }

  const membership = await prisma.teamMembership.create({
    data: {
      teamId,
      userId,
      role,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  return {
    id: membership.id,
    _id: membership.id,
    role: membership.role,
    user: serialize(membership.user),
    createdAt: membership.createdAt,
  };
}

export async function removeTeamMember({ teamId, userId }) {
  const membership = await prisma.teamMembership.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
  });

  if (!membership) {
    const error = new Error('Team member not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    const { team } = await tx.teamMembership.delete({
      where: { id: membership.id },
      include: { team: { select: { workspaceId: true } } },
    });
    await releaseOpenWork(tx, { workspaceId: team.workspaceId, userId, teamIds: [teamId] });
  });

  return { success: true };
}

// People who lose access to a team must not keep its open work assigned to them.
export async function releaseOpenWork(tx, { workspaceId, userId, teamIds }) {
  const membership = await tx.workspaceMembership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  if (isWorkspaceAdminRole(membership?.role)) return;
  await tx.issue.updateMany({
    where: {
      workspaceId,
      teamId: { in: teamIds },
      assigneeId: userId,
      statusCategory: { notIn: ['completed', 'canceled'] },
    },
    data: { assigneeId: null },
  });
  await tx.project.updateMany({
    where: {
      workspaceId,
      teamId: { in: teamIds },
      ownerId: userId,
      status: { notIn: ['completed', 'canceled'] },
    },
    data: { ownerId: null },
  });
}

export async function updateTeamStatuses(teamId, newStatuses) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
  });

  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  let recategorised = [];
  await prisma.$transaction(async (tx) => {
    const existingStatuses = await tx.teamStatus.findMany({
      where: { teamId },
    });

    const remaining = new Map(existingStatuses.map((s) => [s.id, s]));
    const changes = newStatuses.map(({ id, _id, name, category, position }) => {
      const key = id || _id;
      const previous = remaining.get(key);
      if (key && !previous) {
        throw Object.assign(new Error('Workflow status changed. Reload the team and try again.'), {
          statusCode: 409, code: 'INVALID_TEAM_STATUS',
        });
      }
      remaining.delete(key);
      return { previous, data: { name, category, position } };
    });

    // Older clients send no IDs. Match unchanged names before unambiguous category renames.
    for (const change of changes) {
      if (change.previous) continue;
      change.previous = [...remaining.values()].find((s) =>
        s.name.toLowerCase() === change.data.name.toLowerCase());
      if (change.previous) remaining.delete(change.previous.id);
    }
    for (const change of changes) {
      if (change.previous) continue;
      const matches = [...remaining.values()].filter((s) => s.category === change.data.category);
      if (matches.length === 1 && newStatuses.filter((s) => s.category === change.data.category).length === 1) {
        change.previous = matches[0];
        remaining.delete(matches[0].id);
      }
    }
    if (remaining.size) {
      const removed = await tx.teamStatus.deleteMany({
        where: { teamId, id: { in: [...remaining.keys()] }, issues: { none: {} } },
      });
      if (removed.count !== remaining.size) {
        throw Object.assign(new Error('Move issues out of removed statuses before saving.'), {
          statusCode: 409, code: 'STATUS_IN_USE',
        });
      }
    }

    recategorised = changes
      .filter(({ previous, data }) => previous && previous.category !== data.category)
      .map(({ previous }) => previous.id);

    // Free occupied names before swaps under the unique (teamId, name) constraint.
    for (const { previous, data } of changes) {
      if (previous && previous.name !== data.name && changes.some((c) => c.data.name === previous.name)) {
        await tx.teamStatus.update({ where: { id: previous.id }, data: { name: `__rename_workflow_status_${previous.id}` } });
      }
    }
    for (const { previous, data } of changes) {
      if (!previous) {
        await tx.teamStatus.create({ data: { teamId, ...data } });
        continue;
      }
      await tx.teamStatus.update({ where: { id: previous.id }, data });
      if (previous.name !== data.name || previous.category !== data.category) {
        const issueData = { statusName: data.name, statusCategory: data.category };
        if (previous.category !== data.category) {
          issueData.completedAt = data.category === 'completed' ? new Date() : null;
        }
        await tx.issue.updateMany({ where: { teamId, statusId: previous.id }, data: issueData });
      }
    }
  }, { maxWait: 15000, timeout: 30000 });

  // Not awaited: a busy status can hold hundreds of linked issues. Failures appear on each issue.
  if (recategorised.length) void syncStatusesToGithub({ teamId, statusIds: recategorised });

  const updatedTeam = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      statuses: {
        orderBy: { position: 'asc' },
      },
    },
  });

  return serialize(updatedTeam);
}

export async function deleteTeam(teamId) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
  });

  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    // Issues need a team, and new members join the first one.
    if (await tx.team.count({ where: { workspaceId: team.workspaceId } }) === 1) {
      throw accessError(409, 'LAST_TEAM', 'A workspace needs at least one team. Create another team first.');
    }
    const openIssues = await tx.issue.count({
      where: { teamId, statusCategory: { notIn: ['completed', 'canceled'] } },
    });
    // Projects lose their team on delete, which would make them visible to the whole workspace.
    const projects = await tx.project.count({ where: { teamId } });
    if (openIssues || projects) {
      throw accessError(
        409,
        'TEAM_NOT_EMPTY',
        `This team still has ${openIssues} open issues and ${projects} projects. Close, move or delete them first.`
      );
    }

    // These columns have no foreign key, so clean them up here.
    await tx.label.deleteMany({ where: { workspaceId: team.workspaceId, teamId } });
    const installations = await tx.githubInstallation.findMany({
      where: { workspaceId: team.workspaceId },
    });
    for (const row of installations) {
      const mappings = Object.entries(row.repoMappings || {});
      const kept = mappings.filter(([, mapping]) => mapping?.teamId !== teamId);
      if (kept.length === mappings.length && row.defaultTeamId !== teamId) continue;
      await tx.githubInstallation.update({
        where: { id: row.id },
        data: {
          repoMappings: Object.fromEntries(kept),
          ...(row.defaultTeamId === teamId && { defaultTeamId: null }),
        },
      });
    }

    await tx.team.delete({ where: { id: teamId } });
  }, { isolationLevel: 'Serializable', maxWait: 15000, timeout: 30000 });

  return { success: true };
}
