import crypto from 'crypto';
import { Workspace } from './workspace.model.js';
import { Membership } from '../memberships/membership.model.js';
import { User } from '../users/user.model.js';
import { Team } from '../teams/team.model.js';
import { TeamMembership } from '../teams/teamMembership.model.js';
import { createTeam, generateDefaultTeamKey } from '../teams/team.service.js';
import { Issue } from '../issues/issue.model.js';
import { Project } from '../projects/project.model.js';
import { Label } from '../labels/label.model.js';
import { Comment } from '../comments/comment.model.js';
import { Activity } from '../activities/activity.model.js';
import { SavedView } from '../views/view.model.js';
import { Notification } from '../notifications/notification.model.js';

function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

export async function listUserWorkspaces(userId) {
  const memberships = await Membership.find({ userId, status: 'active' })
    .populate('workspaceId')
    .sort({ createdAt: -1 });

  return memberships
    .filter((m) => m.workspaceId !== null)
    .map((m) => ({
      ...m.workspaceId.toJSON(),
      role: m.role,
      membershipId: m.id,
    }));
}

export async function createWorkspace({ name, slug, userId }) {
  let finalSlug = slug ? slug.toLowerCase().trim() : slugify(name);

  // If slug is empty (e.g. non-ascii name), generate a fallback
  if (!finalSlug) {
    finalSlug = `workspace-${crypto.randomBytes(4).toString('hex')}`;
  }

  // Check slug uniqueness
  const existing = await Workspace.findOne({ slug: finalSlug });
  if (existing) {
    // If slug was auto-generated, append random suffix
    if (!slug) {
      finalSlug = `${finalSlug}-${crypto.randomBytes(3).toString('hex')}`;
    } else {
      const error = new Error(`Workspace slug '${finalSlug}' is already taken`);
      error.statusCode = 409;
      error.code = 'SLUG_ALREADY_EXISTS';
      throw error;
    }
  }

  const workspace = await Workspace.create({
    name,
    slug: finalSlug,
    createdBy: userId,
  });

  // Assign initial owner membership
  const membership = await Membership.create({
    workspaceId: workspace._id,
    userId,
    role: 'owner',
    status: 'active',
  });

  // Automatically provision default team with the same workspace name
  const teamKey = generateDefaultTeamKey(workspace.name);
  const teamResult = await createTeam({
    workspaceId: workspace._id,
    name: workspace.name,
    key: teamKey,
    description: `Default team for ${workspace.name}`,
    userId,
  });

  return {
    workspace: workspace.toJSON(),
    membership: membership.toJSON(),
    team: teamResult.team,
  };
}

export async function getWorkspaceById(workspaceId) {
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  return workspace.toJSON();
}

export async function updateWorkspace(workspaceId, { name, slug }) {
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (name !== undefined) workspace.name = name;

  if (slug !== undefined && slug !== workspace.slug) {
    const finalSlug = slug.toLowerCase().trim();
    const existing = await Workspace.findOne({ slug: finalSlug });
    if (existing && existing._id.toString() !== workspaceId) {
      const error = new Error(`Workspace slug '${finalSlug}' is already taken`);
      error.statusCode = 409;
      error.code = 'SLUG_ALREADY_EXISTS';
      throw error;
    }
    workspace.slug = finalSlug;
  }

  await workspace.save();
  return workspace.toJSON();
}

export async function listWorkspaceMembers(workspaceId) {
  const memberships = await Membership.find({ workspaceId })
    .populate('userId', 'name email avatarUrl')
    .sort({ createdAt: 1 });

  return memberships.map((m) => ({
    id: m.id,
    role: m.role,
    status: m.status,
    user: m.userId ? m.userId.toJSON() : null,
    invitationToken: m.status === 'invited' ? m.invitationToken : undefined,
    invitationExpiresAt: m.status === 'invited' ? m.invitationExpiresAt : undefined,
    createdAt: m.createdAt,
  }));
}

