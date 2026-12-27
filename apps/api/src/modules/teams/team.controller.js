import {
  createTeamSchema,
  updateTeamSchema,
  addTeamMemberSchema,
  updateStatusesSchema,
} from './team.validation.js';
import * as teamService from './team.service.js';

export async function listTeams(req, res, next) {
  try {
    const teams = await teamService.listWorkspaceTeams(req.params.workspaceId, req.user._id);
    res.json({
      data: teams,
    });
  } catch (err) {
    next(err);
  }
}

export async function createTeam(req, res, next) {
  try {
    const parseResult = createTeamSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid team creation input',
          details: parseResult.error.issues,
        },
      });
    }

    const result = await teamService.createTeam({
      workspaceId: req.params.workspaceId,
      userId: req.user._id,
      ...parseResult.data,
    });

    res.status(201).json({
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getTeam(req, res, next) {
  try {
    const team = await teamService.getTeamById(req.params.teamId);
    res.json({
      data: {
        team,
        userRole: req.teamMembership?.role || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTeam(req, res, next) {
  try {
    const parseResult = updateTeamSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid team update input',
          details: parseResult.error.issues,
        },
      });
    }

    const team = await teamService.updateTeam(req.params.teamId, parseResult.data);
    res.json({
      data: { team },
    });
  } catch (err) {
    next(err);
  }
}

export async function listTeamMembers(req, res, next) {
  try {
    const members = await teamService.listTeamMembers(req.params.teamId);
    res.json({
      data: members,
    });
  } catch (err) {
    next(err);
  }
}

export async function addTeamMember(req, res, next) {
  try {
    const parseResult = addTeamMemberSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid team member input',
          details: parseResult.error.issues,
        },
      });
    }

    const member = await teamService.addTeamMember({
      workspaceId: req.team.workspaceId,
      teamId: req.params.teamId,
      ...parseResult.data,
    });

    res.status(201).json({
      data: { member },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeTeamMember(req, res, next) {
  try {
    const { userId } = req.params;
    await teamService.removeTeamMember({
      teamId: req.params.teamId,
      userId,
    });

    res.json({
      data: { message: 'Member removed from team' },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateStatuses(req, res, next) {
  try {
    const parseResult = updateStatusesSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parseResult.error.issues[0]?.message || 'Invalid statuses configuration',
          details: parseResult.error.issues,
        },
      });
    }

    const team = await teamService.updateTeamStatuses(
      req.params.teamId,
      parseResult.data.statuses
    );

    res.json({
      data: { team },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteTeam(req, res, next) {
  try {
    await teamService.deleteTeam(req.params.teamId);
    res.json({
      data: { message: 'Team deleted successfully' },
    });
  } catch (err) {
    next(err);
  }
}

