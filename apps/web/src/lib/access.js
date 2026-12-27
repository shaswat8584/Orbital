// Mirrors apps/api/src/access/teamAccess.js. The API enforces these rules; this only decides what to show.

const idOf = (value) => value?.id || value?._id || value || null;

export function isWorkspaceAdmin(workspace) {
  return workspace?.role === 'owner' || workspace?.role === 'admin';
}

export function canManageTeam(workspace, team) {
  return isWorkspaceAdmin(workspace) || ['lead', 'admin'].includes(team?.userRole);
}

export function canDeleteRecord({ workspace, team, user, creator }) {
  return Boolean(user?.id && idOf(creator) === user.id) || canManageTeam(workspace, team);
}

// Pending invitees have no account in the workspace yet. Other members need access to the team.
// keepUserId stays listed so a select never shows someone who is still assigned as unassigned.
export function assignableMembers(members, teamId, keepUserId) {
  return (members || []).filter((member) => {
    if (member.status === 'invited') return false;
    if (keepUserId && idOf(member.user) === keepUserId) return true;
    if (!teamId || !member.teamIds || isWorkspaceAdmin(member)) return true;
    return member.teamIds.includes(teamId);
  });
}
