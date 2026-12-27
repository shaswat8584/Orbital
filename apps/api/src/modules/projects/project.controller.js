import { assertCanDelete } from '../../access/teamAccess.js';
import * as projectService from './project.service.js';
import * as issueService from '../issues/issue.service.js';
import {
  createProjectSchema,
  updateProjectSchema,
  listProjectsQuerySchema,
} from './project.validation.js';
import { listIssuesQuerySchema } from '../issues/issue.validation.js';

export async function createProject(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const validatedData = createProjectSchema.parse(req.body);
    const project = await projectService.createProject({
      workspaceId,
      data: validatedData,
      createdBy: req.user._id,
    });
    res.status(201).json({
      status: 'success',
      data: { project },
    });
  } catch (error) {
    next(error);
  }
}

export async function listProjects(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const validatedQuery = listProjectsQuerySchema.parse(req.query);
    const result = await projectService.listProjects({
      workspaceId,
      userId: req.user._id,
      query: validatedQuery,
    });
    res.status(200).json({
      status: 'success',
      data: result.projects,
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const workspaceId = req.workspace._id;
    const project = await projectService.getProject(projectId, workspaceId);
    res.status(200).json({
      status: 'success',
      data: { project },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const workspaceId = req.workspace._id;
    const validatedData = updateProjectSchema.parse(req.body);
    const project = await projectService.updateProject({
      projectId,
      workspaceId,
      updates: validatedData,
      actorId: req.user._id,
    });
    res.status(200).json({
      status: 'success',
      data: { project },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const workspaceId = req.workspace._id;
    assertCanDelete({
      access: req, userId: req.user._id, creatorId: req.project.createdById, resource: 'project',
    });
    await projectService.deleteProject(projectId, workspaceId);
    res.status(200).json({
      status: 'success',
      message: 'Project deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}

export async function getProjectIssues(req, res, next) {
  try {
    const { projectId } = req.params;
    const workspaceId = req.workspace._id;

    // Verify project exists in workspace if middleware did not already load it
    if (!req.project) {
      await projectService.getProject(projectId, workspaceId);
    }

    const validatedQuery = listIssuesQuerySchema.parse(req.query);
    const { page, limit, sort, teamId, ...filters } = validatedQuery;

    const result = await issueService.listIssues({
      workspaceId,
      userId: req.user._id,
      teamId,
      filters: { ...filters, projectId },
      pagination: { page, limit },
      sort,
    });

    res.status(200).json({
      status: 'success',
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}
