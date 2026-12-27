import { Router } from 'express';
import * as projectController from './project.controller.js';
import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { resolveTeamAccess } from '../../access/teamAccess.js';
import { requireAuth, requireWorkspaceMember } from '../../middleware/auth.js';

// Middleware to verify access to a specific project
export async function requireProjectAccess(req, res, next) {
  try {
    const { projectId } = req.params;
    if (!projectId || !isValidUUID(projectId)) {
      const error = new Error('Invalid project ID format');
      error.statusCode = 400;
      error.code = 'INVALID_ID';
      throw error;
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });
    if (!project) {
      const error = new Error('Project not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    // Verify user is an active member of the project's workspace
    const membership = await prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: project.workspaceId,
          userId: req.user._id,
        },
      },
    });

    if (!membership) {
      const error = new Error('You do not have access to this project');
      error.statusCode = 403;
      error.code = 'FORBIDDEN';
      throw error;
    }

    const access = await resolveTeamAccess({
      workspaceId: project.workspaceId, teamId: project.teamId, userId: req.user._id,
    });
    if (!access) {
      const error = new Error('Project not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    req.project = serialize(project);
    req.workspace = { _id: project.workspaceId };
    req.membership = serialize(membership);
    req.teamMembership = access.teamMembership;
    next();
  } catch (err) {
    next(err);
  }
}

// Router for workspace-scoped projects: /api/v1/workspaces/:workspaceId/projects
export const workspaceProjectsRouter = Router({ mergeParams: true });
workspaceProjectsRouter.use(requireAuth, requireWorkspaceMember);
workspaceProjectsRouter.get('/', projectController.listProjects);
workspaceProjectsRouter.post('/', projectController.createProject);

// Router for individual project operations: /api/v1/projects/:projectId
const projectRouter = Router();
projectRouter.use('/:projectId', requireAuth, requireProjectAccess);
projectRouter.get('/:projectId', projectController.getProject);
projectRouter.patch('/:projectId', projectController.updateProject);
projectRouter.delete('/:projectId', projectController.deleteProject);
projectRouter.get('/:projectId/issues', projectController.getProjectIssues);

export default projectRouter;
