import express from 'express';
import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { assertCanManageLabel, resolveTeamAccess } from '../../access/teamAccess.js';
import { requireAuth, requireWorkspaceAccess } from '../../middleware/auth.js';
import {
  createLabelHandler,
  listLabelsHandler,
  updateLabelHandler,
  deleteLabelHandler,
} from './label.controller.js';

export async function requireLabelAccess(req, res, next) {
  const { labelId } = req.params;

  if (!labelId || !isValidUUID(labelId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid label identifier',
        details: [],
      },
    });
  }

  try {
    const label = await prisma.label.findUnique({
      where: { id: labelId },
    });
    if (!label) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Label not found',
          details: [],
        },
      });
    }

    const membership = await prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: label.workspaceId,
          userId: req.user._id,
        },
      },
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

    req.label = serialize(label);
    req.workspace = { _id: label.workspaceId };
    req.membership = serialize(membership);

    const access = await resolveTeamAccess({
      workspaceId: label.workspaceId, teamId: label.teamId, userId: req.user._id,
    });
    if (!access) {
      return res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Label not found', details: [] },
      });
    }
    assertCanManageLabel({ access, label });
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
