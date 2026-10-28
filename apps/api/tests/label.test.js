import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Label } from '../src/modules/labels/label.model.js';

describe('Label Management', () => {
  let memberAgent;
  let outsiderAgent;
  let memberUser;
  let outsiderUser;
  let workspace;
  let team;
  let workspaceLabelId;
  let teamLabelId;

  beforeAll(async () => {
    await connectDB();

    memberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    const memberRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Label Admin',
      email: `label_test_admin_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = memberRes.body.data.user;

    const outsiderRes = await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Label Outsider',
      email: `label_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    outsiderUser = outsiderRes.body.data.user;

    const wsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Label Test Workspace',
      slug: `label-test-ws-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    const teamRes = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Backend Core',
        key: 'BE',
        description: 'Core backend team',
      });
    team = teamRes.body.data.team;
  });

  afterAll(async () => {
    if (workspace?._id || workspace?.id) {
      const wsId = workspace.id || workspace._id;
      await Issue.deleteMany({ workspaceId: wsId });
      await Label.deleteMany({ workspaceId: wsId });
      await Team.deleteMany({ workspaceId: wsId });
      await Membership.deleteMany({ workspaceId: wsId });
      await Workspace.deleteOne({ _id: wsId });
    }
    if (memberUser?.id) await User.deleteOne({ _id: memberUser.id });
    if (outsiderUser?.id) await User.deleteOne({ _id: outsiderUser.id });
    await disconnectDB();
  });

  it('creates a workspace-wide label', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/labels`)
      .send({
        name: 'Bug',
        color: '#F85149',
      });

    expect(res.status).toBe(201);
    expect(res.body.label).toBeDefined();
    expect(res.body.label.name).toBe('Bug');
    expect(res.body.label.color).toBe('#F85149');
    expect(res.body.label.teamId).toBeNull();
    workspaceLabelId = res.body.label.id;
  });

  it('creates a team-specific label', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/labels`)
      .send({
        name: 'Performance',
        color: '#E3B341',
        teamId: team.id,
      });

    expect(res.status).toBe(201);
    expect(res.body.label.name).toBe('Performance');
    expect(res.body.label.teamId).toBe(team.id);
    teamLabelId = res.body.label.id;
  });

  it('rejects duplicate label names within the same scope', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/labels`)
      .send({
        name: 'bug', // case-insensitive check
        color: '#F85149',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_LABEL');
  });

  it('lists labels with teamId query including both workspace-wide and team labels', async () => {
    const res = await memberAgent.get(
      `/api/v1/workspaces/${workspace.id}/labels?teamId=${team.id}`
    );

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    const names = res.body.data.map((l) => l.name);
    expect(names).toContain('Bug');
    expect(names).toContain('Performance');
  });

  it('associates labels with an issue on creation and update', async () => {
    const createRes = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Issue with labels',
        labelIds: [workspaceLabelId, teamLabelId],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.issue.labelIds.length).toBe(2);
    const issueId = createRes.body.data.issue.id;

    // Update labels: remove teamLabelId, keep workspaceLabelId
    const updateRes = await memberAgent
      .patch(`/api/v1/issues/${issueId}`)
      .send({
        labelIds: [workspaceLabelId],
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.issue.labelIds.length).toBe(1);
    expect(updateRes.body.data.issue.labelIds[0].name).toBe('Bug');
  });

  it('updates a label color and name', async () => {
    const res = await memberAgent
      .patch(`/api/v1/labels/${workspaceLabelId}`)
      .send({
        name: 'Critical Bug',
        color: '#DB61A2',
      });

    expect(res.status).toBe(200);
    expect(res.body.label.name).toBe('Critical Bug');
    expect(res.body.label.color).toBe('#DB61A2');
  });

  it('deletes a label and pulls it from associated issues', async () => {
    // Create an issue tagged with teamLabelId
    const issueRes = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Issue to test label deletion cleanup',
        labelIds: [teamLabelId],
      });
    const issueId = issueRes.body.data.issue.id;

    // Delete team label
    const delRes = await memberAgent.delete(`/api/v1/labels/${teamLabelId}`);
    expect(delRes.status).toBe(200);

    // Verify issue no longer has teamLabelId in labelIds
    const getIssueRes = await memberAgent.get(`/api/v1/issues/${issueId}`);
    expect(getIssueRes.status).toBe(200);
    expect(getIssueRes.body.data.issue.labelIds.length).toBe(0);
  });

  it('rejects unauthorized label access by outsider', async () => {
    const res = await outsiderAgent.get(
      `/api/v1/workspaces/${workspace.id}/labels`
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
