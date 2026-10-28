import { Router } from 'express';
import * as searchController from './search.controller.js';
import { requireAuth, requireWorkspaceMember } from '../../middleware/auth.js';

export const workspaceSearchRouter = Router({ mergeParams: true });
workspaceSearchRouter.use(requireAuth, requireWorkspaceMember);
workspaceSearchRouter.get('/', searchController.searchWorkspace);

export default workspaceSearchRouter;
