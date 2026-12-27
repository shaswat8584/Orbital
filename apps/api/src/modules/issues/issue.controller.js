import {
  createIssueSchema,
  updateIssueSchema,
  listIssuesQuerySchema,
} from './issue.validation.js';
import { assertCanDelete } from '../../access/teamAccess.js';
import * as issueService from './issue.service.js';

export async function createIssue(req, res, next) {
  try {
    const parseResult = createIssueSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid issue input',
          details: parseResult.error.issues,
        },
      });
    }

    const issue = await issueService.createIssue({
      workspaceId: req.team.workspaceId,
      teamId: req.team._id,
      creatorId: req.user._id,
      actorRole: req.membership?.role,
      data: parseResult.data,
    });

    res.status(201).json({
      data: { issue },
    });
  } catch (err) {
    next(err);
  }
}

export async function getIssue(req, res, next) {
  try {
    const issue = await issueService.getIssueById(req.issue.id, req.issue.workspaceId, req.user._id);
    res.json({
      data: { issue },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateIssue(req, res, next) {
  try {
    const parseResult = updateIssueSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid issue update input',
          details: parseResult.error.issues,
        },
      });
    }

    const issue = await issueService.updateIssue(
      req.issue.id,
      req.issue.workspaceId,
      parseResult.data,
      req.user?._id
    );

    res.json({
      data: { issue },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteIssue(req, res, next) {
  try {
    assertCanDelete({
      access: req, userId: req.user._id, creatorId: req.issue.creatorId, resource: 'issue',
    });
    await issueService.deleteIssue(req.issue.id, req.issue.workspaceId);
    res.json({
      data: { message: 'Issue deleted successfully' },
    });
  } catch (err) {
    next(err);
  }
}

export async function listTeamIssues(req, res, next) {
  try {
    const queryResult = listIssuesQuerySchema.safeParse(req.query);
    if (!queryResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid query filters',
          details: queryResult.error.issues,
        },
      });
    }

    const { page, limit, sort, ...filters } = queryResult.data;

    const result = await issueService.listIssues({
      workspaceId: req.team.workspaceId,
      userId: req.user._id,
      teamId: req.team._id,
      filters,
      pagination: { page, limit },
      sort,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listWorkspaceIssues(req, res, next) {
  try {
    const queryResult = listIssuesQuerySchema.safeParse(req.query);
    if (!queryResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid query filters',
          details: queryResult.error.issues,
        },
      });
    }

    const { page, limit, sort, teamId, ...filters } = queryResult.data;

    const result = await issueService.listIssues({
      workspaceId: req.params.workspaceId,
      userId: req.user._id,
      teamId,
      filters,
      pagination: { page, limit },
      sort,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
}
