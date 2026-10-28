import {
  createComment,
  listIssueComments,
  updateComment,
  deleteComment,
} from './comment.service.js';
import {
  createCommentSchema,
  updateCommentSchema,
} from './comment.validation.js';
import { listIssueActivities } from '../activities/activity.service.js';

export async function createCommentHandler(req, res, next) {
  try {
    const validated = createCommentSchema.parse(req.body);
    const comment = await createComment({
      workspaceId: req.issue.workspaceId,
      issueId: req.issue._id,
      authorId: req.user._id,
      body: validated.body,
    });
    return res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
}

export async function listCommentsHandler(req, res, next) {
  try {
    const comments = await listIssueComments({
      issueId: req.issue._id,
      workspaceId: req.issue.workspaceId,
    });
    return res.status(200).json({ data: comments });
  } catch (err) {
    next(err);
  }
}

export async function listActivitiesHandler(req, res, next) {
  try {
    const activities = await listIssueActivities({
      issueId: req.issue._id,
      workspaceId: req.issue.workspaceId,
    });
    return res.status(200).json({ data: activities });
  } catch (err) {
    next(err);
  }
}

export async function updateCommentHandler(req, res, next) {
  try {
    const validated = updateCommentSchema.parse(req.body);
    const userRole = req.membership ? req.membership.role : 'member';
    const comment = await updateComment({
      commentId: req.params.commentId,
      workspaceId: req.workspace._id,
      userId: req.user._id,
      userRole,
      body: validated.body,
    });
    return res.status(200).json({ comment });
  } catch (err) {
    next(err);
  }
}

export async function deleteCommentHandler(req, res, next) {
  try {
    const userRole = req.membership ? req.membership.role : 'member';
    const result = await deleteComment({
      commentId: req.params.commentId,
      workspaceId: req.workspace._id,
      userId: req.user._id,
      userRole,
    });
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
