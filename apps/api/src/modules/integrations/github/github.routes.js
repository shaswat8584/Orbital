import { Router } from 'express';
import {
  requireAuth,
  requireIssueAccess,
  requireWorkspaceMember,
  requireWorkspaceRole,
} from '../../../middleware/auth.js';
import * as githubController from './github.controller.js';

// Mounted at /api/v1/integrations/github
export const githubRouter = Router();
githubRouter.post('/profile', requireAuth, githubController.linkProfile);
githubRouter.delete('/profile', requireAuth, githubController.unlinkProfile);
githubRouter.post('/webhook', githubController.webhook);
githubRouter.get('/callback', githubController.installCallback);

// Mounted at /api/v1/workspaces/:workspaceId/integrations/github
export const workspaceGithubRouter = Router({ mergeParams: true });
workspaceGithubRouter.use(requireAuth, requireWorkspaceMember);
workspaceGithubRouter.get('/', githubController.getWorkspaceConfig);
workspaceGithubRouter.patch(
  '/',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.updateWorkspaceConfig
);
workspaceGithubRouter.delete(
  '/',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.disconnectWorkspace
);
workspaceGithubRouter.post(
  '/connect',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.connectWorkspace
);
workspaceGithubRouter.post(
  '/import',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.importIssues
);
workspaceGithubRouter.get(
  '/install-url',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.getInstallUrl
);
workspaceGithubRouter.get(
  '/repos',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.listRepos
);

// Mounted at /api/v1/issues/:issueId/links
export const issueLinksRouter = Router({ mergeParams: true });
issueLinksRouter.use(requireAuth, requireIssueAccess);
issueLinksRouter.get('/', githubController.listIssueLinks);
issueLinksRouter.post('/github', githubController.pushIssueLink);
issueLinksRouter.post('/github/retry', githubController.retryIssueLink);

export default githubRouter;
