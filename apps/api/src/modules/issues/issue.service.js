import { Issue } from './issue.model.js';
import { Team } from '../teams/team.model.js';
import { Membership } from '../memberships/membership.model.js';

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
    dueDate: data.dueDate ? new Date(data.dueDate) : null,
    completedAt: statusCategory === 'completed' ? new Date() : null,
  });

  const populated = await Issue.findById(issue._id)
    .populate('creatorId', 'name email avatarUrl')
    .populate('assigneeId', 'name email avatarUrl');

  return populated.toJSON();
}

export async function getIssueById(issueId, workspaceId) {
  const issue = await Issue.findOne({ _id: issueId, workspaceId })
    .populate('creatorId', 'name email avatarUrl')
    .populate('assigneeId', 'name email avatarUrl')
    .populate('teamId', 'name key statuses');

  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  return issue.toJSON();
}

export async function updateIssue(issueId, workspaceId, updates) {
  const issue = await Issue.findOne({ _id: issueId, workspaceId });
  if (!issue) {
    const error = new Error('Issue not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (updates.title !== undefined) {
    issue.title = updates.title;
  }

  if (updates.description !== undefined) {
    issue.description = updates.description;
  }

  if (updates.priority !== undefined) {
    issue.priority = updates.priority;
  }

  if (updates.dueDate !== undefined) {
    issue.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }

  if (updates.assigneeId !== undefined) {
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

    issue.status = matched.name;
    issue.statusCategory = matched.category;

    if (matched.category === 'completed' && !issue.completedAt) {
      issue.completedAt = new Date();
    } else if (matched.category !== 'completed') {
      issue.completedAt = null;
    }
  }

  await issue.save();

  const populated = await Issue.findById(issue._id)
    .populate('creatorId', 'name email avatarUrl')
    .populate('assigneeId', 'name email avatarUrl')
    .populate('teamId', 'name key statuses');

  return populated.toJSON();
}

export async function deleteIssue(issueId, workspaceId) {
  const result = await Issue.findOneAndDelete({ _id: issueId, workspaceId });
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
      .populate('teamId', 'name key'),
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
