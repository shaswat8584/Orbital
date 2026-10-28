import { Team } from './team.model.js';
import { TeamMembership } from './teamMembership.model.js';
import { Membership } from '../memberships/membership.model.js';
import { Issue } from '../issues/issue.model.js';

export async function listWorkspaceTeams(workspaceId) {
  const teams = await Team.find({ workspaceId }).sort({ createdAt: 1 });

  // Get member counts for each team
  const teamsWithCounts = await Promise.all(
    teams.map(async (team) => {
      const memberCount = await TeamMembership.countDocuments({ teamId: team._id });
      return {
        ...team.toJSON(),
        memberCount,
      };
    })
  );

  return teamsWithCounts;
}

export async function createTeam({ workspaceId, name, key, description, userId }) {
  const formattedKey = key.trim().toUpperCase();

  // Check unique key within this workspace
  const existingKey = await Team.findOne({ workspaceId, key: formattedKey });
  if (existingKey) {
    const error = new Error(`Team with key '${formattedKey}' already exists in this workspace`);
    error.statusCode = 409;
    error.code = 'TEAM_KEY_ALREADY_EXISTS';
    throw error;
  }

  // Create team with default statuses
  const team = await Team.create({
    workspaceId,
    name,
    key: formattedKey,
    description: description || '',
    createdBy: userId,
  });

  // Assign creator as initial team lead
  const membership = await TeamMembership.create({
    workspaceId,
    teamId: team._id,
    userId,
    role: 'lead',
  });

  return {
    team: team.toJSON(),
    membership: membership.toJSON(),
  };
}

export async function getTeamById(teamId, workspaceId = null) {
  const query = { _id: teamId };
  if (workspaceId) {
    query.workspaceId = workspaceId;
  }

  const team = await Team.findOne(query);
  if (!team) {
    const error = new Error('Team not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const memberCount = await TeamMembership.countDocuments({ teamId: team._id });
  return {
    ...team.toJSON(),
    memberCount,
  };
}

export async function updateTeam(teamId, updates) {
  const team = await Team.findById(teamId);
  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (updates.name !== undefined) team.name = updates.name;
  if (updates.description !== undefined) team.description = updates.description;

  await team.save();
  return team.toJSON();
}

export async function listTeamMembers(teamId) {
  const memberships = await TeamMembership.find({ teamId })
    .populate('userId', 'name email avatarUrl')
    .sort({ createdAt: 1 });

  return memberships.map((m) => ({
    id: m.id,
    role: m.role,
    user: m.userId ? m.userId.toJSON() : null,
    createdAt: m.createdAt,
  }));
}

export async function addTeamMember({ workspaceId, teamId, userId, role = 'member' }) {
  // Verify that the user is an active member of this workspace
  const workspaceMembership = await Membership.findOne({
    workspaceId,
    userId,
    status: 'active',
  });

  if (!workspaceMembership) {
    const error = new Error('User must be an active workspace member before joining a team');
    error.statusCode = 400;
    error.code = 'USER_NOT_WORKSPACE_MEMBER';
    throw error;
  }

  // Check if already a member of the team
  const existing = await TeamMembership.findOne({ teamId, userId });
  if (existing) {
    const error = new Error('User is already a member of this team');
    error.statusCode = 409;
    error.code = 'TEAM_MEMBER_ALREADY_EXISTS';
    throw error;
  }

  const membership = await TeamMembership.create({
    workspaceId,
    teamId,
    userId,
    role,
  });

  const populated = await TeamMembership.findById(membership._id).populate(
    'userId',
    'name email avatarUrl'
  );

  return {
    id: populated.id,
    role: populated.role,
    user: populated.userId ? populated.userId.toJSON() : null,
    createdAt: populated.createdAt,
  };
}

export async function removeTeamMember({ teamId, userId }) {
  const result = await TeamMembership.findOneAndDelete({ teamId, userId });
  if (!result) {
    const error = new Error('Team member not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  return { success: true };
}

export async function updateTeamStatuses(teamId, newStatuses) {
  const team = await Team.findById(teamId);
  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  team.statuses = newStatuses;
  await team.save();
  return team.toJSON();
}

export async function deleteTeam(teamId) {
  const team = await Team.findById(teamId);
  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  await Promise.all([
    TeamMembership.deleteMany({ teamId }),
    Issue.deleteMany({ teamId }),
    Team.deleteOne({ _id: teamId }),
  ]);

  return { success: true };
}

