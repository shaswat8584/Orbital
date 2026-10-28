import { SavedView } from './view.model.js';
import { validateFilters, validateSort } from './view.validation.js';

export async function createSavedView({ workspaceId, ownerId, data }) {
  const scope = data.scope || 'issues';
  validateFilters(data.filters, scope);
  validateSort(data.sort);

  const view = await SavedView.create({
    workspaceId,
    ownerId,
    name: data.name.trim(),
    scope,
    filters: data.filters || {},
    sort: data.sort || '-updatedAt',
    visibleColumns: data.visibleColumns || [],
    visibility: data.visibility || 'private',
  });

  const populated = await SavedView.findById(view._id).populate('ownerId', 'name email avatarUrl');
  return populated.toJSON();
}

export async function listSavedViews({ workspaceId, userId, scope = 'issues' }) {
  const query = {
    workspaceId,
    scope,
    $or: [{ ownerId: userId }, { visibility: 'workspace' }],
  };

  const views = await SavedView.find(query)
    .sort('-createdAt')
    .populate('ownerId', 'name email avatarUrl');

  return views.map((v) => v.toJSON());
}

export async function getSavedView(viewId, workspaceId, userId) {
  const view = await SavedView.findOne({ _id: viewId, workspaceId })
    .populate('ownerId', 'name email avatarUrl');

  if (!view) {
    const error = new Error('Saved view not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // If private view, check ownership
  if (view.visibility === 'private' && view.ownerId._id.toString() !== userId.toString()) {
    const error = new Error('You do not have access to this private view');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  return view.toJSON();
}

export async function updateSavedView({ viewId, workspaceId, userId, userRole, updates }) {
  const view = await SavedView.findOne({ _id: viewId, workspaceId });
  if (!view) {
    const error = new Error('Saved view not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // Only the owner or a workspace admin/owner can update a saved view
  const isOwner = view.ownerId.toString() === userId.toString();
  const isAdmin = userRole === 'owner' || userRole === 'admin';
  if (!isOwner && !isAdmin) {
    const error = new Error('Only the view owner or workspace admin can update this view');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  if (updates.filters !== undefined) {
    validateFilters(updates.filters, view.scope);
    view.filters = updates.filters;
  }

  if (updates.sort !== undefined) {
    validateSort(updates.sort);
    view.sort = updates.sort;
  }

  if (updates.name !== undefined) {
    view.name = updates.name.trim();
  }

  if (updates.visibility !== undefined) {
    view.visibility = updates.visibility;
  }

  if (updates.visibleColumns !== undefined) {
    view.visibleColumns = updates.visibleColumns;
  }

  await view.save();

  const populated = await SavedView.findById(view._id).populate('ownerId', 'name email avatarUrl');
  return populated.toJSON();
}

export async function deleteSavedView({ viewId, workspaceId, userId, userRole }) {
  const view = await SavedView.findOne({ _id: viewId, workspaceId });
  if (!view) {
    const error = new Error('Saved view not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const isOwner = view.ownerId.toString() === userId.toString();
  const isAdmin = userRole === 'owner' || userRole === 'admin';
  if (!isOwner && !isAdmin) {
    const error = new Error('Only the view owner or workspace admin can delete this view');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  await SavedView.deleteOne({ _id: view._id });
  return { success: true };
}