export async function inviteMemberToWorkspace({ workspaceId, inviterId, email, role = 'member' }) {
  let user = await User.findOne({ email });
  if (!user) {
    // Create placeholder invited user
    user = await User.create({
      name: email.split('@')[0],
      email,
      passwordHash: await User.hashPassword(crypto.randomBytes(16).toString('hex')),
    });
  }

  const existingMembership = await Membership.findOne({ workspaceId, userId: user._id });
  if (existingMembership) {
    if (existingMembership.status === 'active') {
      const error = new Error('This user is already an active member of this workspace');
      error.statusCode = 409;
      error.code = 'MEMBER_ALREADY_EXISTS';
      throw error;
    }
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  let membership;
  if (existingMembership) {
    existingMembership.role = role;
    existingMembership.status = 'invited';
    existingMembership.invitedBy = inviterId;
    existingMembership.invitationTokenHash = tokenHash;
    existingMembership.invitationExpiresAt = expiresAt;
    membership = await existingMembership.save();
  } else {
    membership = await Membership.create({
      workspaceId,
      userId: user._id,
      role,
      status: 'invited',
      invitedBy: inviterId,
      invitationTokenHash: tokenHash,
      invitationExpiresAt: expiresAt,
    });
  }

  return {
    membership: membership.toJSON(),
    invitationToken: rawToken,
    user: user.toJSON(),
  };
}

export async function getInvitationDetails(token) {
  if (!token || typeof token !== 'string') {
    const error = new Error('Invitation token is required');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
  const membership = await Membership.findOne({
    invitationTokenHash: tokenHash,
    status: 'invited',
  })
    .populate('workspaceId', 'name slug')
    .populate('invitedBy', 'name email avatarUrl')
    .populate('userId', 'email name');

  if (!membership) {
    const error = new Error('Invalid or expired invitation link');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (membership.invitationExpiresAt && membership.invitationExpiresAt < new Date()) {
    const error = new Error('This invitation link has expired');
    error.statusCode = 410;
    error.code = 'INVITATION_EXPIRED';
    throw error;
  }

  return {
    workspace: membership.workspaceId ? membership.workspaceId.toJSON() : null,
    inviter: membership.invitedBy ? membership.invitedBy.toJSON() : null,
    role: membership.role,
    email: membership.userId?.email || null,
    expiresAt: membership.invitationExpiresAt,
  };
}

export async function acceptWorkspaceInvitation({ token, userId }) {
  const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
  const membership = await Membership.findOne({
    invitationTokenHash: tokenHash,
    status: 'invited',
  });

  if (!membership) {
    const error = new Error('Invalid or expired invitation token');
    error.statusCode = 400;
    error.code = 'INVALID_INVITATION';
    throw error;
  }

  if (membership.invitationExpiresAt && membership.invitationExpiresAt < new Date()) {
    const error = new Error('Invitation has expired');
    error.statusCode = 400;
    error.code = 'INVITATION_EXPIRED';
    throw error;
  }

  // Activate membership
  membership.userId = userId;
  membership.status = 'active';
  membership.invitationTokenHash = null;
  membership.invitationExpiresAt = null;
  await membership.save();

  // Auto-enroll user into workspace default team(s) with 'member' role
  const teams = await Team.find({ workspaceId: membership.workspaceId }).sort({ createdAt: 1 });
  for (const team of teams) {
    const existingTeamMembership = await TeamMembership.findOne({
      workspaceId: membership.workspaceId,
      teamId: team._id,
      userId,
    });
    if (!existingTeamMembership) {
      await TeamMembership.create({
        workspaceId: membership.workspaceId,
        teamId: team._id,
        userId,
        role: 'member',
      });
    }
  }

  const workspace = await Workspace.findById(membership.workspaceId);
  return {
    ...membership.toJSON(),
    workspace: workspace ? workspace.toJSON() : null,
  };
}

export async function resendWorkspaceInvitation({ workspaceId, membershipId, inviterId }) {
  const membership = await Membership.findOne({
    _id: membershipId,
    workspaceId,
    status: 'invited',
  });

  if (!membership) {
    const error = new Error('Pending invitation not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  membership.invitationTokenHash = tokenHash;
  membership.invitationExpiresAt = expiresAt;
  membership.invitedBy = inviterId;
  await membership.save();

  return {
    invitationToken: rawToken,
    membership: membership.toJSON(),
  };
}

export async function listUserPendingInvitations(user) {
  const placeholderUsers = await User.find({ email: user.email }).select('_id');
  const userIds = [user._id, ...placeholderUsers.map((u) => u._id)];

  const pendingMemberships = await Membership.find({
    userId: { $in: userIds },
    status: 'invited',
  })
    .populate('workspaceId', 'name slug')
    .populate('invitedBy', 'name email avatarUrl');

  return pendingMemberships
    .filter((m) => m.workspaceId && (!m.invitationExpiresAt || m.invitationExpiresAt >= new Date()))
    .map((m) => ({
      membershipId: m.id,
      role: m.role,
      workspace: m.workspaceId.toJSON(),
      inviter: m.invitedBy ? m.invitedBy.toJSON() : null,
      expiresAt: m.invitationExpiresAt,
      createdAt: m.createdAt,
    }));
}

export async function acceptPendingInvitationById({ membershipId, userId, userEmail }) {
  const placeholderUsers = await User.find({ email: userEmail }).select('_id');
  const userIds = [userId, ...placeholderUsers.map((u) => u._id)];

  const membership = await Membership.findOne({
    _id: membershipId,
    userId: { $in: userIds },
    status: 'invited',
  });

  if (!membership) {
    const error = new Error('Pending invitation not found or already accepted');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (membership.invitationExpiresAt && membership.invitationExpiresAt < new Date()) {
    const error = new Error('Invitation has expired');
    error.statusCode = 400;
    error.code = 'INVITATION_EXPIRED';
    throw error;
  }

  membership.userId = userId;
  membership.status = 'active';
  membership.invitationTokenHash = null;
  membership.invitationExpiresAt = null;
  await membership.save();

  // Auto-enroll into workspace default team(s)
  const teams = await Team.find({ workspaceId: membership.workspaceId }).sort({ createdAt: 1 });
  for (const team of teams) {
    const existingTeamMembership = await TeamMembership.findOne({
      workspaceId: membership.workspaceId,
      teamId: team._id,
      userId,
    });
    if (!existingTeamMembership) {
      await TeamMembership.create({
        workspaceId: membership.workspaceId,
        teamId: team._id,
        userId,
        role: 'member',
      });
    }
  }

  const workspace = await Workspace.findById(membership.workspaceId);
  return {
    ...membership.toJSON(),
    workspace: workspace ? workspace.toJSON() : null,
  };
}

export async function declinePendingInvitation({ membershipId, userId, userEmail }) {
  const placeholderUsers = await User.find({ email: userEmail }).select('_id');
  const userIds = [userId, ...placeholderUsers.map((u) => u._id)];

  const result = await Membership.deleteOne({
    _id: membershipId,
    userId: { $in: userIds },
    status: 'invited',
  });

  if (result.deletedCount === 0) {
    const error = new Error('Pending invitation not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return { success: true };
}

export async function updateMemberRole({ workspaceId, membershipId, role, actorRole }) {
  const membership = await Membership.findOne({ _id: membershipId, workspaceId });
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

  membership.role = role;
  await membership.save();

  const populated = await Membership.findById(membership._id).populate('userId', 'name email avatarUrl');
  return {
    id: populated.id,
    role: populated.role,
    status: populated.status,
    user: populated.userId ? populated.userId.toJSON() : null,
    createdAt: populated.createdAt,
  };
}

export async function removeMemberFromWorkspace({ workspaceId, membershipId, actorRole }) {
  const membership = await Membership.findOne({ _id: membershipId, workspaceId });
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

  const workspaceTeams = await Team.find({ workspaceId }).select('_id');
  const teamIds = workspaceTeams.map((t) => t._id);
  await TeamMembership.deleteMany({ teamId: { $in: teamIds }, userId: membership.userId });

  await Membership.deleteOne({ _id: membership._id });
  return { success: true };
}

export async function deleteWorkspace({ workspaceId, actorRole }) {
  if (actorRole !== 'owner') {
    const error = new Error('Only the workspace owner can delete the workspace');
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) {
    const error = new Error('Workspace not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const workspaceTeams = await Team.find({ workspaceId }).select('_id');
  const teamIds = workspaceTeams.map((t) => t._id);

  await Promise.all([
    TeamMembership.deleteMany({ teamId: { $in: teamIds } }),
    Team.deleteMany({ workspaceId }),
    Issue.deleteMany({ workspaceId }),
    Project.deleteMany({ workspaceId }),
    Label.deleteMany({ workspaceId }),
    Comment.deleteMany({ workspaceId }),
    Activity.deleteMany({ workspaceId }),
    SavedView.deleteMany({ workspaceId }),
    Notification.deleteMany({ workspaceId }),
    Membership.deleteMany({ workspaceId }),
    Workspace.deleteOne({ _id: workspaceId }),
  ]);

  return { success: true };
}

