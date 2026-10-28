import { Router } from 'express';
import * as viewController from './view.controller.js';
import { SavedView } from './view.model.js';
import { Membership } from '../memberships/membership.model.js';
import { requireAuth, requireWorkspaceMember } from '../../middleware/auth.js';

export async function requireViewAccess(req, res, next) {
  try {
    const { viewId } = req.params;
    if (!viewId || !viewId.match(/^[0-9a-fA-F]{24}$/)) {
      const error = new Error('Invalid view ID format');
      error.statusCode = 400;
      error.code = 'INVALID_ID';
      throw error;
    }

    const view = await SavedView.findById(viewId);
    if (!view) {
      const error = new Error('Saved view not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    const membership = await Membership.findOne({
      workspaceId: view.workspaceId,
      userId: req.user._id,
      status: 'active',
    });

    if (!membership) {
      const error = new Error('You do not have access to this workspace');
      error.statusCode = 403;
      error.code = 'FORBIDDEN';
      throw error;
    }

    req.savedView = view;
    req.workspace = { _id: view.workspaceId };
    req.membership = membership;
    next();
  } catch (err) {
    next(err);
  }
}

// Router for workspace views: /api/v1/workspaces/:workspaceId/saved-views
export const workspaceViewsRouter = Router({ mergeParams: true });
workspaceViewsRouter.use(requireAuth, requireWorkspaceMember);
workspaceViewsRouter.get('/', viewController.listSavedViews);
workspaceViewsRouter.post('/', viewController.createSavedView);

// Router for individual view operations: /api/v1/saved-views/:viewId
const viewRouter = Router();
viewRouter.use('/:viewId', requireAuth, requireViewAccess);
viewRouter.get('/:viewId', viewController.getSavedView);
viewRouter.patch('/:viewId', viewController.updateSavedView);
viewRouter.delete('/:viewId', viewController.deleteSavedView);

export default viewRouter;
