import { Notification } from './notification.model.js';

export async function createNotification({
  workspaceId,
  recipientId,
  actorId = null,
  type,
  resourceType,
  resourceId,
  title,
  body = '',
}) {
  // Prevent sending notifications to oneself
  if (actorId && recipientId.toString() === actorId.toString()) {
    return null;
  }

  // Prevent duplicate unread notifications for same resource and type
  const existingUnread = await Notification.findOne({
    workspaceId,
    recipientId,
    type,
    resourceId,
    readAt: null,
  });

  if (existingUnread) {
    // Already has an unread notification for this event
    return existingUnread.toJSON();
  }

  const notification = await Notification.create({
    workspaceId,
    recipientId,
    actorId,
    type,
    resourceType,
    resourceId,
    title,
    body,
  });

  const populated = await Notification.findById(notification._id)
    .populate('actorId', 'name email avatarUrl');

  return populated.toJSON();
}

export async function listNotifications({
  workspaceId,
  userId,
  unreadOnly = false,
  page = 1,
  limit = 30,
}) {
  const query = {
    workspaceId,
    recipientId: userId,
  };

  if (unreadOnly) {
    query.readAt = null;
  }

  const skip = (page - 1) * limit;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort('-createdAt')
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'name email avatarUrl'),
    Notification.countDocuments(query),
    Notification.countDocuments({ workspaceId, recipientId: userId, readAt: null }),
  ]);

  return {
    notifications: notifications.map((n) => n.toJSON()),
    unreadCount,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function markNotificationRead(notificationId, userId) {
  const notification = await Notification.findOne({
    _id: notificationId,
    recipientId: userId,
  });

  if (!notification) {
    const error = new Error('Notification not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }

  const populated = await Notification.findById(notification._id)
    .populate('actorId', 'name email avatarUrl');

  return populated.toJSON();
}

export async function markAllNotificationsRead(workspaceId, userId) {
  const result = await Notification.updateMany(
    { workspaceId, recipientId: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );

  return {
    success: true,
    modifiedCount: result.modifiedCount,
  };
}
