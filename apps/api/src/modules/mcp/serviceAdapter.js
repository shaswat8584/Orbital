import * as workspaceService from '../workspaces/workspace.service.js';
import * as teamService from '../teams/team.service.js';
import * as projectService from '../projects/project.service.js';
import * as searchService from '../search/search.service.js';
import * as issueService from '../issues/issue.service.js';
import * as commentService from '../comments/comment.service.js';
import * as labelService from '../labels/label.service.js';
import { Membership } from '../memberships/membership.model.js';
import { Issue } from '../issues/issue.model.js';
import mongoose from 'mongoose';

export function createServiceAdapter(user) {
  async function assertWorkspaceAccess(workspaceId) {
    const membership = await Membership.findOne({
      workspaceId,
      userId: user._id,
      status: 'active',
    });
    if (!membership) {
      const error = new Error('You do not have access to this workspace');
      error.statusCode = 403;
      throw error;
    }
    return membership;
  }

  async function resolveIssueWithAccess(issueIdOrIdentifier) {
    const isObjectId = mongoose.Types.ObjectId.isValid(issueIdOrIdentifier);
    const query = isObjectId
      ? { _id: issueIdOrIdentifier }
      : { identifier: issueIdOrIdentifier.toUpperCase() };

    const issue = await Issue.findOne(query);
    if (!issue) {
      const error = new Error('Issue not found');
      error.statusCode = 404;
      throw error;
    }

    await assertWorkspaceAccess(issue.workspaceId);
    return issue;
  }

  return {
    async listWorkspaces() {
      return workspaceService.listUserWorkspaces(user._id);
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
      const team = await teamService.getTeamById(teamId);
      await assertWorkspaceAccess(team.workspaceId);
      return team;
    },

    async listProjects(workspaceId, params = {}) {
      await assertWorkspaceAccess(workspaceId);
      return projectService.listWorkspaceProjects(workspaceId, params);
    },

    async getProject(projectId) {
      const project = await projectService.getProjectById(projectId);
      await assertWorkspaceAccess(project.workspaceId);
      return project;
    },

    async createProject(workspaceId, data) {
      await assertWorkspaceAccess(workspaceId);
      return projectService.createProject({
        workspaceId,
        creatorId: user._id,
        data,
      });
    },

    async updateProject(projectId, data) {
      const project = await projectService.getProjectById(projectId);
      await assertWorkspaceAccess(project.workspaceId);
      return projectService.updateProject(projectId, data);
    },

    async search(workspaceId, query, type = 'all') {
      await assertWorkspaceAccess(workspaceId);
      return searchService.performWorkspaceSearch({ workspaceId, query, type });
    },

    async listIssues(workspaceId, params = {}) {
      await assertWorkspaceAccess(workspaceId);
      return issueService.listIssues({
        workspaceId,
        ...params,
      });
    },

    async getIssue(issueIdOrIdentifier) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return issueService.getIssueById(issue._id, issue.workspaceId);
    },

    async createIssue(workspaceId, data) {
      await assertWorkspaceAccess(workspaceId);
      return issueService.createIssue({
        workspaceId,
        teamId: data.teamId,
        creatorId: user._id,
        data,
      });
    },

    async updateIssue(issueIdOrIdentifier, updates) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return issueService.updateIssue(issue._id, issue.workspaceId, updates, user._id);
    },

    async deleteIssue(issueIdOrIdentifier) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return issueService.deleteIssue(issue._id, issue.workspaceId);
    },

    async listComments(issueIdOrIdentifier) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return commentService.listIssueComments(issue._id);
    },

    async addComment(issueIdOrIdentifier, body) {
      const issue = await resolveIssueWithAccess(issueIdOrIdentifier);
      return commentService.createComment({
        issueId: issue._id,
        authorId: user._id,
        body,
      });
    },

    async listLabels(workspaceId, teamId) {
      await assertWorkspaceAccess(workspaceId);
      return labelService.listLabels({ workspaceId, teamId });
    },

    async createLabel(workspaceId, data) {
      await assertWorkspaceAccess(workspaceId);
      return labelService.createLabel({
        workspaceId,
        name: data.name,
        color: data.color,
        teamId: data.teamId,
      });
    },
  };
}

