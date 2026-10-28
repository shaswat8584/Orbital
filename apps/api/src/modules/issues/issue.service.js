import mongoose from 'mongoose';
import { Issue } from './issue.model.js';
import { Team } from '../teams/team.model.js';
import { Membership } from '../memberships/membership.model.js';
import { Label } from '../labels/label.model.js';
import { Project } from '../projects/project.model.js';
import { recordActivity } from '../activities/activity.service.js';
import { createNotification } from '../notifications/notification.service.js';

export async function createIssue({ workspaceId, teamId, creatorId, data }) {
  const team = await Team.findOne({ _id: teamId, workspaceId });
  if (!team) {
    const error = new Error('Team not found in this workspace');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // Determine status and statusCategory
  let targetStatus = data.status;
  let statusCategory = 'unstarted';

  if (targetStatus) {
    const matched = team.statuses.find(
      (s) => s.name.toLowerCase() === targetStatus.toLowerCase()
    );
    if (!matched) {
      const error = new Error(
        `Status '${targetStatus}' is not valid for team '${team.name}'. Available: ${team.statuses.map((s) => s.name).join(', ')}`
      );
      error.statusCode = 400;
      error.code = 'INVALID_STATUS';
      throw error;
    }
    targetStatus = matched.name;
    statusCategory = matched.category;
  } else {
    // Default to first 'unstarted' or first status
    const defaultStatus =
      team.statuses.find((s) => s.category === 'unstarted') || team.statuses[0];
    targetStatus = defaultStatus ? defaultStatus.name : 'Todo';
    statusCategory = defaultStatus ? defaultStatus.category : 'unstarted';
  }

  // Validate assignee if provided
  if (data.assigneeId) {
    const assigneeMembership = await Membership.findOne({
      workspaceId,
      userId: data.assigneeId,
      status: 'active',
    });
    if (!assigneeMembership) {
      const error = new Error('Assignee must be an active member of this workspace');
      error.statusCode = 400;
      error.code = 'INVALID_ASSIGNEE';
      throw error;
    }
  }

  // Validate project if provided
  if (data.projectId) {
    const project = await Project.findById(data.projectId);
    if (!project || project.workspaceId.toString() !== workspaceId.toString()) {
      const error = new Error('Project not found or does not belong to this workspace');
      error.statusCode = 400;
      error.code = 'PROJECT_WORKSPACE_MISMATCH';
      throw error;
    }
    if (project.teamId.toString() !== teamId.toString()) {
      const error = new Error('Project belongs to a different team');
      error.statusCode = 400;
      error.code = 'PROJECT_TEAM_MISMATCH';
      throw error;
    }
  }

  // Validate labels if provided
  let validatedLabelIds = [];
  if (data.labelIds && data.labelIds.length > 0) {
    const validLabels = await Label.find({
      _id: { $in: data.labelIds },
      workspaceId,
      $or: [{ teamId: null }, { teamId }],
    });
    if (validLabels.length !== data.labelIds.length) {
      const error = new Error('One or more selected labels are invalid or not accessible');
      error.statusCode = 400;
      error.code = 'INVALID_LABELS';
      throw error;
    }
    validatedLabelIds = validLabels.map((l) => l._id);
  }

  // Atomically increment team issueCounter to allocate sequence
  const updatedTeam = await Team.findByIdAndUpdate(
    teamId,
    { $inc: { issueCounter: 1 } },
    { new: true }
  );

  const sequence = updatedTeam.issueCounter;
  const identifier = `${updatedTeam.key}-${sequence}`;

  const issue = await Issue.create({
    workspaceId,
    teamId,
    sequence,
    identifier,
    title: data.title,
    description: data.description || '',
    status: targetStatus,
    statusCategory,
    priority: data.priority || 'none',
    creatorId,
    assigneeId: data.assigneeId || null,
    projectId: data.projectId || null,
    labelIds: validatedLabelIds,
    dueDate: data.dueDate ? new Date(data.dueDate) : null,
    completedAt: statusCategory === 'completed' ? new Date() : null,
  });

  // Record creation activity
  await recordActivity({
    workspaceId,
    issueId: issue._id,
    actorId: creatorId,
    action: 'issue.created',
    changes: {
      identifier,
      title: issue.title,
      status: targetStatus,
      priority: issue.priority,
    },
  });

  // Notify assignee if not the creator
  if (issue.assigneeId && issue.assigneeId.toString() !== creatorId.toString()) {
    await createNotification({
      workspaceId,
      recipientId: issue.assigneeId,
      actorId: creatorId,
      type: 'issue.assigned',
      resourceType: 'issue',
      resourceId: issue._id,
      title: `Assigned to ${identifier}`,
      body: `You were assigned to "${issue.title}"`,
    });
  }

  const populated = await Issue.findById(issue._id)
    .populate('creatorId', 'name email avatarUrl')
    .populate('assigneeId', 'name email avatarUrl')
    .populate('projectId', 'name status targetDate')
    .populate('labelIds', 'name color teamId');

  return populated.toJSON();
}

export async function getIssueById(issueId, workspaceId) {
  const query = mongoose.Types.ObjectId.isValid(issueId)
    ? { _id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await Issue.findOne(query)
    .populate('creatorId', 'name email avatarUrl')
    .populate('assigneeId', 'name email avatarUrl')
    .populate('teamId', 'name key statuses')
    .populate('projectId', 'name status targetDate')
    .populate('labelIds', 'name color teamId');

  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return issue.toJSON();
}

export async function updateIssue(issueId, workspaceId, updates, actorId = null) {
  const query = mongoose.Types.ObjectId.isValid(issueId)
    ? { _id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const issue = await Issue.findOne(query);
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (updates.title !== undefined && updates.title !== issue.title) {
    const oldTitle = issue.title;
    issue.title = updates.title;
    await recordActivity({
      workspaceId,
      issueId: issue._id,
      actorId,
      action: 'issue.title_changed',
      changes: { before: oldTitle, after: updates.title },
    });
  }

  if (updates.description !== undefined && updates.description !== issue.description) {
    const oldDesc = issue.description || '';
    issue.description = updates.description;
    await recordActivity({
      workspaceId,
      issueId: issue._id,
      actorId,
      action: 'issue.description_changed',
      changes: { before: oldDesc.slice(0, 100), after: (updates.description || '').slice(0, 100) },
    });
  }

  if (updates.priority !== undefined && updates.priority !== issue.priority) {
    const oldPriority = issue.priority;
    issue.priority = updates.priority;
    await recordActivity({
      workspaceId,
      issueId: issue._id,
      actorId,
      action: 'issue.priority_changed',
      changes: { before: oldPriority, after: updates.priority },
    });
  }

  if (updates.dueDate !== undefined) {
    issue.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }

  if (updates.assigneeId !== undefined) {
    const currentAssigneeStr = issue.assigneeId ? issue.assigneeId.toString() : null;
    const newAssigneeStr = updates.assigneeId ? updates.assigneeId.toString() : null;

    if (currentAssigneeStr !== newAssigneeStr) {
      if (updates.assigneeId === null) {
        issue.assigneeId = null;
      } else {
        const assigneeMembership = await Membership.findOne({
          workspaceId,
          userId: updates.assigneeId,
          status: 'active',
        });
        if (!assigneeMembership) {
          const error = new Error('Assignee must be an active member of this workspace');
          error.statusCode = 400;
          error.code = 'INVALID_ASSIGNEE';
          throw error;
        }
        issue.assigneeId = updates.assigneeId;
      }

      await recordActivity({
        workspaceId,
        issueId: issue._id,
        actorId,
        action: 'issue.assignee_changed',
        changes: { before: currentAssigneeStr, after: newAssigneeStr },
      });

      if (updates.assigneeId && updates.assigneeId.toString() !== actorId?.toString()) {
        await createNotification({
          workspaceId,
          recipientId: updates.assigneeId,
          actorId,
          type: 'issue.assigned',
          resourceType: 'issue',
          resourceId: issue._id,
          title: `Assigned to ${issue.identifier}`,
          body: `You were assigned to "${issue.title}"`,
        });
      }
    }
  }

  if (updates.status !== undefined) {
    const team = await Team.findById(issue.teamId);
    const matched = team?.statuses.find(
      (s) => s.name.toLowerCase() === updates.status.toLowerCase()
    );
    if (!matched) {
      const error = new Error(`Status '${updates.status}' is not valid for this team`);
      error.statusCode = 400;
      error.code = 'INVALID_STATUS';
      throw error;
    }

    if (matched.name !== issue.status) {
      const oldStatus = issue.status;
      issue.status = matched.name;
      issue.statusCategory = matched.category;

      if (matched.category === 'completed' && !issue.completedAt) {
        issue.completedAt = new Date();
      } else if (matched.category !== 'completed') {
        issue.completedAt = null;
      }

      await recordActivity({
        workspaceId,
        issueId: issue._id,
        actorId,
        action: 'issue.status_changed',
        changes: { before: oldStatus, after: matched.name },
      });
    }
  }

  if (updates.labelIds !== undefined) {
    const validLabels = await Label.find({
      _id: { $in: updates.labelIds },
      workspaceId,
      $or: [{ teamId: null }, { teamId: issue.teamId }],
    });
    if (validLabels.length !== updates.labelIds.length) {
      const error = new Error('One or more selected labels are invalid or not accessible');
      error.statusCode = 400;
      error.code = 'INVALID_LABELS';
      throw error;
    }
    const oldLabels = (issue.labelIds || []).map((l) => l.toString());
    issue.labelIds = updates.labelIds;

    await recordActivity({
      workspaceId,
      issueId: issue._id,
      actorId,
      action: 'issue.labels_changed',
      changes: { before: oldLabels, after: updates.labelIds },
    });
  }

  if (updates.projectId !== undefined) {
    const currentProjectStr = issue.projectId ? issue.projectId.toString() : null;
    const newProjectStr = updates.projectId ? updates.projectId.toString() : null;

    if (currentProjectStr !== newProjectStr) {
      if (updates.projectId === null) {
        issue.projectId = null;
      } else {
        const project = await Project.findById(updates.projectId);
        if (!project || project.workspaceId.toString() !== workspaceId.toString()) {
          const error = new Error('Project not found or does not belong to this workspace');
          error.statusCode = 400;
          error.code = 'PROJECT_WORKSPACE_MISMATCH';
          throw error;
        }
        if (project.teamId.toString() !== issue.teamId.toString()) {
          const error = new Error('Project belongs to a different team');
          error.statusCode = 400;
          error.code = 'PROJECT_TEAM_MISMATCH';
          throw error;
        }
        issue.projectId = updates.projectId;
      }

      await recordActivity({
        workspaceId,
        issueId: issue._id,
        actorId,
        action: 'issue.project_changed',
        changes: { before: currentProjectStr, after: newProjectStr },
      });
    }
  }

  await issue.save();

  const populated = await Issue.findById(issue._id)
    .populate('creatorId', 'name email avatarUrl')
    .populate('assigneeId', 'name email avatarUrl')
    .populate('teamId', 'name key statuses')
    .populate('projectId', 'name status targetDate')
    .populate('labelIds', 'name color teamId');

  return populated.toJSON();
}

export async function deleteIssue(issueId, workspaceId) {
  const query = mongoose.Types.ObjectId.isValid(issueId)
    ? { _id: issueId, workspaceId }
    : { identifier: issueId.toUpperCase(), workspaceId };

  const result = await Issue.findOneAndDelete(query);
  if (!result) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  return { success: true };
}

export async function listIssues({ workspaceId, teamId, filters = {}, pagination = {}, sort = '-updatedAt' }) {
  const query = { workspaceId };

  if (teamId) {
    query.teamId = teamId;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.statusCategory) {
    query.statusCategory = filters.statusCategory;
  }

  if (filters.priority) {
    query.priority = filters.priority;
  }

  if (filters.assigneeId) {
    query.assigneeId = filters.assigneeId === 'unassigned' ? null : filters.assigneeId;
  }

  if (filters.labelId) {
    query.labelIds = filters.labelId;
  }

  if (filters.projectId) {
    query.projectId = filters.projectId;
  }

  if (filters.q) {
    query.$or = [
      { title: { $regex: filters.q, $options: 'i' } },
      { identifier: { $regex: filters.q, $options: 'i' } },
    ];
  }

  const page = pagination.page || 1;
  const limit = pagination.limit || 50;
  const skip = (page - 1) * limit;

  const [total, issues] = await Promise.all([
    Issue.countDocuments(query),
    Issue.find(query)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('creatorId', 'name email avatarUrl')
      .populate('assigneeId', 'name email avatarUrl')
      .populate('teamId', 'name key')
      .populate('projectId', 'name status targetDate')
      .populate('labelIds', 'name color teamId'),
  ]);

  return {
    data: issues.map((i) => i.toJSON()),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}
