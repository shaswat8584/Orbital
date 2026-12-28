import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import * as workspaceController from './workspace.controller.js';
import * as teamController from '../teams/team.controller.js';
import * as issueController from '../issues/issue.controller.js';
import { workspaceLabelsRouter } from '../labels/label.routes.js';
import { workspaceProjectsRouter } from '../projects/project.routes.js';
import { workspaceSearchRouter } from '../search/search.routes.js';
import { workspaceViewsRouter } from '../views/view.routes.js';
import { workspaceNotificationsRouter } from '../notifications/notification.routes.js';
import { workspaceGithubRouter } from '../integrations/github/github.routes.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole,
} from '../../middleware/auth.js';
import { env } from '../../config/env.js';

const router = Router();

function invitationLimiter(max) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 1000 : max,
    // Count per person once signed in. A shared office address must not block a whole team.
    keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many invitation requests. Wait a few minutes and try again.',
        details: [],
      },
    },
    standardHeaders: true,
    legacyHeaders: false,
  });
}
const sendLimiter = invitationLimiter(50);
const openLimiter = invitationLimiter(100);

// User pending invitations routes (authenticated user)
router.get('/invitations/my-pending', requireAuth, workspaceController.listMyPendingInvitations);
router.post('/invitations/my-pending/:membershipId/accept', requireAuth, workspaceController.acceptPendingInvitation);
router.post('/invitations/my-pending/:membershipId/decline', requireAuth, workspaceController.declinePendingInvitation);
router.post('/invitations/pending/:membershipId/accept', requireAuth, workspaceController.acceptPendingInvitation);
router.post('/invitations/pending/:membershipId/decline', requireAuth, workspaceController.declinePendingInvitation);

// Public invitation preview routes (unauthenticated)
router.get('/invitations/preview/:token', openLimiter, workspaceController.getInvitationPreview);
router.get('/invitations/:token', openLimiter, workspaceController.getInvitationPreview);

// Workspaces list and creation (authenticated user)
router.get('/', requireAuth, workspaceController.listWorkspaces);
router.post('/', requireAuth, workspaceController.createWorkspace);
router.post('/invitations/accept', requireAuth, openLimiter, workspaceController.acceptInvitation);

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
  sendLimiter,
  workspaceController.inviteMember
);

router.post(
  '/:workspaceId/invitations/:membershipId/resend',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner', 'admin']),
  sendLimiter,
  workspaceController.resendInvitation
);

router.delete(
  '/:workspaceId/invitations/:invitationId',
  requireAuth,
  requireWorkspaceMember,
  requireWorkspaceRole(['owner', 'admin']),
  workspaceController.revokeInvitation
);

// Reusable invite links for the whole workspace or for one project
const inviteLinkPaths = ['/:workspaceId/invite-link', '/:workspaceId/projects/:projectId/invite-link'];
const inviteLinkAccess = [requireAuth, requireWorkspaceMember, requireWorkspaceRole(['owner', 'admin'])];
router.get(inviteLinkPaths, inviteLinkAccess, workspaceController.getInviteLink);
router.post(inviteLinkPaths, inviteLinkAccess, sendLimiter, workspaceController.resetInviteLink);
router.delete(inviteLinkPaths, inviteLinkAccess, workspaceController.deleteInviteLink);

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

// Workspace-scoped GitHub integration
router.use('/:workspaceId/integrations/github', workspaceGithubRouter);

export default router;
