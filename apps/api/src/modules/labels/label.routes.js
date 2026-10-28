import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireWorkspaceAccess } from '../../middleware/auth.js';
import { Membership } from '../memberships/membership.model.js';
import { Label } from './label.model.js';
import {
  createLabelHandler,
  listLabelsHandler,
  updateLabelHandler,
  deleteLabelHandler,
} from './label.controller.js';

export async function requireLabelAccess(req, res, next) {
  const { labelId } = req.params;

  if (!labelId || !mongoose.Types.ObjectId.isValid(labelId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid label identifier',
        details: [],
      },
    });
  }

  try {
    const label = await Label.findById(labelId);
    if (!label) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Label not found',
          details: [],
        },
      });
    }

    const membership = await Membership.findOne({
      workspaceId: label.workspaceId,
      userId: req.user._id,
      status: 'active',
    });

    if (!membership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have access to this label',
          details: [],
        },
      });
    }

    req.label = label;
    req.workspace = { _id: label.workspaceId };
    req.membership = membership;
    next();
  } catch (err) {
    next(err);
  }
}

// Routes mounted at /api/v1/workspaces/:workspaceId/labels
export const workspaceLabelsRouter = express.Router({ mergeParams: true });
workspaceLabelsRouter.use(requireAuth, requireWorkspaceAccess);
workspaceLabelsRouter.post('/', createLabelHandler);
workspaceLabelsRouter.get('/', listLabelsHandler);

// Routes mounted at /api/v1/labels
export const labelRouter = express.Router();
labelRouter.use(requireAuth);
labelRouter.patch('/:labelId', requireLabelAccess, updateLabelHandler);
labelRouter.delete('/:labelId', requireLabelAccess, deleteLabelHandler);

export default labelRouter;
