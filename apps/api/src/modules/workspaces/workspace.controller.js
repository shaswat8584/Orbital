import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  inviteMemberSchema,
  updateMemberRoleSchema,
} from './workspace.validation.js';
import * as workspaceService from './workspace.service.js';
import * as inviteLinkService from './inviteLink.service.js';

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
          message: parseResult.error.issues[0]?.message || 'Invalid workspace input',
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
          message: parseResult.error.issues[0]?.message || 'Invalid workspace update input',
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
    const members = await workspaceService.listWorkspaceMembers(req.params.workspaceId, req.user._id);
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
    if (!token || typeof token !== 'string') {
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

export async function getInvitationPreview(req, res, next) {
  try {
    const details = await workspaceService.getInvitationDetails(req.params.token);
    res.json({
      data: details,
    });
  } catch (err) {
    next(err);
  }
}

export async function getInviteLink(req, res, next) {
  try {
    const { workspaceId, projectId } = req.params;
    const link = await inviteLinkService.getInviteLink({ workspaceId, projectId });
    res.json({ data: { link } });
  } catch (err) {
    next(err);
  }
}

export async function resetInviteLink(req, res, next) {
  try {
    const { workspaceId, projectId } = req.params;
    const link = await inviteLinkService.resetInviteLink({ workspaceId, projectId, userId: req.user.id });
    res.status(201).json({ data: { link } });
  } catch (err) {
    next(err);
  }
}

export async function deleteInviteLink(req, res, next) {
  try {
    const { workspaceId, projectId } = req.params;
    await inviteLinkService.deleteInviteLink({ workspaceId, projectId });
    res.json({ data: { link: null } });
  } catch (err) {
    next(err);
  }
}

export async function resendInvitation(req, res, next) {
  try {
    const result = await workspaceService.resendWorkspaceInvitation({
      workspaceId: req.params.workspaceId,
      membershipId: req.params.membershipId,
      inviterId: req.user._id,
    });
    res.json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyPendingInvitations(req, res, next) {
  try {
    const invites = await workspaceService.listUserPendingInvitations(req.user);
    res.json({
      data: invites,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptPendingInvitation(req, res, next) {
  try {
    const result = await workspaceService.acceptPendingInvitationById({
      membershipId: req.params.membershipId,
      userId: req.user._id,
      userEmail: req.user.email,
    });
    res.json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function declinePendingInvitation(req, res, next) {
  try {
    const result = await workspaceService.declinePendingInvitation({
      membershipId: req.params.membershipId,
      userId: req.user._id,
      userEmail: req.user.email,
    });
    res.json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(req, res, next) {
  try {
    const parseResult = updateMemberRoleSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid member role input',
          details: parseResult.error.issues,
        },
      });
    }

    const member = await workspaceService.updateMemberRole({
      workspaceId: req.params.workspaceId,
      membershipId: req.params.membershipId,
      role: parseResult.data.role,
      actorRole: req.membership.role,
    });

    res.json({
      data: { member },
    });
  } catch (err) {
    next(err);
  }
}

export async function revokeInvitation(req, res, next) {
  try {
    await workspaceService.revokeWorkspaceInvitation({
      workspaceId: req.params.workspaceId,
      invitationId: req.params.invitationId,
    });
    res.json({ data: { message: 'Invitation revoked' } });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req, res, next) {
  try {
    await workspaceService.removeMemberFromWorkspace({
      workspaceId: req.params.workspaceId,
      membershipId: req.params.membershipId,
      actorRole: req.membership.role,
    });

    res.json({
      data: { message: 'Member removed from workspace successfully' },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkspace(req, res, next) {
  try {
    await workspaceService.deleteWorkspace({
      workspaceId: req.params.workspaceId,
      actorRole: req.membership.role,
    });

    res.json({
      data: { message: 'Workspace deleted successfully' },
    });
  } catch (err) {
    next(err);
  }
}

