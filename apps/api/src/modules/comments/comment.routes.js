import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireIssueAccess } from '../../middleware/auth.js';
import { Membership } from '../memberships/membership.model.js';
import { Comment } from './comment.model.js';
import {
  createCommentHandler,
  listCommentsHandler,
  listActivitiesHandler,
  updateCommentHandler,
  deleteCommentHandler,
} from './comment.controller.js';

export async function requireCommentAccess(req, res, next) {
  const { commentId } = req.params;

  if (!commentId || !mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid comment identifier',
        details: [],
      },
    });
  }

  try {
    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Comment not found',
          details: [],
        },
      });
    }

    const membership = await Membership.findOne({
      workspaceId: comment.workspaceId,
      userId: req.user._id,
      status: 'active',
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

    req.comment = comment;
    req.workspace = { _id: comment.workspaceId };
    req.membership = membership;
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
