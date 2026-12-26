import * as workspaceService from '../workspaces/workspace.service.js';
import * as teamService from '../teams/team.service.js';
import * as projectService from '../projects/project.service.js';
import * as searchService from '../search/search.service.js';
import * as issueService from '../issues/issue.service.js';
import * as commentService from '../comments/comment.service.js';
import * as labelService from '../labels/label.service.js';
import prisma from '../../database/prisma.js';
import { isValidUUID, serialize } from '../../database/utils.js';

export function createServiceAdapter(user) {
  const userId = user.id || user._id;

  function assertUUID(value, name = 'id') {
    if (!isValidUUID(value)) {
      const error = new Error(`Invalid ${name}: must be a valid UUID`);
      error.statusCode = 400;
      error.code = 'VALIDATION_ERROR';
      throw error;
    }
  }

  async function assertWorkspaceAccess(workspaceId) {
    assertUUID(workspaceId, 'workspaceId');
    const membership = await prisma.workspaceMembership.findFirst({
      where: {
        workspaceId,
        userId,
      },
    });
    if (!membership) {
      const error = new Error('You do not have access to this workspace');
      error.statusCode = 403;
      throw error;
    }
    return serialize(membership);
  }

  async function resolveProjectWorkspaceId(projectId) {
    assertUUID(projectId, 'projectId');
    const memberships = await prisma.workspaceMembership.findMany({
      where: { userId },
      select: { workspaceId: true },
    });
    const workspaceIds = memberships.map((m) => m.workspaceId);
    const project = workspaceIds.length
      ? await prisma.project.findFirst({
          where: { id: projectId, workspaceId: { in: workspaceIds } },
          select: { workspaceId: true },
        })
      : null;
    if (!project) {
      const error = new Error('Project not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }
    return project.workspaceId;
  }

  async function resolveIssueWithAccess(issueIdOrIdentifier, workspaceId) {
    const isUUID = isValidUUID(issueIdOrIdentifier);
    let where;

    if (isUUID) {
      where = { id: issueIdOrIdentifier };
    } else if (workspaceId) {
      assertUUID(workspaceId, 'workspaceId');
      where = {
        identifier: issueIdOrIdentifier.toUpperCase(),
        workspaceId,
      };
    } else {
      const memberships = await prisma.workspaceMembership.findMany({
        where: { userId },
        select: { workspaceId: true },
      });
      const workspaceIds = memberships.map((m) => m.workspaceId);
      if (workspaceIds.length === 0) {
        const error = new Error('Issue not found');
        error.statusCode = 404;
        error.code = 'NOT_FOUND';
        throw error;
      }
      where = {
        identifier: issueIdOrIdentifier.toUpperCase(),
        workspaceId: { in: workspaceIds },
      };
    }

    let issue;
    if (!isUUID && !workspaceId) {
      const matches = await prisma.issue.findMany({ where, take: 2 });
      if (matches.length > 1) {
        const error = new Error(
          `Multiple workspaces contain '${issueIdOrIdentifier.toUpperCase()}'; pass the issue UUID`,
        );
        error.statusCode = 409;
        error.code = 'AMBIGUOUS_IDENTIFIER';
        throw error;
      }
      issue = matches[0];
    } else {
      issue = await prisma.issue.findFirst({ where });
    }

    if (!issue) {
      const error = new Error('Issue not found');
      error.statusCode = 404;
      error.code = 'NOT_FOUND';
      throw error;
    }

    await assertWorkspaceAccess(issue.workspaceId);
    return serialize(issue);
  }

  return {
    async listWorkspaces() {
      return workspaceService.listUserWorkspaces(userId);
    },

    async getWorkspace(workspaceId) {
      await assertWorkspaceAccess(workspaceId);
      return workspaceService.getWorkspaceById(workspaceId);
    },

    async listWorkspaceMembers(workspaceId) {
      await assertWorkspaceAccess(workspaceId);
      return workspaceService.listWorkspaceMembers(workspaceId);
    },

    async listTeams(workspaceId) {
      await assertWorkspaceAccess(workspaceId);
      return teamService.listWorkspaceTeams(workspaceId);
    },

    async getTeam(teamId) {
      assertUUID(teamId, 'teamId');
      const team = await teamService.getTeamById(teamId);
      await assertWorkspaceAccess(team.workspaceId);
      return team;
    },

    async listProjects(workspaceId, params = {}) {
      await assertWorkspaceAccess(workspaceId);
      const res = await projectService.listProjects({ workspaceId, query: params });
      return res.projects;
    },

    async getProject(projectId) {
      const workspaceId = await resolveProjectWorkspaceId(projectId);
      return projectService.getProject(projectId, workspaceId);
    },

    async createProject(workspaceId, data) {
      await assertWorkspaceAccess(workspaceId);
      return projectService.createProject({
        workspaceId,
        createdBy: userId,
        data,
      });
    },

    async updateProject(projectId, data) {
      const workspaceId = await resolveProjectWorkspaceId(projectId);
      return projectService.updateProject({
        projectId,
        workspaceId,
        updates: data,
      });
    },

    async search(workspaceId, query, type = 'all') {
      await assertWorkspaceAccess(workspaceId);
      return searchService.performWorkspaceSearch({ workspaceId, query, type });
    },

    async listIssues(workspaceId, params = {}) {
      await assertWorkspaceAccess(workspaceId);
      const { teamId, page, limit, ...filters } = params;
      if (teamId) assertUUID(teamId, 'teamId');
      const res = await issueService.listIssues({
        workspaceId,
        teamId,
        filters,
        pagination: { page, limit },
      });
      return res.data;
    },

    async getIssue(issueIdOrIdentifier) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return issueService.getIssueById(issue.id, issue.workspaceId);
    },

    async createIssue(workspaceId, data) {
      await assertWorkspaceAccess(workspaceId);
      assertUUID(data?.teamId, 'teamId');
      return issueService.createIssue({
        workspaceId,
        teamId: data.teamId,
        creatorId: userId,
        data,
      });
    },

    async updateIssue(issueIdOrIdentifier, updates) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return issueService.updateIssue(issue.id, issue.workspaceId, updates, userId);
    },

    async deleteIssue(issueIdOrIdentifier) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return issueService.deleteIssue(issue.id, issue.workspaceId);
    },

    async listComments(issueIdOrIdentifier) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return commentService.listIssueComments({
        issueId: issue.id,
        workspaceId: issue.workspaceId,
      });
    },

    async addComment(issueIdOrIdentifier, body) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return commentService.createComment({
        workspaceId: issue.workspaceId,
        issueId: issue.id,
        authorId: userId,
        body,
      });
    },

    async listLabels(workspaceId, teamId) {
      await assertWorkspaceAccess(workspaceId);
      if (teamId) assertUUID(teamId, 'teamId');
      return labelService.listLabels({ workspaceId, teamId });
    },

    async createLabel(workspaceId, data) {
      await assertWorkspaceAccess(workspaceId);
      return labelService.createLabel({
        workspaceId,
        createdBy: userId,
        data,
      });
    },
  };
}
