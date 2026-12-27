import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';
import { validateFilters, validateSort } from './view.validation.js';

export async function createSavedView({ workspaceId, ownerId, data }) {
  const scope = data.scope || 'issues';
  validateFilters(data.filters, scope);
  validateSort(data.sort);

  const view = await prisma.savedView.create({
    data: {
      workspaceId,
      userId: ownerId,
      name: data.name.trim(),
      scope,
      filters: data.filters || {},
      sort: data.sort || '-updatedAt',
      visibility: data.visibility || 'private',
    },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  return formatView(view);
}

export async function listSavedViews({ workspaceId, userId, scope = 'issues' }) {
  const views = await prisma.savedView.findMany({
    where: {
      workspaceId,
      scope,
      OR: [{ userId }, { visibility: 'workspace' }],
    },
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  return views.map(formatView);
}

export async function getSavedView(viewId, workspaceId, userId) {
  const view = await prisma.savedView.findFirst({
    where: { id: viewId, workspaceId },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  if (!view) {
    const error = new Error('Saved view not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (view.visibility === 'private' && view.userId !== userId) {
    const error = new Error('You do not have access to this private view');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  return formatView(view);
}

export async function updateSavedView({ viewId, workspaceId, userId, userRole, updates }) {
  const view = await prisma.savedView.findFirst({
    where: { id: viewId, workspaceId },
  });

  if (!view) {
    const error = new Error('Saved view not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const isOwner = view.userId === userId;
  const isAdmin = view.visibility === 'workspace' && ['owner', 'admin'].includes(userRole);
  if (!isOwner && !isAdmin) {
    const error = new Error('Only the view owner or workspace admin can update this view');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const data = {};
  const targetScope = updates.scope || view.scope;

  if (updates.scope !== undefined) {
    data.scope = updates.scope;
  }

  if (updates.filters !== undefined) {
    validateFilters(updates.filters, targetScope);
    data.filters = updates.filters;
  }

  if (updates.sort !== undefined) {
    validateSort(updates.sort);
    data.sort = updates.sort;
  }

  if (updates.name !== undefined) {
    data.name = updates.name.trim();
  }

  if (updates.visibility !== undefined) {
    data.visibility = updates.visibility;
  }

  const updated = await prisma.savedView.update({
    where: { id: viewId },
    data,
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  return formatView(updated);
}

export async function deleteSavedView({ viewId, workspaceId, userId, userRole }) {
  const view = await prisma.savedView.findFirst({
    where: { id: viewId, workspaceId },
  });

  if (!view) {
    const error = new Error('Saved view not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const isOwner = view.userId === userId;
  const isAdmin = view.visibility === 'workspace' && ['owner', 'admin'].includes(userRole);
  if (!isOwner && !isAdmin) {
    const error = new Error('Only the view owner or workspace admin can delete this view');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  await prisma.savedView.delete({
    where: { id: viewId },
  });

  return { success: true };
}

function formatView(v) {
  const s = serialize(v);
  s.ownerId = s.user;
  return s;
}
