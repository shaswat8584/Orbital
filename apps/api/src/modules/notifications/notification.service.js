import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { getVisibleTeamIds } from '../../access/teamAccess.js';
import { PUSH_ELIGIBLE_TYPES, sendPushForNotification } from './push.service.js';

export async function createNotification({
  workspaceId,
  recipientId,
  actorId = null,
  type,
  _resourceType,
  resourceId,
  title,
  body = '',
}, db = prisma) {
  if (actorId && recipientId === actorId) {
    return null;
  }

  // Prevent duplicate unread notifications
  const existingUnread = await db.notification.findFirst({
    where: {
      workspaceId,
      userId: recipientId,
      type,
      resourceId: resourceId ? resourceId.toString() : null,
      read: false,
    },
  });

  if (existingUnread) {
    return serialize(existingUnread);
  }

  const notification = await db.notification.create({
    data: {
      workspaceId,
      userId: recipientId,
      type,
      title,
      message: body,
      resourceId: resourceId ? resourceId.toString() : null,
      read: false,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  const formatted = formatNotification(notification);
  if (db === prisma && PUSH_ELIGIBLE_TYPES.has(type)) {
    void sendPushForNotification(formatted).catch(() => {});
  }
  return formatted;
}

// Maps each notification resource (an issue or a comment) to its issue.
async function resolveIssues(resourceIds) {
  const ids = resourceIds.filter(isValidUUID);
  if (!ids.length) return new Map();
  const [issues, comments] = await Promise.all([
    prisma.issue.findMany({
      where: { id: { in: ids } }, select: { id: true, identifier: true, teamId: true },
    }),
    prisma.comment.findMany({
      where: { id: { in: ids } },
      select: { id: true, issue: { select: { id: true, identifier: true, teamId: true } } },
    }),
  ]);
  return new Map([
    ...issues.map((issue) => [issue.id, issue]),
    ...comments.map((comment) => [comment.id, comment.issue]),
  ]);
}

// Titles and previews must disappear when the recipient loses access to the team.
async function findHiddenResourceIds(workspaceId, userId) {
  const teamIds = await getVisibleTeamIds({ workspaceId, userId });
  if (teamIds === null) return [];
  const rows = await prisma.notification.findMany({
    where: { workspaceId, userId, resourceId: { not: null } },
    distinct: ['resourceId'],
    select: { resourceId: true },
  });
  const issues = await resolveIssues(rows.map((row) => row.resourceId));
  return [...issues].filter(([, issue]) => !teamIds.includes(issue.teamId)).map(([id]) => id);
}

export async function listNotifications({
  workspaceId,
  userId,
  unreadOnly = false,
  page = 1,
  limit = 30,
}) {
  const hidden = await findHiddenResourceIds(workspaceId, userId);
  const scope = {
    workspaceId,
    userId,
    ...(hidden.length && { OR: [{ resourceId: null }, { resourceId: { notIn: hidden } }] }),
  };
  const where = { ...scope };

  if (unreadOnly) {
    where.read = false;
  }

  const safePage = Math.max(1, Number.isFinite(Number(page)) ? Math.floor(Number(page)) : 1);
  const safeLimit = Math.min(100, Math.max(1, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 30));
  const skip = (safePage - 1) * safeLimit;

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: safeLimit,
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...scope, read: false } }),
  ]);

  const issues = await resolveIssues(notifications.map((n) => n.resourceId));

  return {
    notifications: notifications.map((n) => {
      const issue = issues.get(n.resourceId);
      return {
        ...formatNotification(n),
        issueId: issue?.id || null,
        issueIdentifier: issue?.identifier || null,
      };
    }),
    unreadCount,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
}

export async function markNotificationRead(notificationId, userId) {
  if (!isValidUUID(notificationId)) {
    const error = new Error('Invalid notification identifier');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
  });

  if (!notification) {
    const error = new Error('Notification not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: { workspaceId: notification.workspaceId, userId },
    },
    select: { role: true },
  });
  if (!membership) {
    const error = new Error('Notification not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (notification.resourceId) {
    const teamIds = await getVisibleTeamIds({
      workspaceId: notification.workspaceId,
      userId,
    });
    if (teamIds !== null) {
      const issues = await resolveIssues([notification.resourceId]);
      const issue = issues.get(notification.resourceId);
      if (issue && !teamIds.includes(issue.teamId)) {
        const error = new Error('Notification not found');
        error.statusCode = 404;
        error.code = 'NOT_FOUND';
        throw error;
      }
    }
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { read: true },
    select: { id: true, read: true, updatedAt: true },
  });

  return {
    id: updated.id,
    read: true,
    isRead: true,
    readAt: updated.updatedAt,
  };
}

export async function markAllNotificationsRead(workspaceId, userId) {
  const result = await prisma.notification.updateMany({
    where: { workspaceId, userId, read: false },
    data: { read: true },
  });

  return {
    success: true,
    modifiedCount: result.count,
  };
}

function formatNotification(n) {
  const s = serialize(n);
  s.isRead = Boolean(s.read);
  s.readAt = s.read ? s.updatedAt : null;
  s.body = s.message;
  return s;
}
