import express from 'express';
import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { resolveTeamAccess } from '../../access/teamAccess.js';
import { requireAuth, requireIssueAccess } from '../../middleware/auth.js';
import {
  createCommentHandler,
  listCommentsHandler,
  listActivitiesHandler,
  updateCommentHandler,
  deleteCommentHandler,
} from './comment.controller.js';

export async function requireCommentAccess(req, res, next) {
  const { commentId } = req.params;

  if (!commentId || !isValidUUID(commentId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid comment identifier',
        details: [],
      },
    });
  }

  try {
    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { issue: true },
    });
    if (!comment) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Comment not found',
          details: [],
        },
      });
    }

    const membership = await prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: comment.issue.workspaceId,
          userId: req.user._id,
        },
      },
    });

    if (!membership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have access to this comment',
          details: [],
        },
      });
    }

    const access = await resolveTeamAccess({
      workspaceId: comment.issue.workspaceId, teamId: comment.issue.teamId, userId: req.user._id,
    });
    if (!access) {
      return res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Comment not found', details: [] },
      });
    }

    req.comment = serialize(comment);
    req.workspace = { _id: comment.issue.workspaceId };
    req.membership = serialize(membership);
    next();
  } catch (err) {
    next(err);
  }
}

// Routes mounted under /api/v1/issues/:issueId
export const issueCommentsRouter = express.Router({ mergeParams: true });
issueCommentsRouter.use(requireAuth, requireIssueAccess);
issueCommentsRouter.post('/comments', createCommentHandler);
issueCommentsRouter.get('/comments', listCommentsHandler);
issueCommentsRouter.get('/activities', listActivitiesHandler);

// Routes mounted under /api/v1/comments
export const commentRouter = express.Router();
commentRouter.use(requireAuth);
commentRouter.patch('/:commentId', requireCommentAccess, updateCommentHandler);
commentRouter.delete('/:commentId', requireCommentAccess, deleteCommentHandler);

export default commentRouter;
