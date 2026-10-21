import { Router } from 'express';
import * as workspaceController from './workspace.controller.js';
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

export default router;
