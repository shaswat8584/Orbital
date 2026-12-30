import * as notificationService from './notification.service.js';
import * as pushService from './push.service.js';

export async function listNotifications(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const unreadOnly = req.query.unreadOnly === 'true';
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 30;

    const result = await notificationService.listNotifications({
      workspaceId,
      userId: req.user._id,
      unreadOnly,
      page,
      limit,
    });

    res.status(200).json({
      status: 'success',
      data: result.notifications,
      unreadCount: result.unreadCount,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const { notificationId } = req.params;
    const notification = await notificationService.markNotificationRead(
      notificationId,
      req.user._id
    );

    res.status(200).json({
      status: 'success',
      data: { notification },
    });
  } catch (error) {
    next(error);
  }
}

export async function markAllRead(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const result = await notificationService.markAllNotificationsRead(
      workspaceId,
      req.user._id
    );

    res.status(200).json({
      status: 'success',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function registerPushToken(req, res, next) {
  try {
    const { token, platform } = req.body ?? {};
    const result = await pushService.registerPushToken({
      userId: req.user._id,
      token,
      platform,
    });

    res.status(200).json({
      status: 'success',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function unregisterPushToken(req, res, next) {
  try {
    const { token } = req.body ?? {};
    await pushService.unregisterPushToken({
      userId: req.user._id,
      token,
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
