import prisma from '../database/prisma.js';
import { supabaseAdmin } from '../database/supabase.js';
import { validateApiKey } from '../modules/apiKeys/apiKey.service.js';
import { isValidUUID, serialize } from '../database/utils.js';

export async function requireAuth(req, res, next) {
  // 1. Check Bearer Token (Personal API Key or Supabase JWT)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const rawKey = authHeader.slice(7).trim();

    // 1a. Personal API Key (for MCP server or external tools)
    if (rawKey.startsWith('orb_')) {
      try {
        const authResult = await validateApiKey(rawKey);
        if (authResult) {
          req.user = serialize(authResult.user);
          req.apiKey = serialize(authResult.apiKey);
          return next();
        }
        return res.status(401).json({
          error: {
            code: 'INVALID_API_KEY',
            message: 'Invalid or expired API key. Please check your token.',
            details: [],
          },
        });
      } catch (err) {
        return next(err);
      }
    }

    // 1b. Supabase JWT Authentication
    if (supabaseAdmin) {
      let supabaseUser = null;
      try {
        const { data, error } = await supabaseAdmin.auth.getUser(rawKey);
        if (!error && data?.user) {
          supabaseUser = data.user;
        }
      } catch (err) {
        console.warn('Supabase token verification error:', err.message);
      }

      if (supabaseUser) {
        try {
          let user = await prisma.user.findUnique({
            where: { id: supabaseUser.id },
          });

          if (!user) {
            const fallbackName =
              supabaseUser.user_metadata?.name ||
              supabaseUser.user_metadata?.full_name ||
              (supabaseUser.email ? supabaseUser.email.split('@')[0] : 'User');

            try {
              user = await prisma.user.create({
                data: {
                  id: supabaseUser.id,
                  email: supabaseUser.email || `${supabaseUser.id}@orbital.internal`,
                  name: fallbackName,
                  avatarUrl: supabaseUser.user_metadata?.avatar_url || null,
                },
              });
            } catch (createErr) {
              if (createErr.code === 'P2002') {
                user = await prisma.user.findUnique({
                  where: { id: supabaseUser.id },
                });
                if (!user) throw createErr;
              } else {
                throw createErr;
              }
            }
          }

          req.supabaseUser = supabaseUser;
          req.user = serialize(user);
          return next();
        } catch (err) {
          return next(err);
        }
      }
    }
  }

  // 2. Fall back to Cookie Session (if present)
  if (req.session && req.session.userId) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.session.userId },
      });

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

      req.user = serialize(user);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  return res.status(401).json({
    error: {
      code: 'UNAUTHORIZED',
      message: 'Authentication required. Please sign in.',
      details: [],
    },
  });
}

export async function requireWorkspaceMember(req, res, next) {
  const { workspaceId } = req.params;

  if (!workspaceId || !isValidUUID(workspaceId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid workspace identifier',
        details: [],
      },
    });
  }

  try {
    const membership = await prisma.workspaceMembership.findFirst({
      where: {
        workspaceId,
        userId: req.user.id,
      },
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

    req.membership = serialize(membership);
    req.workspace = { id: membership.workspaceId, _id: membership.workspaceId };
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

  if (!teamId || !isValidUUID(teamId)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid team identifier',
        details: [],
      },
    });
  }

  try {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
    });

    if (!team) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Team not found',
          details: [],
        },
      });
    }

    // Verify user is a member of the team's workspace
    const workspaceMembership = await prisma.workspaceMembership.findFirst({
      where: {
        workspaceId: team.workspaceId,
        userId: req.user.id,
      },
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
    const teamMembership = await prisma.teamMembership.findFirst({
      where: {
        teamId: team.id,
        userId: req.user.id,
      },
    });

    req.team = serialize(team);
    req.membership = serialize(workspaceMembership);
    req.teamMembership = teamMembership ? serialize(teamMembership) : null;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireTeamLead(req, res, next) {
  const isWorkspaceAdmin =
    req.membership && (req.membership.role === 'owner' || req.membership.role === 'admin');
  const isTeamLead = req.teamMembership && (req.teamMembership.role === 'lead' || req.teamMembership.role === 'admin');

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
  const isUUID = isValidUUID(issueId);
  const isIdentifier = /^[A-Z][A-Z0-9]{1,5}-\d+$/i.test(issueId);

  if (!issueId || (!isUUID && !isIdentifier)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid issue identifier',
        details: [],
      },
    });
  }

  try {
    let workspaceScope = {};
    if (req.params.workspaceId) {
      workspaceScope = { workspaceId: req.params.workspaceId };
    } else if (!isUUID) {
      const candidateWorkspaceId =
        req.query?.workspaceId || req.headers?.['x-workspace-id'];
      if (candidateWorkspaceId && isValidUUID(String(candidateWorkspaceId))) {
        workspaceScope = { workspaceId: String(candidateWorkspaceId) };
      } else {
        const userMemberships = await prisma.workspaceMembership.findMany({
          where: { userId: req.user.id },
          select: { workspaceId: true },
        });
        const allowedWorkspaceIds = userMemberships.map((m) => m.workspaceId);
        if (allowedWorkspaceIds.length === 0) {
          return res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: 'Issue not found',
              details: [],
            },
          });
        }
        workspaceScope = { workspaceId: { in: allowedWorkspaceIds } };
      }
    }

    const issue = isUUID
      ? await prisma.issue.findFirst({ where: { id: issueId, ...workspaceScope } })
      : await prisma.issue.findFirst({
          where: { identifier: issueId.toUpperCase(), ...workspaceScope },
          orderBy: { createdAt: 'asc' },
        });

    if (!issue) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Issue not found',
          details: [],
        },
      });
    }

    const workspaceMembership = await prisma.workspaceMembership.findFirst({
      where: {
        workspaceId: issue.workspaceId,
        userId: req.user.id,
      },
    });

    if (!workspaceMembership) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Issue not found',
          details: [],
        },
      });
    }

    req.issue = serialize(issue);
    req.membership = serialize(workspaceMembership);
    next();
  } catch (err) {
    next(err);
  }
}
