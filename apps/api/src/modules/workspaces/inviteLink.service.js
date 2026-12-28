import crypto from 'crypto';
import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';
import { accessError } from '../../access/teamAccess.js';

// A reusable link: anyone who opens it and signs in joins as a member.
// The token is stored as it is, because admins copy the same link again later.
// It never grants the admin role, and resetting the link replaces the token.

async function linkTarget({ workspaceId, projectId = null }) {
  if (projectId) {
    const project = isValidUUID(projectId) &&
      await prisma.project.findFirst({ where: { id: projectId, workspaceId }, select: { id: true } });
    if (!project) throw accessError(404, 'NOT_FOUND', 'Project not found');
  }
  return { workspaceId, projectId };
}

const present = (link) => link && { token: link.token, createdAt: link.createdAt };

export async function getInviteLink(scope) {
  return present(await prisma.inviteLink.findFirst({ where: await linkTarget(scope) }));
}

// Creates the link, or replaces it so the old one stops working.
export async function resetInviteLink({ userId, ...scope }) {
  const target = await linkTarget(scope);
  try {
    const [, link] = await prisma.$transaction([
      prisma.inviteLink.deleteMany({ where: target }),
      prisma.inviteLink.create({
        data: { ...target, token: crypto.randomBytes(32).toString('hex'), createdById: userId },
      }),
    ]);
    return present(link);
  } catch (err) {
    if (err.code !== 'P2002') throw err;
    throw accessError(409, 'INVITE_LINK_CHANGED', 'Someone else just changed this link. Reload the page to see it.');
  }
}

export async function deleteInviteLink(scope) {
  await prisma.inviteLink.deleteMany({ where: await linkTarget(scope) });
}

// Shown before sign-in to anyone who has the link, so it carries no email address.
export async function getInviteLinkPreview(token) {
  const link = await prisma.inviteLink.findUnique({
    where: { token: token.trim() },
    include: {
      workspace: { select: { id: true, name: true, slug: true } },
      project: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
    },
  });
  return link && {
    kind: 'link',
    workspace: serialize(link.workspace),
    project: serialize(link.project),
    inviter: link.createdBy,
    role: 'member',
  };
}

// Without a teamId the person joins the default (first) team only.
export async function joinTeam(tx, { workspaceId, userId, teamId }) {
  const team = teamId ? { id: teamId } : await tx.team.findFirst({
    where: { workspaceId },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!team) return;
  await tx.teamMembership.upsert({
    where: { teamId_userId: { teamId: team.id, userId } },
    update: {},
    create: { teamId: team.id, userId, role: 'member' },
  });
}

// Returns null when no link has this token.
export async function joinWithInviteLink({ token, userId }) {
  return prisma.$transaction(async (tx) => {
    const link = await tx.inviteLink.findUnique({
      where: { token: token.trim() },
      include: { workspace: true, project: { select: { id: true, name: true, teamId: true } } },
    });
    if (!link) return null;

    const { workspaceId, project } = link;
    const where = { workspaceId_userId: { workspaceId, userId } };
    const existing = await tx.workspaceMembership.findUnique({ where });
    // Someone who already belongs keeps their role.
    const membership = existing ?? await tx.workspaceMembership.upsert({
      where,
      update: {},
      create: { workspaceId, userId, role: 'member' },
    });
    // A member can use a project link to get access to the project's team.
    if (!existing || project?.teamId) {
      await joinTeam(tx, { workspaceId, userId, teamId: project?.teamId });
    }
    return {
      ...serialize(membership),
      workspace: serialize(link.workspace),
      project: project && { id: project.id, name: project.name },
    };
  }, { maxWait: 15000, timeout: 30000 });
}
