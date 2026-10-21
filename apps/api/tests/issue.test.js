import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';

describe('Core Issue Management', () => {
  let memberAgent;
  let outsiderAgent;
  let memberUser;
  let outsiderUser;
  let workspace;
  let team;
  let createdIssueId;

  beforeAll(async () => {
    await connectDB();

    memberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    // 1. Register team member
    const memberRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Issue Creator',
      email: `issue_test_member_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = memberRes.body.data.user;

    // 2. Register outsider
    const outsiderRes = await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Issue Outsider',
      email: `issue_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    outsiderUser = outsiderRes.body.data.user;

    // 3. Create workspace
    const wsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Issue Test Org',
      slug: `issue-test-org-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // 4. Create team
    const teamRes = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Frontend Engine',
        key: 'FE',
        description: 'Frontend components and state',
      });
    team = teamRes.body.data.team;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^issue_test_/ } });
    if (workspace?.id) {
      await Workspace.findByIdAndDelete(workspace.id);
      await Membership.deleteMany({ workspaceId: workspace.id });
      await Team.deleteMany({ workspaceId: workspace.id });
      await Issue.deleteMany({ workspaceId: workspace.id });
    }
    await disconnectDB();
  });

  it('creates an issue with atomic numbering identifier (FE-1)', async () => {
    const res = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Fix navigation active state',
        description: 'Active tab should show accent line',
        priority: 'high',
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('issue');
    const issue = res.body.data.issue;
    expect(issue.sequence).toBe(1);
    expect(issue.identifier).toBe('FE-1');
    expect(issue.title).toBe('Fix navigation active state');
    expect(issue.status).toBe('Todo');
    expect(issue.statusCategory).toBe('unstarted');
    expect(issue.priority).toBe('high');
    expect(issue.creatorId.name).toBe('Issue Creator');

    createdIssueId = issue.id;
  });

  it('creates subsequent issues with sequential identifiers (FE-2, FE-3)', async () => {
    const res2 = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({ title: 'Add dark mode tokens', priority: 'medium' });

    const res3 = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({ title: 'Implement issue detail modal', priority: 'urgent' });

    expect(res2.status).toBe(201);
    expect(res3.status).toBe(201);
    expect(res2.body.data.issue.identifier).toBe('FE-2');
    expect(res3.body.data.issue.identifier).toBe('FE-3');
  });

  it('retrieves issue details by ID', async () => {
    const res = await memberAgent.get(`/api/v1/issues/${createdIssueId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.issue.id).toBe(createdIssueId);
    expect(res.body.data.issue.identifier).toBe('FE-1');
  });

  it('updates issue status and sets completedAt when category is completed', async () => {
    const res = await memberAgent
      .patch(`/api/v1/issues/${createdIssueId}`)
      .send({ status: 'Done' });

    expect(res.status).toBe(200);
    expect(res.body.data.issue.status).toBe('Done');
    expect(res.body.data.issue.statusCategory).toBe('completed');
    expect(res.body.data.issue.completedAt).not.toBeNull();
  });

  it('rejects updating issue with invalid status not configured for the team', async () => {
    const res = await memberAgent
      .patch(`/api/v1/issues/${createdIssueId}`)
      .send({ status: 'NonExistentStatus' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_STATUS');
  });

  it('rejects invalid priority values', async () => {
    const res = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Invalid priority issue',
        priority: 'super-critical',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects assigning issue to an outsider not in the workspace', async () => {
    const res = await memberAgent
      .patch(`/api/v1/issues/${createdIssueId}`)
      .send({ assigneeId: outsiderUser.id });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ASSIGNEE');
  });

  it('rejects unauthorized access by non-workspace user', async () => {
    const res = await outsiderAgent.get(`/api/v1/issues/${createdIssueId}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('filters issues by status and priority', async () => {
    const res = await memberAgent.get(`/api/v1/teams/${team.id}/issues?priority=urgent`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].identifier).toBe('FE-3');
  });

  it('deletes an issue successfully', async () => {
    const res = await memberAgent.delete(`/api/v1/issues/${createdIssueId}`);
    expect(res.status).toBe(200);

    const getRes = await memberAgent.get(`/api/v1/issues/${createdIssueId}`);
    expect(getRes.status).toBe(404);
  });
});
