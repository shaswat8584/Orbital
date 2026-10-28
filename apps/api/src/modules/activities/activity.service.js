import { Activity } from './activity.model.js';

export async function recordActivity({ workspaceId, issueId, actorId, action, changes = {} }) {
  const activity = await Activity.create({
    workspaceId,
    issueId,
    actorId: actorId || null,
    action,
    changes,
  });

  return activity.toJSON();
}

export async function listIssueActivities({ issueId, workspaceId }) {
  const activities = await Activity.find({ issueId, workspaceId })
    .sort({ createdAt: 1 })
    .populate('actorId', 'name email avatarUrl');

  return activities.map((a) => a.toJSON());
}
