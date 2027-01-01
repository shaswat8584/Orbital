import prisma from '../../database/prisma.js';
import { supabaseAdmin } from '../../database/supabase.js';

// A deleted account keeps its row, so issues, comments and history in shared workspaces stay intact
// and show "Deleted user". Everything that identifies the person is removed.
export const DELETED_USER_NAME = 'Deleted user';
export const DELETED_EMAIL_DOMAIN = 'deleted.orbital.invalid';

export function isDeletedUser(user) {
  return Boolean(user?.email?.endsWith(`@${DELETED_EMAIL_DOMAIN}`));
}

function fail(statusCode, code, message, details = []) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.details = details;
  return error;
}

// Workspaces where this person is the only owner but other people are still members.
// Someone else must be made owner first, or the workspace deleted, so no team is left without an owner.
export async function findBlockingWorkspaces(userId, db = prisma) {
  const owned = await db.workspaceMembership.findMany({
    where: { userId, role: 'owner' },
    select: { workspace: { select: { id: true, name: true, slug: true } }, workspaceId: true },
  });
  const blocking = [];
  for (const { workspace, workspaceId } of owned) {
    const [otherOwners, otherMembers] = await Promise.all([
      db.workspaceMembership.count({ where: { workspaceId, role: 'owner', userId: { not: userId } } }),
      db.workspaceMembership.count({ where: { workspaceId, userId: { not: userId } } }),
    ]);
    if (otherOwners === 0 && otherMembers > 0) blocking.push(workspace);
  }
  return blocking;
}

export async function deleteAccount({ userId, email }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw fail(404, 'NOT_FOUND', 'User not found');

  const alreadyDeleted = isDeletedUser(user);
  if (!alreadyDeleted && String(email || '').trim().toLowerCase() !== user.email.toLowerCase()) {
    throw fail(400, 'CONFIRMATION_MISMATCH', 'Type the email address of this account to confirm.');
  }

  const blocking = await findBlockingWorkspaces(userId);
  if (blocking.length > 0) {
    throw fail(
      409,
      'OWNS_SHARED_WORKSPACES',
      'You are the only owner of a workspace that other people use. Make someone else an owner or delete the workspace, then try again.',
      blocking
    );
  }

  await prisma.$transaction(async (tx) => {
    const memberships = await tx.workspaceMembership.findMany({
      where: { userId },
      select: { workspaceId: true },
    });

    // Workspaces used only by this person go completely.
    const soloWorkspaceIds = [];
    for (const { workspaceId } of memberships) {
      const others = await tx.workspaceMembership.count({
        where: { workspaceId, userId: { not: userId } },
      });
      if (others === 0) soloWorkspaceIds.push(workspaceId);
    }
    if (soloWorkspaceIds.length > 0) {
      await tx.workspace.deleteMany({ where: { id: { in: soloWorkspaceIds } } });
    }

    // In shared workspaces, hand back open work and leave.
    await tx.issue.updateMany({
      where: { assigneeId: userId, statusCategory: { notIn: ['completed', 'canceled'] } },
      data: { assigneeId: null },
    });
    await tx.project.updateMany({
      where: { ownerId: userId, status: { notIn: ['completed', 'canceled'] } },
      data: { ownerId: null },
    });
    await tx.githubInstallation.updateMany({
      where: { connectedById: userId },
      data: { connectedById: null },
    });
    await tx.inviteLink.updateMany({ where: { createdById: userId }, data: { createdById: null } });
    await tx.workspaceInvitation.deleteMany({
      where: {
        status: 'pending',
        OR: [{ inviterId: userId }, { email: { equals: user.email, mode: 'insensitive' } }],
      },
    });
    await tx.teamMembership.deleteMany({ where: { userId } });
    await tx.workspaceMembership.deleteMany({ where: { userId } });

    // Personal data.
    await tx.apiKey.deleteMany({ where: { userId } });
    await tx.pushToken.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.savedView.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { data: { path: ['userId'], equals: userId } } });

    await tx.user.update({
      where: { id: userId },
      data: {
        name: DELETED_USER_NAME,
        email: `${userId}@${DELETED_EMAIL_DOMAIN}`,
        avatarUrl: null,
        githubId: null,
        githubUsername: null,
        githubAvatar: null,
        preferences: { theme: 'dark' },
      },
    });
  }, { maxWait: 15000, timeout: 60000 });

  // Remove the sign-in last. If this fails the data is already gone, and calling again retries it.
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error && error.status !== 404) {
      console.error('Could not delete the Supabase login for a deleted account:', error.message);
      throw fail(
        502,
        'AUTH_SERVICE_ERROR',
        'Your data was deleted, but your sign-in could not be removed. Try again in a minute.'
      );
    }
  }

  return { deleted: true };
}
