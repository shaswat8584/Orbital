import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { recordActivity } from '../activities/activity.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { syncCommentChangeToGithub, syncCommentToGithub } from '../integrations/github/github.service.js';

export async function createComment({ workspaceId, issueId, authorId, body }) {
  const isUUID = isValidUUID(issueId);
  const issueWhere = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await prisma.issue.findFirst({
    where: issueWhere,
  });

  if (!issue) {
    const error = new Error('Issue not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const comment = await prisma.comment.create({
    data: {
      issueId: issue.id,
      userId: authorId,
      body: body.trim(),
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  // Record audit activity
  await recordActivity({
    workspaceId,
    issueId: issue.id,
    actorId: authorId,
    action: 'comment.created',
    changes: {
      commentId: comment.id,
      preview: body.trim().slice(0, 80),
    },
  });

  // Notify assignee if not the author
  if (issue.assigneeId && issue.assigneeId !== authorId) {
    await createNotification({
      workspaceId,
      recipientId: issue.assigneeId,
      actorId: authorId,
      type: 'comment.created',
      resourceType: 'comment',
      resourceId: comment.id,
      title: `New comment on ${issue.identifier}`,
      body: body.trim().slice(0, 100),
    });
  }

  // Notify creator if not the author and not already notified
  if (
    issue.creatorId &&
    issue.creatorId !== authorId &&
    issue.creatorId !== issue.assigneeId
  ) {
    await createNotification({
      workspaceId,
      recipientId: issue.creatorId,
      actorId: authorId,
      type: 'comment.created',
      resourceType: 'comment',
      resourceId: comment.id,
      title: `New comment on ${issue.identifier}`,
      body: body.trim().slice(0, 100),
    });
  }

  // Best-effort outbound GitHub comment sync
  await syncCommentToGithub({
    issue,
    comment,
    authorName: comment.user?.name || 'Unknown',
  });

  return formatComment(comment);
}

export async function listIssueComments({ issueId, workspaceId }) {
  const isUUID = isValidUUID(issueId);
  const issueWhere = isUUID
    ? { id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await prisma.issue.findFirst({ where: issueWhere });
  if (!issue) {
    return [];
  }

  const comments = await prisma.comment.findMany({
    where: { issueId: issue.id },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return comments.map(formatComment);
}

export async function updateComment({ commentId, workspaceId, userId, userRole, body }) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: {
      issue: true,
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  if (!comment || comment.issue.workspaceId !== workspaceId) {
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

  const isAuthor = comment.userId === userId;
  const isAdmin = ['owner', 'admin'].includes(userRole);

  if (!isAuthor && !isAdmin) {
    const error = new Error('You do not have permission to edit this comment');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const updated = await prisma.comment.update({
    where: { id: commentId },
    data: { body: body.trim() },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  await syncCommentChangeToGithub({ comment: updated, authorName: updated.user?.name });

  return formatComment(updated);
}

export async function deleteComment({ commentId, workspaceId, userId, userRole }) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: { issue: true },
  });

  if (!comment || comment.issue.workspaceId !== workspaceId) {
    const error = new Error('Comment not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const isAuthor = comment.userId === userId;
  const isAdmin = ['owner', 'admin'].includes(userRole);

  if (!isAuthor && !isAdmin) {
    const error = new Error('You do not have permission to delete this comment');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const [deleted] = await prisma.$transaction([
    prisma.comment.update({
      where: { id: commentId },
      data: { deletedAt: new Date() },
    }),
    // The activity entry stored a preview of the text. Remove it with the comment.
    prisma.activity.updateMany({
      where: {
        issueId: comment.issueId,
        type: 'comment.created',
        metadata: { path: ['commentId'], equals: commentId },
      },
      data: { metadata: { commentId } },
    }),
  ]);
  await syncCommentChangeToGithub({ comment: deleted });

  return { success: true };
}

function formatComment(comment) {
  const s = serialize(comment);
  if (s.user && !s.authorId) s.authorId = s.user;
  if (s.deletedAt) {
    s.body = '[This comment has been deleted]';
    s.isDeleted = true;
  } else {
    s.isDeleted = false;
  }
  return s;
}
