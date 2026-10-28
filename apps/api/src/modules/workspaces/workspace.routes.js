import { Router } from 'express';
import * as workspaceController from './workspace.controller.js';
import * as teamController from '../teams/team.controller.js';
import * as issueController from '../issues/issue.controller.js';
import { workspaceLabelsRouter } from '../labels/label.routes.js';
import { workspaceProjectsRouter } from '../projects/project.routes.js';
import { workspaceSearchRouter } from '../search/search.routes.js';
import { workspaceViewsRouter } from '../views/view.routes.js';
import { workspaceNotificationsRouter } from '../notifications/notification.routes.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole,
} from '../../middleware/auth.js';

const router = Router();

// Workspaces list and creation (authenticated user)
router.get('/', requireAuth, workspaceController.listWorkspaces);
router.post('/', requireAuth, workspaceController.createWorkspace);
router.post('/invitations/accept', requireAuth, workspaceController.acceptInvitation);

// Workspace-scoped routes (requires membership)
router.get(
  '/:workspaceId',
  requireAuth,
  requireWorkspaceMember,
  workspaceController.getWorkspace
);

router.patch(
  '/:workspaceId',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner', 'admin']),
  workspaceController.updateWorkspace
);

router.delete(
  '/:workspaceId',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner']),
  workspaceController.deleteWorkspace
);

router.get(
  '/:workspaceId/members',
  requireAuth,
  requireWorkspaceMember,
  workspaceController.listMembers
);

router.post(
  '/:workspaceId/invitations',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner', 'admin']),
  workspaceController.inviteMember
);

router.patch(
  '/:workspaceId/members/:membershipId',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner', 'admin']),
  workspaceController.updateMemberRole
);

router.delete(
  '/:workspaceId/members/:membershipId',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner', 'admin']),
  workspaceController.removeMember
);


// Workspace-scoped teams
router.get(
  '/:workspaceId/teams',
  requireAuth,
  requireWorkspaceMember,
  teamController.listTeams
);

router.post(
  '/:workspaceId/teams',
  requireAuth,
  requireWorkspaceMember,
  teamController.createTeam
);

// Workspace-scoped issues
router.get(
  '/:workspaceId/issues',
  requireAuth,
  requireWorkspaceMember,
  issueController.listWorkspaceIssues
);

// Workspace-scoped labels
router.use('/:workspaceId/labels', workspaceLabelsRouter);

// Workspace-scoped projects
router.use('/:workspaceId/projects', workspaceProjectsRouter);

// Workspace-scoped search
router.use('/:workspaceId/search', workspaceSearchRouter);

// Workspace-scoped saved views
router.use('/:workspaceId/saved-views', workspaceViewsRouter);

// Workspace-scoped notifications
router.use('/:workspaceId/notifications', workspaceNotificationsRouter);

export default router;
