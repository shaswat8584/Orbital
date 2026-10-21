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
    next();
  } catch (err) {
    next(err);
  }
}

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
