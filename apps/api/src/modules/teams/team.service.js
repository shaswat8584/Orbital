import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';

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

export async function listWorkspaceTeams(workspaceId) {
  const teams = await prisma.team.findMany({
    where: { workspaceId },
    include: {
      statuses: {
        orderBy: { position: 'asc' },
      },
      _count: {
        select: { memberships: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return teams.map((team) => ({
    ...serialize(team),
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

  await prisma.teamMembership.delete({
    where: { id: membership.id },
  });

  return { success: true };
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

  await prisma.$transaction(async (tx) => {
    const existingStatuses = await tx.teamStatus.findMany({
      where: { teamId },
    });

    const existingByName = new Map(
      existingStatuses.map((s) => [s.name.toLowerCase(), s])
    );
    const incomingNames = new Set(
      newStatuses.map((s) => s.name.toLowerCase())
    );

    // Delete only statuses that were removed from the new list
    const idsToDelete = existingStatuses
      .filter((s) => !incomingNames.has(s.name.toLowerCase()))
      .map((s) => s.id);

    if (idsToDelete.length > 0) {
      await tx.teamStatus.deleteMany({
        where: { id: { in: idsToDelete } },
      });
    }

    // Update existing statuses in place (preserving id/FK) and create new ones
    for (let idx = 0; idx < newStatuses.length; idx++) {
      const s = newStatuses[idx];
      const existing = existingByName.get(s.name.toLowerCase());
      const category = s.category || 'unstarted';
      const position = s.position !== undefined ? s.position : idx;

      if (existing) {
        await tx.teamStatus.update({
          where: { id: existing.id },
          data: {
            name: s.name,
            category,
            position,
          },
        });
      } else {
        await tx.teamStatus.create({
          data: {
            teamId,
            name: s.name,
            category,
            position,
          },
        });
      }
    }
  }, { maxWait: 15000, timeout: 30000 });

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

  await prisma.team.delete({
    where: { id: teamId },
  });

  return { success: true };
}
