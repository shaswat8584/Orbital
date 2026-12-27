import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../../config/env.js';
import {
  requireAuth,
  requireIssueAccess,
  requireWorkspaceMember,
  requireWorkspaceRole,
} from '../../../middleware/auth.js';
import * as githubController from './github.controller.js';

const githubPublicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 120,
  message: {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many GitHub integration requests. Please try again later.',
      details: [],
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Mounted at /api/v1/integrations/github
export const githubRouter = Router();
githubRouter.post('/profile', requireAuth, githubController.linkProfile);
githubRouter.delete('/profile', requireAuth, githubController.unlinkProfile);
// No rate limit: GitHub sends from few addresses and does not redeliver a rejected event by itself.
// The signature check rejects everyone else.
githubRouter.post('/webhook', githubController.webhook);
githubRouter.get('/callback', githubPublicLimiter, githubController.installCallback);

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
  '/oauth-url',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.getOAuthPickerUrl
);
workspaceGithubRouter.get(
  '/available-installations',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.listAvailableInstallations
);
workspaceGithubRouter.post(
  '/connect-verified',
  requireWorkspaceRole(['owner', 'admin']),
  githubController.connectVerified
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
