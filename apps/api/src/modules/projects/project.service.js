import { Project } from './project.model.js';
import { Team } from '../teams/team.model.js';
import { Membership } from '../memberships/membership.model.js';
import { Issue } from '../issues/issue.model.js';

export async function calculateProjectStats(projectId) {
  const issues = await Issue.find({ projectId }).select('statusCategory');
  const totalIssues = issues.length;
  let completedIssues = 0;
  let startedIssues = 0;
  let unstartedIssues = 0;
  let backlogIssues = 0;
  let canceledIssues = 0;

  for (const issue of issues) {
    if (issue.statusCategory === 'completed') completedIssues++;
    else if (issue.statusCategory === 'started') startedIssues++;
    else if (issue.statusCategory === 'unstarted') unstartedIssues++;
    else if (issue.statusCategory === 'backlog') backlogIssues++;
    else if (issue.statusCategory === 'canceled') canceledIssues++;
  }

  const progressPercentage =
    totalIssues > 0 ? Math.round((completedIssues / totalIssues) * 100) : 0;

  return {
    totalIssues,
    completedIssues,
    startedIssues,
    unstartedIssues,
    backlogIssues,
    canceledIssues,
    progressPercentage,
  };
}

export async function createProject({ workspaceId, data, createdBy }) {
  // 1. Verify team belongs to workspace
  const team = await Team.findOne({ _id: data.teamId, workspaceId });
  if (!team) {
    const error = new Error('Team not found or does not belong to this workspace');
    error.statusCode = 400;
    error.code = 'INVALID_TEAM';
    throw error;
  }

  // 2. Verify owner if provided
  if (data.ownerId) {
    const membership = await Membership.findOne({
      workspaceId,
      userId: data.ownerId,
      status: 'active',
    });
    if (!membership) {
      const error = new Error('Owner must be an active member of this workspace');
      error.statusCode = 400;
      error.code = 'INVALID_OWNER';
      throw error;
    }
  }

  // 3. Check for duplicate project name within same workspace and team
  const existing = await Project.findOne({
    workspaceId,
    teamId: data.teamId,
    name: { $regex: new RegExp(`^${data.name.trim()}$`, 'i') },
  });
  if (existing) {
    const error = new Error(`A project named '${data.name}' already exists in this team`);
    error.statusCode = 409;
    error.code = 'DUPLICATE_PROJECT_NAME';
    throw error;
  }

  const project = await Project.create({
    workspaceId,
    teamId: data.teamId,
    name: data.name.trim(),
    description: data.description || '',
    status: data.status || 'planned',
    ownerId: data.ownerId || null,
    createdBy,
    targetDate: data.targetDate ? new Date(data.targetDate) : null,
    completedAt: data.status === 'completed' ? new Date() : null,
  });

  const populated = await Project.findById(project._id)
    .populate('teamId', 'name key')
    .populate('ownerId', 'name email avatarUrl')
    .populate('createdBy', 'name email avatarUrl');

  const stats = await calculateProjectStats(project._id);

  return {
    ...populated.toJSON(),
    stats,
  };
}

export async function getProject(projectId, workspaceId) {
  const project = await Project.findOne({ _id: projectId, workspaceId })
    .populate('teamId', 'name key')
    .populate('ownerId', 'name email avatarUrl')
    .populate('createdBy', 'name email avatarUrl');

  if (!project) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  const stats = await calculateProjectStats(project._id);

  return {
    ...project.toJSON(),
    stats,
  };
}

export async function listProjects({ workspaceId, query = {} }) {
  const filter = { workspaceId };

  if (query.teamId) {
    filter.teamId = query.teamId;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.ownerId) {
    filter.ownerId = query.ownerId;
  }

  if (query.q) {
    filter.name = { $regex: query.q, $options: 'i' };
  }

  const page = query.page || 1;
  const limit = query.limit || 50;
  const skip = (page - 1) * limit;
  const sort = query.sort || '-updatedAt';

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('teamId', 'name key')
      .populate('ownerId', 'name email avatarUrl')
      .populate('createdBy', 'name email avatarUrl'),
    Project.countDocuments(filter),
  ]);

  // Compute stats for all projects in parallel
  const projectsWithStats = await Promise.all(
    projects.map(async (p) => {
      const stats = await calculateProjectStats(p._id);
      return {
        ...p.toJSON(),
        stats,
      };
    })
  );

  return {
    projects: projectsWithStats,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

export async function updateProject({ projectId, workspaceId, updates }) {
  const project = await Project.findOne({ _id: projectId, workspaceId });
  if (!project) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // If changing teamId
  if (updates.teamId && updates.teamId !== project.teamId.toString()) {
    const team = await Team.findOne({ _id: updates.teamId, workspaceId });
    if (!team) {
      const error = new Error('Target team not found or does not belong to this workspace');
      error.statusCode = 400;
      error.code = 'INVALID_TEAM';
      throw error;
    }
    project.teamId = updates.teamId;
  }

  // If changing name
  if (updates.name && updates.name.trim() !== project.name) {
    const existing = await Project.findOne({
      _id: { $ne: project._id },
      workspaceId,
      teamId: project.teamId,
      name: { $regex: new RegExp(`^${updates.name.trim()}$`, 'i') },
    });
    if (existing) {
      const error = new Error(`A project named '${updates.name}' already exists in this team`);
      error.statusCode = 409;
      error.code = 'DUPLICATE_PROJECT_NAME';
      throw error;
    }
    project.name = updates.name.trim();
  }

  if (updates.description !== undefined) {
    project.description = updates.description;
  }

  // If changing ownerId
  if (updates.ownerId !== undefined) {
    if (updates.ownerId === null) {
      project.ownerId = null;
    } else {
      const membership = await Membership.findOne({
        workspaceId,
        userId: updates.ownerId,
        status: 'active',
      });
      if (!membership) {
        const error = new Error('Owner must be an active member of this workspace');
        error.statusCode = 400;
        error.code = 'INVALID_OWNER';
        throw error;
      }
      project.ownerId = updates.ownerId;
    }
  }

  // If status is updated
  if (updates.status !== undefined && updates.status !== project.status) {
    project.status = updates.status;
    if (updates.status === 'completed' && !project.completedAt) {
      project.completedAt = new Date();
    } else if (updates.status !== 'completed') {
      project.completedAt = null;
    }
  }

  if (updates.targetDate !== undefined) {
    project.targetDate = updates.targetDate ? new Date(updates.targetDate) : null;
  }

  await project.save();

  const populated = await Project.findById(project._id)
    .populate('teamId', 'name key')
    .populate('ownerId', 'name email avatarUrl')
    .populate('createdBy', 'name email avatarUrl');

  const stats = await calculateProjectStats(project._id);

  return {
    ...populated.toJSON(),
    stats,
  };
}

export async function deleteProject(projectId, workspaceId) {
  const project = await Project.findOne({ _id: projectId, workspaceId });
  if (!project) {
    const error = new Error('Project not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // Dissociate issues from this project (per deletion policy requirements)
  await Issue.updateMany({ projectId: project._id }, { $set: { projectId: null } });

  await Project.deleteOne({ _id: project._id });

  return { success: true };
}
