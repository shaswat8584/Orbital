import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';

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

  return formatNotification(notification);
}

export async function listNotifications({
  workspaceId,
  userId,
  unreadOnly = false,
  page = 1,
  limit = 30,
}) {
  const where = {
    workspaceId,
    userId,
  };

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
    prisma.notification.count({ where: { workspaceId, userId, read: false } }),
  ]);

  return {
    notifications: notifications.map(formatNotification),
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

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { read: true },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  return formatNotification(updated);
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
