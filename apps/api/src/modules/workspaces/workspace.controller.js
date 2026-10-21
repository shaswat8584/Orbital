import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  inviteMemberSchema,
} from './workspace.validation.js';
import * as workspaceService from './workspace.service.js';

export async function listWorkspaces(req, res, next) {
  try {
    const workspaces = await workspaceService.listUserWorkspaces(req.user._id);
    res.json({
      data: workspaces,
    });
  } catch (err) {
    next(err);
  }
}

export async function createWorkspace(req, res, next) {
  try {
    const parseResult = createWorkspaceSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid workspace input',
          details: parseResult.error.issues,
        },
      });
    }

    const result = await workspaceService.createWorkspace({
      ...parseResult.data,
      userId: req.user._id,
    });

    res.status(201).json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getWorkspace(req, res, next) {
  try {
    const workspace = await workspaceService.getWorkspaceById(req.params.workspaceId);
    res.json({
      data: {
        workspace,
        currentRole: req.membership.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkspace(req, res, next) {
  try {
    const parseResult = updateWorkspaceSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid workspace update input',
          details: parseResult.error.issues,
        },
      });
    }

    const workspace = await workspaceService.updateWorkspace(
      req.params.workspaceId,
      parseResult.data
    );

    res.json({
      data: { workspace },
    });
  } catch (err) {
    next(err);
  }
}

export async function listMembers(req, res, next) {
  try {
    const members = await workspaceService.listWorkspaceMembers(req.params.workspaceId);
    res.json({
      data: members,
    });
  } catch (err) {
    next(err);
  }
}

export async function inviteMember(req, res, next) {
  try {
    const parseResult = inviteMemberSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid invitation input',
          details: parseResult.error.issues,
        },
      });
    }

    const result = await workspaceService.inviteMemberToWorkspace({
      workspaceId: req.params.workspaceId,
      inviterId: req.user._id,
      ...parseResult.data,
    });

    res.status(201).json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitation(req, res, next) {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invitation token is required',
          details: [],
        },
      });
    }

    const membership = await workspaceService.acceptWorkspaceInvitation({
      token,
      userId: req.user._id,
    });

    res.json({
      data: { membership },
    });
  } catch (err) {
    next(err);
  }
}
