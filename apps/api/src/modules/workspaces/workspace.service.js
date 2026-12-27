import crypto from 'crypto';
import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';
import { generateDefaultTeamKey, releaseOpenWork } from '../teams/team.service.js';
import { getVisibleTeamIds } from '../../access/teamAccess.js';
import { RESERVED_SLUGS } from './workspace.validation.js';

// Only the hash is stored. The token itself exists in the link given to the admin.
function hashInvitationToken(token) {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

export async function listUserWorkspaces(userId) {
  const memberships = await prisma.workspaceMembership.findMany({
    where: { userId },
    include: { workspace: true },
    orderBy: { createdAt: 'desc' },
  });

  return memberships
    .filter((m) => m.workspace !== null)
    .map((m) => ({
      ...serialize(m.workspace),
      role: m.role,
      membershipId: m.id,
    }));
}

export async function createWorkspace({ name, slug, userId }) {
  let finalSlug = slug ? slug.toLowerCase().trim() : slugify(name);

  if (!finalSlug) {
    finalSlug = `workspace-${crypto.randomBytes(4).toString('hex')}`;
  }
  if (!slug && RESERVED_SLUGS.has(finalSlug)) finalSlug += '-workspace';

  const existing = await prisma.workspace.findUnique({
    where: { slug: finalSlug },
  });

  if (existing) {
    if (!slug) {
      finalSlug = `${finalSlug}-${crypto.randomBytes(3).toString('hex')}`;
    } else {
      const error = new Error(`Workspace slug '${finalSlug}' is already taken`);
      error.statusCode = 409;
      error.code = 'SLUG_ALREADY_EXISTS';
      throw error;
    }
  }

  const teamKey = generateDefaultTeamKey(name);

  const workspace = await prisma.workspace.create({
    data: {
      name,
      slug: finalSlug,
      createdById: userId,
      memberships: {
        create: {
          userId,
          role: 'owner',
        },
      },
      teams: {
        create: {
          name,
          key: teamKey,
          description: `Default team for ${name}`,
          createdById: userId,
          statuses: {
            create: [
              { name: 'Backlog', category: 'backlog', position: 0 },
              { name: 'Todo', category: 'unstarted', position: 1 },
              { name: 'In Progress', category: 'started', position: 2 },
              { name: 'Done', category: 'completed', position: 3 },
              { name: 'Canceled', category: 'canceled', position: 4 },
            ],
          },
          memberships: {
            create: {
              userId,
              role: 'lead',
            },
          },
        },
      },
    },
    include: {
      memberships: true,
      teams: {
        include: {
          statuses: { orderBy: { position: 'asc' } },
          memberships: true,
        },
      },
    },
  });

  const membership = workspace.memberships[0];
  const team = workspace.teams[0];

  return {
    workspace: serialize(workspace),
    membership: { ...serialize(membership), status: 'active' },
    team: { ...serialize(team), memberCount: team.memberships?.length || 1 },
  };
}

export async function getWorkspaceById(workspaceId) {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return serialize(workspace);
}

export async function updateWorkspace(workspaceId, { name, slug }) {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const data = {};
  if (name !== undefined) data.name = name;

  if (slug !== undefined && slug !== workspace.slug) {
    const finalSlug = slug.toLowerCase().trim();
    const existing = await prisma.workspace.findUnique({
      where: { slug: finalSlug },
    });
    if (existing && existing.id !== workspaceId) {
      const error = new Error(`Workspace slug '${finalSlug}' is already taken`);
      error.statusCode = 409;
      error.code = 'SLUG_ALREADY_EXISTS';
      throw error;
    }
    data.slug = finalSlug;
  }

  const updated = await prisma.workspace.update({
    where: { id: workspaceId },
    data,
  });

  return serialize(updated);
}

export async function listWorkspaceMembers(workspaceId, viewerId = null) {
  // Callers learn who belongs to the teams they can see, and nothing about other teams.
  const visibleTeamIds = viewerId ? await getVisibleTeamIds({ workspaceId, userId: viewerId }) : [];
  const teamRows = await prisma.teamMembership.findMany({
    where: {
      team: { workspaceId },
      ...(visibleTeamIds && { teamId: { in: visibleTeamIds } }),
    },
    select: { teamId: true, userId: true },
  });
  const memberships = await prisma.workspaceMembership.findMany({
    where: { workspaceId },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const invitations = await prisma.workspaceInvitation.findMany({
    where: { workspaceId, status: 'pending' },
    orderBy: { createdAt: 'asc' },
  });

  const memberItems = memberships.map((m) => ({
    id: m.id,
    _id: m.id,
    role: m.role,
    status: 'active',
    user: serialize(m.user),
    teamIds: teamRows.filter((row) => row.userId === m.userId).map((row) => row.teamId),
    createdAt: m.createdAt,
  }));

  const inviteItems = invitations.map((inv) => ({
    id: inv.id,
    _id: inv.id,
    role: inv.role,
    status: 'invited',
    user: { email: inv.email, name: inv.email.split('@')[0] },
    invitationExpiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
  }));

  return [...memberItems, ...inviteItems];
}

export async function inviteMemberToWorkspace({ workspaceId, inviterId, email, role = 'member' }) {
  const normalizedEmail = email.toLowerCase().trim();

  // Check if active user already exists and is in workspace
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (user) {
    const existingMembership = await prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: user.id,
        },
      },
    });

    if (existingMembership) {
      const error = new Error('This user is already an active member of this workspace');
      error.statusCode = 409;
      error.code = 'MEMBER_ALREADY_EXISTS';
      throw error;
    }
  }

  const existingPending = await prisma.workspaceInvitation.findFirst({
    where: {
      workspaceId,
      email: normalizedEmail,
      status: 'pending',
    },
  });

  const conflict = Object.assign(new Error('A pending invitation already exists for this email address'), {
    statusCode: 409,
    code: 'INVITATION_ALREADY_EXISTS',
  });
  const now = new Date();
  if (existingPending && existingPending.expiresAt > now) throw conflict;

  const token = crypto.randomBytes(32).toString('hex');
  const data = {
    role,
    tokenHash: hashInvitationToken(token),
    inviterId,
    expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
  };
  let invitation;
  try {
    if (existingPending) {
      invitation = await prisma.workspaceInvitation.update({
        where: { id: existingPending.id, status: 'pending', expiresAt: { lte: now } },
        data,
      });
    } else {
      invitation = await prisma.workspaceInvitation.create({
        data: { ...data, workspaceId, email: normalizedEmail },
      });
    }
  } catch (err) {
    // A concurrent insert won the unique index, or a refresh already replaced the expired link.
    if (err.code === 'P2002' || (existingPending && err.code === 'P2025')) throw conflict;
    throw err;
  }

  return {
    membership: {
      id: invitation.id,
      _id: invitation.id,
      role: invitation.role,
      status: 'invited',
    },
    invitationToken: token,
    user: { email: normalizedEmail, name: normalizedEmail.split('@')[0] },
  };
}

