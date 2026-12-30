import { Router } from 'express';
import * as notificationController from './notification.controller.js';
import { requireAuth, requireWorkspaceMember } from '../../middleware/auth.js';

// Router for workspace notifications: /api/v1/workspaces/:workspaceId/notifications
export const workspaceNotificationsRouter = Router({ mergeParams: true });
workspaceNotificationsRouter.use(requireAuth, requireWorkspaceMember);
workspaceNotificationsRouter.get('/', notificationController.listNotifications);
workspaceNotificationsRouter.post('/read-all', notificationController.markAllRead);

// Router for individual notification: /api/v1/notifications/:notificationId/read
const notificationRouter = Router();
notificationRouter.use(requireAuth);
notificationRouter.post('/push-token', notificationController.registerPushToken);
notificationRouter.delete('/push-token', notificationController.unregisterPushToken);
notificationRouter.patch('/:notificationId/read', notificationController.markNotificationRead);

export default notificationRouter;
