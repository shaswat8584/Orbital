import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';
import {
  accessError,
  assertTeamAccess,
  getVisibleTeamIds,
  optionalTeamWhere,
} from '../../access/teamAccess.js';

// Names are unique among the labels a team can use: its own and the workspace-wide ones.
// A clash with another team is allowed, because reporting it would reveal that team's labels.
async function assertNameAvailable({ workspaceId, teamId, name, exceptId }) {
  const existing = await prisma.label.findFirst({
    where: {
      workspaceId,
      ...(exceptId && { id: { not: exceptId } }),
      OR: [{ teamId: null }, ...(teamId ? [{ teamId }] : [])],
      name: { equals: name, mode: 'insensitive' },
    },
  });
  if (!existing) return;
  throw accessError(409, 'DUPLICATE_LABEL', `A label named '${name}' already exists`);
}

export async function createLabel({ workspaceId, createdBy, data }) {
  let targetTeamId = null;

  if (data.teamId) {
    const team = await prisma.team.findFirst({
      where: { id: data.teamId, workspaceId },
    });
    if (!team) {
      const error = new Error('Team not found in this workspace');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }
    await assertTeamAccess({ workspaceId, teamId: team.id, userId: createdBy });
    targetTeamId = team.id;
  }

  await assertNameAvailable({ workspaceId, teamId: targetTeamId, name: data.name.trim() });

  const label = await prisma.label.create({
    data: {
      workspaceId,
      teamId: targetTeamId,
      name: data.name.trim(),
      color: data.color || '#8B7CFF',
    },
  });

  return serialize(label);
}

export async function listLabels({ workspaceId, userId, teamId }) {
  const where = { workspaceId };
  where.AND = [optionalTeamWhere(await getVisibleTeamIds({ workspaceId, userId }))];

  if (teamId) {
    where.OR = [{ teamId: null }, { teamId }];
  }

  const labels = await prisma.label.findMany({
    where,
    orderBy: { name: 'asc' },
  });

  return labels.map(serialize);
}

export async function updateLabel(arg1, arg2, arg3) {
  let labelId, workspaceId, updates;
  if (typeof arg1 === 'object' && arg1 !== null) {
    ({ labelId, workspaceId, updates } = arg1);
  } else {
    labelId = arg1;
    workspaceId = arg2;
    updates = arg3;
  }

  const label = await prisma.label.findFirst({
    where: { id: labelId, workspaceId },
  });

  if (!label) {
    const error = new Error('Label not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const data = {};
  if (updates.name !== undefined) {
    data.name = updates.name.trim();
    await assertNameAvailable({
      workspaceId, teamId: label.teamId, name: data.name, exceptId: label.id,
    });
  }
  if (updates.color !== undefined) data.color = updates.color;

  const updated = await prisma.label.update({
    where: { id: labelId },
    data,
  });

  return serialize(updated);
}

export async function deleteLabel(arg1, arg2) {
  let labelId, workspaceId;
  if (typeof arg1 === 'object' && arg1 !== null) {
    ({ labelId, workspaceId } = arg1);
  } else {
    labelId = arg1;
    workspaceId = arg2;
  }

  const label = await prisma.label.findFirst({
    where: { id: labelId, workspaceId },
  });

  if (!label) {
    const error = new Error('Label not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.label.delete({
    where: { id: labelId },
  });

  return { success: true };
}
