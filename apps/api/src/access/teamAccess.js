import prisma from '../database/prisma.js';

// Single source of truth for "who can see and manage what inside a workspace".
// - Workspace owners and admins can access every team.
// - Members can access only the teams they belong to.
// - Records without a team (workspace-wide projects and labels) are visible to every member.

export function accessError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

export function isWorkspaceAdminRole(role) {
  return role === 'owner' || role === 'admin';
}

// Returns null when every team is visible, otherwise the list of visible team IDs.
// The role is read from the database so a caller can never pass a stale or forged one.
export async function getVisibleTeamIds({ workspaceId, userId }, db = prisma) {
  if (!workspaceId || !userId) throw new TypeError('Team scope needs a workspace and a user');
  const membership = await db.workspaceMembership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  if (!membership) return [];
  if (isWorkspaceAdminRole(membership.role)) return null;
  const rows = await db.teamMembership.findMany({
    where: { userId, team: { workspaceId } },
    select: { teamId: true },
  });
  return rows.map((row) => row.teamId);
}

// Filter for records that always belong to a team (issues).
export function teamWhere(teamIds) {
  if (teamIds === null) return {};
  if (!Array.isArray(teamIds)) throw new TypeError('Missing team scope');
  return { teamId: { in: teamIds } };
}

// Filter for records where a missing team means workspace-wide (projects, labels).
export function optionalTeamWhere(teamIds) {
  if (teamIds === null) return {};
  if (!Array.isArray(teamIds)) throw new TypeError('Missing team scope');
  return { OR: [{ teamId: null }, { teamId: { in: teamIds } }] };
}

// Returns null when the user cannot access the team. A null teamId means workspace-wide.
export async function resolveTeamAccess({ workspaceId, teamId, userId }, db = prisma) {
  const membership = await db.workspaceMembership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
  if (!membership) return null;
  const teamMembership = teamId
    ? await db.teamMembership.findUnique({ where: { teamId_userId: { teamId, userId } } })
    : null;
  if (teamId && !teamMembership && !isWorkspaceAdminRole(membership.role)) return null;
  return { membership, teamMembership };
}

export async function assertTeamAccess(scope, db = prisma) {
  const access = await resolveTeamAccess(scope, db);
  if (!access) throw accessError(403, 'FORBIDDEN', 'You are not a member of this team');
  return access;
}

export function canManageTeam({ membership, teamMembership }) {
  return isWorkspaceAdminRole(membership?.role) || ['lead', 'admin'].includes(teamMembership?.role);
}

// Deleting is permanent: allow the creator, a team lead or a workspace admin.
export function assertCanDelete({ access, userId, creatorId, resource }) {
  if (creatorId === userId || canManageTeam(access)) return;
  throw accessError(
    403,
    'FORBIDDEN',
    `Only the ${resource} creator, a team lead or a workspace admin can delete this ${resource}`
  );
}

// Labels are shared by everyone who can see them, so changing one needs a manager.
export function assertCanManageLabel({ access, label }) {
  const allowed = label.teamId
    ? canManageTeam(access)
    : isWorkspaceAdminRole(access.membership.role);
  if (allowed) return;
  throw accessError(
    403,
    'FORBIDDEN',
    label.teamId
      ? 'Only a team lead or a workspace admin can change this label'
      : 'Only a workspace admin can change workspace-wide labels'
  );
}

// People can only be given work they are able to open.
export async function assertAssignable({ workspaceId, teamId, userId, code, subject }, db = prisma) {
  const membership = await db.workspaceMembership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
  if (!membership) {
    throw accessError(400, code, `${subject} must be an active member of this workspace`);
  }
  if (!teamId || isWorkspaceAdminRole(membership.role)) return;
  const teamMembership = await db.teamMembership.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });
  if (!teamMembership) throw accessError(400, code, `${subject} must be a member of this team`);
}