export async function getInvitationDetails(token) {
  if (!token || typeof token !== 'string') {
    const error = new Error('Invitation token is required');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  const invitation = await prisma.workspaceInvitation.findUnique({
    where: { tokenHash: hashInvitationToken(token) },
    include: {
      workspace: { select: { id: true, name: true, slug: true } },
      inviter: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  if (!invitation || invitation.status !== 'pending') {
    const error = new Error('Invalid or expired invitation link');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (invitation.expiresAt < new Date()) {
    const error = new Error('This invitation link has expired');
    error.statusCode = 410;
    error.code = 'INVITATION_EXPIRED';
    throw error;
  }

  return {
    id: invitation.id,
    workspace: serialize(invitation.workspace),
    inviter: serialize(invitation.inviter),
    role: invitation.role,
    email: invitation.email,
    expiresAt: invitation.expiresAt,
  };
}

async function finishPendingInvitation(db, invitation, status) {
  const { count } = await db.workspaceInvitation.updateMany({
    where: {
      id: invitation.id,
      tokenHash: invitation.tokenHash,
      status: 'pending',
      expiresAt: { gt: new Date() },
    },
    data: { status },
  });
  if (!count) {
    const error = new Error('The invitation changed or expired. Check your latest invitation link.');
    error.statusCode = 409;
    error.code = 'INVITATION_NO_LONGER_PENDING';
    throw error;
  }
}

export async function acceptWorkspaceInvitation({ token, userId }) {
  const invitation = await prisma.workspaceInvitation.findUnique({
    where: { tokenHash: hashInvitationToken(token) },
  });
  return acceptInvitation(invitation, userId);
}

async function acceptInvitation(invitation, userId) {
  if (!invitation || invitation.status !== 'pending') {
    const error = new Error('Invalid or expired invitation token');
    error.statusCode = 400;
    error.code = 'INVALID_INVITATION';
    throw error;
  }

  if (invitation.expiresAt < new Date()) {
    const error = new Error('Invitation has expired');
    error.statusCode = 400;
    error.code = 'INVITATION_EXPIRED';
    throw error;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    const error = new Error('This invitation was sent to a different email address');
    error.statusCode = 403;
    error.code = 'INVITATION_EMAIL_MISMATCH';
    throw error;
  }

  const result = await prisma.$transaction(async (tx) => {
    await finishPendingInvitation(tx, invitation, 'accepted');

    // A second invitation must never overwrite an existing member's role.
    const membership = await tx.workspaceMembership.create({
      data: {
        workspaceId: invitation.workspaceId,
        userId,
        role: invitation.role,
      },
    });

    // Join the default (first) team only. Access to any other team is granted by its lead or an admin.
    const defaultTeam = await tx.team.findFirst({
      where: { workspaceId: invitation.workspaceId },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (defaultTeam) {
      await tx.teamMembership.upsert({
        where: { teamId_userId: { teamId: defaultTeam.id, userId } },
        update: {},
        create: { teamId: defaultTeam.id, userId, role: 'member' },
      });
    }

    const workspace = await tx.workspace.findUnique({
      where: { id: invitation.workspaceId },
    });

    return {
      ...serialize(membership),
      workspace: serialize(workspace),
    };
  }, { maxWait: 15000, timeout: 30000 });

  return result;
}

export async function revokeWorkspaceInvitation({ workspaceId, invitationId }) {
  const { count } = await prisma.workspaceInvitation.updateMany({
    where: { id: invitationId, workspaceId, status: 'pending' },
    data: { status: 'declined' },
  });
  if (!count) {
    throw Object.assign(new Error('Invitation is no longer pending. Refresh workspace members.'), {
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  }
}

export async function resendWorkspaceInvitation({ workspaceId, membershipId, inviterId }) {
  const invitation = await prisma.workspaceInvitation.findFirst({
    where: {
      id: membershipId,
      workspaceId,
      status: 'pending',
    },
  });

  if (!invitation) {
    const error = new Error('Pending invitation not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const updated = await prisma.workspaceInvitation.update({
    where: { id: invitation.id, status: 'pending', tokenHash: invitation.tokenHash },
    data: {
      tokenHash: hashInvitationToken(rawToken),
      expiresAt,
      inviterId,
    },
  });

  return {
    invitationToken: rawToken,
    membership: {
      id: updated.id,
      _id: updated.id,
      role: updated.role,
      status: 'invited',
      expiresAt: updated.expiresAt,
    },
  };
}

export async function listUserPendingInvitations(user) {
  const pendingInvitations = await prisma.workspaceInvitation.findMany({
    where: {
      email: user.email.toLowerCase().trim(),
      status: 'pending',
      expiresAt: { gte: new Date() },
    },
    include: {
      workspace: { select: { id: true, name: true, slug: true } },
      inviter: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return pendingInvitations.map((inv) => ({
    id: inv.id,
    _id: inv.id,
    membershipId: inv.id,
    role: inv.role,
    workspace: serialize(inv.workspace),
    inviter: serialize(inv.inviter),
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
  }));
}

export async function acceptPendingInvitationById({ membershipId, userId }) {
  const invitation = await prisma.workspaceInvitation.findUnique({
    where: { id: membershipId },
  });

  if (!invitation || invitation.status !== 'pending') {
    const error = new Error('Pending invitation not found or already accepted');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return acceptInvitation(invitation, userId);
}

export async function declinePendingInvitation({ membershipId, userEmail }) {
  const invitation = await prisma.workspaceInvitation.findUnique({
    where: { id: membershipId },
  });

  if (!invitation || invitation.status !== 'pending') {
    const error = new Error('Pending invitation not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (!userEmail || invitation.email.toLowerCase() !== userEmail.toLowerCase().trim()) {
    const error = new Error('You do not have permission to decline this invitation');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  await finishPendingInvitation(prisma, invitation, 'declined');

  return { success: true };
}

// Retain mappings for a future verified claim, but stop syncing immediately.
function releaseGithubConnections(tx, workspaceId, userId) {
  return tx.githubInstallation.updateMany({
    where: { workspaceId, connectedById: userId },
    data: { connectedById: null },
  });
}

export async function updateMemberRole({ workspaceId, membershipId, role, actorRole }) {
  const membership = await prisma.workspaceMembership.findFirst({
    where: { id: membershipId, workspaceId },
  });

  if (!membership) {
    const error = new Error('Membership not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (membership.role === 'owner') {
    const error = new Error('Cannot change the role of the workspace owner');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  if (actorRole !== 'owner' && role === 'owner') {
    const error = new Error('Only the owner can transfer workspace ownership');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  if (actorRole === 'admin' && membership.role === 'admin' && role !== 'admin') {
    const error = new Error('Only the workspace owner can modify administrator roles');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.workspaceMembership.update({
      where: { id: membershipId },
      data: { role },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });
    if (role === 'member') {
      await releaseGithubConnections(tx, workspaceId, membership.userId);
      // Former admins keep only the teams they actually belong to.
      const lostTeams = await tx.team.findMany({
        where: { workspaceId, memberships: { none: { userId: membership.userId } } },
        select: { id: true },
      });
      await releaseOpenWork(tx, {
        workspaceId, userId: membership.userId, teamIds: lostTeams.map((team) => team.id),
      });
    }
    return result;
  });

  return {
    id: updated.id,
    _id: updated.id,
    role: updated.role,
    status: 'active',
    user: serialize(updated.user),
    createdAt: updated.createdAt,
  };
}

export async function removeMemberFromWorkspace({ workspaceId, membershipId, actorRole }) {
  const membership = await prisma.workspaceMembership.findFirst({
    where: { id: membershipId, workspaceId },
  });

  if (!membership) {
    const error = new Error('Membership not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (membership.role === 'owner') {
    const error = new Error('Cannot remove the workspace owner');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  if (actorRole === 'admin' && membership.role === 'admin') {
    const error = new Error('Only the workspace owner can remove administrator accounts');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    // Remove from team memberships in this workspace
    const teams = await tx.team.findMany({
      where: { workspaceId },
      select: { id: true },
    });
    const teamIds = teams.map((t) => t.id);

    await tx.teamMembership.deleteMany({
      where: {
        teamId: { in: teamIds },
        userId: membership.userId,
      },
    });

    await releaseGithubConnections(tx, workspaceId, membership.userId);
    await tx.workspaceMembership.delete({
      where: { id: membership.id },
    });
    await releaseOpenWork(tx, { workspaceId, userId: membership.userId, teamIds });
  }, { maxWait: 15000, timeout: 30000 });

  return { success: true };
}

export async function deleteWorkspace({ workspaceId, actorRole }) {
  if (actorRole !== 'owner') {
    const error = new Error('Only the workspace owner can delete the workspace');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await prisma.workspace.delete({
    where: { id: workspaceId },
  });

  return { success: true };
}
