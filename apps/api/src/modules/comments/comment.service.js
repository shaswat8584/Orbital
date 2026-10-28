import { Comment } from './comment.model.js';
import { Issue } from '../issues/issue.model.js';
import { recordActivity } from '../activities/activity.service.js';
import { createNotification } from '../notifications/notification.service.js';

export async function createComment({ workspaceId, issueId, authorId, body }) {
  const issue = await Issue.findOne({ _id: issueId, workspaceId });
  if (!issue) {
    const error = new Error('Issue not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const comment = await Comment.create({
    workspaceId,
    issueId,
    authorId,
    body: body.trim(),
  });

  // Record audit activity
  await recordActivity({
    workspaceId,
    issueId,
    actorId: authorId,
    action: 'comment.created',
    changes: {
      commentId: comment._id.toString(),
      preview: body.trim().slice(0, 80),
    },
  });

  // Notify assignee if not the author
  if (issue.assigneeId && issue.assigneeId.toString() !== authorId.toString()) {
    await createNotification({
      workspaceId,
      recipientId: issue.assigneeId,
      actorId: authorId,
      type: 'comment.created',
      resourceType: 'comment',
      resourceId: comment._id,
      title: `New comment on ${issue.identifier}`,
      body: body.trim().slice(0, 100),
    });
  }

  // Notify creator if not the author and not already notified as assignee
  if (
    issue.creatorId &&
    issue.creatorId.toString() !== authorId.toString() &&
    issue.creatorId.toString() !== issue.assigneeId?.toString()
  ) {
    await createNotification({
      workspaceId,
      recipientId: issue.creatorId,
      actorId: authorId,
      type: 'comment.created',
      resourceType: 'comment',
      resourceId: comment._id,
      title: `New comment on ${issue.identifier}`,
      body: body.trim().slice(0, 100),
    });
  }

  const populated = await Comment.findById(comment._id).populate(
    'authorId',
    'name email avatarUrl'
  );

  return populated.toJSON();
}

export async function listIssueComments({ issueId, workspaceId }) {
  const comments = await Comment.find({ issueId, workspaceId })
    .sort({ createdAt: 1 })
    .populate('authorId', 'name email avatarUrl');

  return comments.map((c) => c.toJSON());
}

export async function updateComment({ commentId, workspaceId, userId, userRole, body }) {
  const comment = await Comment.findOne({ _id: commentId, workspaceId });
  if (!comment) {
    const error = new Error('Comment not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (comment.deletedAt) {
    const error = new Error('Cannot edit a deleted comment');
    error.statusCode = 400;
    error.code = 'COMMENT_DELETED';
    throw error;
  }

  const isAuthor = comment.authorId.toString() === userId.toString();
  const isAdmin = ['owner', 'admin'].includes(userRole);

  if (!isAuthor && !isAdmin) {
    const error = new Error('You are not authorized to edit this comment');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  comment.body = body.trim();
  await comment.save();

  const populated = await Comment.findById(comment._id).populate(
    'authorId',
    'name email avatarUrl'
  );

  return populated.toJSON();
}

export async function deleteComment({ commentId, workspaceId, userId, userRole }) {
  const comment = await Comment.findOne({ _id: commentId, workspaceId });
  if (!comment) {
    const error = new Error('Comment not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const isAuthor = comment.authorId.toString() === userId.toString();
  const isAdmin = ['owner', 'admin'].includes(userRole);

  if (!isAuthor && !isAdmin) {
    const error = new Error('You are not authorized to delete this comment');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  // Soft deletion: scrub body and set deletedAt
  comment.deletedAt = new Date();
  comment.body = '[This comment has been deleted]';
  await comment.save();

  return { success: true, message: 'Comment deleted' };
}
