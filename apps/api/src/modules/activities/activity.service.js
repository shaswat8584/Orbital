import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';

export async function recordActivity({ _workspaceId, issueId, actorId, action, changes = {} }, db = prisma) {
  if (!actorId) return null;

  try {
    const activity = await db.activity.create({
      data: {
        issueId,
        userId: actorId,
        type: action,
        metadata: changes,
      },
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    });

    return formatActivity(activity);
  } catch (err) {
    if (db !== prisma) throw err;
    console.warn('Failed to record activity:', err.message);
    return null;
  }
}

export async function listIssueActivities({ issueId, _workspaceId }) {
  const activities = await prisma.activity.findMany({
    where: { issueId },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  return activities.map(formatActivity);
}

function formatActivity(a) {
  const s = serialize(a);
  s.action = s.type;
  s.actorId = s.user;
  s.changes = s.metadata;
  return s;
}
