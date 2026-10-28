import mongoose from 'mongoose';
import { User } from '../modules/users/user.model.js';
import { Membership } from '../modules/memberships/membership.model.js';

export async function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required. Please sign in.',
        details: [],
      },
    });
  }

  try {
    const user = await User.findById(req.session.userId);
    if (!user) {
      req.session.destroy();
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'User session is invalid. Please sign in again.',
          details: [],
        },
      });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireWorkspaceMember(req, res, next) {
  const { workspaceId } = req.params;

  if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid workspace identifier',
        details: [],
      },
    });
  }

  try {
    const membership = await Membership.findOne({
      workspaceId,
      userId: req.user._id,
      status: 'active',
    });

    if (!membership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not a member of this workspace',
          details: [],
        },
      });
    }

    req.membership = membership;
    req.workspace = { _id: membership.workspaceId };
    next();
  } catch (err) {
    next(err);
  }
}

export const requireWorkspaceAccess = requireWorkspaceMember;

export function requireWorkspaceRole(allowedRoles = ['owner', 'admin']) {
  return (req, res, next) => {
    if (!req.membership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Workspace membership context missing',
          details: [],
        },
      });
    }

    if (!allowedRoles.includes(req.membership.role)) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: `This action requires one of the following roles: ${allowedRoles.join(', ')}`,
          details: [],
        },
      });
    }

    next();
  };
}

export async function requireTeamAccess(req, res, next) {
  const { teamId } = req.params;

  if (!teamId || !mongoose.Types.ObjectId.isValid(teamId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid team identifier',
        details: [],
      },
    });
  }

  try {
    const { Team } = await import('../modules/teams/team.model.js');
    const { TeamMembership } = await import('../modules/teams/teamMembership.model.js');

    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Team not found',
          details: [],
        },
      });
    }

    // Verify user is an active member of the team's workspace
    const workspaceMembership = await Membership.findOne({
      workspaceId: team.workspaceId,
      userId: req.user._id,
      status: 'active',
    });

    if (!workspaceMembership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have access to this team workspace',
          details: [],
        },
      });
    }

    // Check optional team-specific membership
    const teamMembership = await TeamMembership.findOne({
      teamId: team._id,
      userId: req.user._id,
    });

    req.team = team;
    req.membership = workspaceMembership;
    req.teamMembership = teamMembership;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireTeamLead(req, res, next) {
  const isWorkspaceAdmin =
    req.membership && (req.membership.role === 'owner' || req.membership.role === 'admin');
  const isTeamLead = req.teamMembership && req.teamMembership.role === 'lead';

  if (!isWorkspaceAdmin && !isTeamLead) {
    return res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'This operation requires team lead or workspace administrator privileges',
        details: [],
      },
    });
  }

  next();
}

export async function requireIssueAccess(req, res, next) {
  const { issueId } = req.params;

  if (!issueId || !mongoose.Types.ObjectId.isValid(issueId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid issue identifier',
        details: [],
      },
    });
  }

  try {
    const { Issue } = await import('../modules/issues/issue.model.js');
    const issue = await Issue.findById(issueId);
    if (!issue) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Issue not found',
          details: [],
        },
      });
    }

    const workspaceMembership = await Membership.findOne({
      workspaceId: issue.workspaceId,
      userId: req.user._id,
      status: 'active',
    });

    if (!workspaceMembership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have access to this issue',
          details: [],
        },
      });
    }

    req.issue = issue;
    req.membership = workspaceMembership;
    next();
  } catch (err) {
    next(err);
  }
}
