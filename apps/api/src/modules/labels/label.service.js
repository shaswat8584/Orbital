import { Label } from './label.model.js';
import { Team } from '../teams/team.model.js';
import { Issue } from '../issues/issue.model.js';

function escapeRegex(text) {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

export async function createLabel({ workspaceId, createdBy, data }) {
  let targetTeamId = null;

  if (data.teamId) {
    const team = await Team.findOne({ _id: data.teamId, workspaceId });
    if (!team) {
      const error = new Error('Team not found in this workspace');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }
    targetTeamId = team._id;
  }

  // Duplicate name check within scope (case-insensitive)
  const existing = await Label.findOne({
    workspaceId,
    teamId: targetTeamId,
    name: { $regex: new RegExp(`^${escapeRegex(data.name.trim())}$`, 'i') },
  });

  if (existing) {
    const error = new Error(
      `A label named '${data.name.trim()}' already exists in this ${targetTeamId ? 'team' : 'workspace'}`
    );
    error.statusCode = 409;
    error.code = 'DUPLICATE_LABEL';
    throw error;
  }

  const label = await Label.create({
    workspaceId,
    teamId: targetTeamId,
    name: data.name.trim(),
    color: data.color || '#8B7CFF',
    createdBy,
  });

  return label.toJSON();
}

export async function listLabels({ workspaceId, teamId }) {
  const query = { workspaceId };

  if (teamId) {
    query.$or = [{ teamId: null }, { teamId }];
  }

  const labels = await Label.find(query).sort({ name: 1 });
  return labels.map((l) => l.toJSON());
}

export async function updateLabel({ labelId, workspaceId, updates }) {
  const label = await Label.findOne({ _id: labelId, workspaceId });
  if (!label) {
    const error = new Error('Label not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (updates.name && updates.name.trim().toLowerCase() !== label.name.toLowerCase()) {
    const existing = await Label.findOne({
      workspaceId,
      teamId: label.teamId,
      _id: { $ne: label._id },
      name: { $regex: new RegExp(`^${escapeRegex(updates.name.trim())}$`, 'i') },
    });
    if (existing) {
      const error = new Error(
        `A label named '${updates.name.trim()}' already exists in this scope`
      );
      error.statusCode = 409;
      error.code = 'DUPLICATE_LABEL';
      throw error;
    }
    label.name = updates.name.trim();
  }

  if (updates.color) {
    label.color = updates.color;
  }

  await label.save();
  return label.toJSON();
}

export async function deleteLabel({ labelId, workspaceId }) {
  const label = await Label.findOneAndDelete({ _id: labelId, workspaceId });
  if (!label) {
    const error = new Error('Label not found');
    error.statusCode = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }

  // Remove label association from any issues in the workspace
  await Issue.updateMany(
    { workspaceId, labelIds: labelId },
    { $pull: { labelIds: labelId } }
  );

  return { success: true };
}
