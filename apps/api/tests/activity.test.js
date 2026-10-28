import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Activity } from '../src/modules/activities/activity.model.js';
import { Comment } from '../src/modules/comments/comment.model.js';

describe('Activity Stream & Audit Trail', () => {
  let memberAgent;
  let outsiderAgent;

  let memberUser;
  let assigneeUser;
  let outsiderUser;

  let workspace;
  let team;
  let issueId;

  beforeAll(async () => {
    await connectDB();

    memberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    // 1. Member
    const memberRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Activity Actor',
      email: `activity_test_member_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = memberRes.body.data.user;

    // 2. Assignee user
    const assigneeAgent = request.agent(app);
    const assigneeRes = await assigneeAgent.post('/api/v1/auth/register').send({
      name: 'Assignee Person',
      email: `activity_test_assignee_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    assigneeUser = assigneeRes.body.data.user;

    // 3. Outsider
    const outsiderRes = await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Activity Outsider',
      email: `activity_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    outsiderUser = outsiderRes.body.data.user;

    // 4. Workspace
    const wsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Activity Test Org',
      slug: `activity-test-org-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // Add assignee to workspace
    await Membership.create({
      workspaceId: workspace.id,
      userId: assigneeUser.id,
      role: 'member',
      status: 'active',
    });

    // 5. Team
    const teamRes = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Design Ops',
        key: 'DSN',
      });
    team = teamRes.body.data.team;
  });

  afterAll(async () => {
    if (workspace?._id || workspace?.id) {
      const wsId = workspace.id || workspace._id;
      await Activity.deleteMany({ workspaceId: wsId });
      await Comment.deleteMany({ workspaceId: wsId });
      await Issue.deleteMany({ workspaceId: wsId });
      await Team.deleteMany({ workspaceId: wsId });
      await Membership.deleteMany({ workspaceId: wsId });
      await Workspace.deleteOne({ _id: wsId });
    }
    if (memberUser?.id) await User.deleteOne({ _id: memberUser.id });
    if (assigneeUser?.id) await User.deleteOne({ _id: assigneeUser.id });
    if (outsiderUser?.id) await User.deleteOne({ _id: outsiderUser.id });
    await disconnectDB();
  });

  it('records issue.created activity on issue creation', async () => {
    const res = await memberAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Design System Audit',
        priority: 'high',
      });

    expect(res.status).toBe(201);
    issueId = res.body.data.issue.id;

    const actRes = await memberAgent.get(`/api/v1/issues/${issueId}/activities`);
    expect(actRes.status).toBe(200);
    expect(actRes.body.data.length).toBe(1);
    expect(actRes.body.data[0].action).toBe('issue.created');
    expect(actRes.body.data[0].actorId.name).toBe('Activity Actor');
    expect(actRes.body.data[0].changes.title).toBe('Design System Audit');
  });

  it('records issue.status_changed activity on status transition', async () => {
    const updateRes = await memberAgent
      .patch(`/api/v1/issues/${issueId}`)
      .send({ status: 'In Progress' });
    expect(updateRes.status).toBe(200);

    const actRes = await memberAgent.get(`/api/v1/issues/${issueId}/activities`);
    expect(actRes.status).toBe(200);
    const statusAct = actRes.body.data.find((a) => a.action === 'issue.status_changed');
    expect(statusAct).toBeDefined();
    expect(statusAct.changes.before).toBe('Todo');
    expect(statusAct.changes.after).toBe('In Progress');
  });

  it('records issue.priority_changed activity on priority update', async () => {
    const updateRes = await memberAgent
      .patch(`/api/v1/issues/${issueId}`)
      .send({ priority: 'urgent' });
    expect(updateRes.status).toBe(200);

    const actRes = await memberAgent.get(`/api/v1/issues/${issueId}/activities`);
    expect(actRes.status).toBe(200);
    const priAct = actRes.body.data.find((a) => a.action === 'issue.priority_changed');
    expect(priAct).toBeDefined();
    expect(priAct.changes.before).toBe('high');
    expect(priAct.changes.after).toBe('urgent');
  });

  it('records issue.assignee_changed activity when assigning an issue', async () => {
    const updateRes = await memberAgent
      .patch(`/api/v1/issues/${issueId}`)
      .send({ assigneeId: assigneeUser.id });
    expect(updateRes.status).toBe(200);

    const actRes = await memberAgent.get(`/api/v1/issues/${issueId}/activities`);
    expect(actRes.status).toBe(200);
    const assignAct = actRes.body.data.find((a) => a.action === 'issue.assignee_changed');
    expect(assignAct).toBeDefined();
    expect(assignAct.changes.before).toBeNull();
    expect(assignAct.changes.after).toBe(assigneeUser.id);
  });

  it('records comment.created activity when a comment is posted', async () => {
    const commentRes = await memberAgent
      .post(`/api/v1/issues/${issueId}/comments`)
      .send({ body: 'Working on color token contrast checks.' });
    expect(commentRes.status).toBe(201);

    const actRes = await memberAgent.get(`/api/v1/issues/${issueId}/activities`);
    expect(actRes.status).toBe(200);
    const commentAct = actRes.body.data.find((a) => a.action === 'comment.created');
    expect(commentAct).toBeDefined();
    expect(commentAct.changes.preview).toBe('Working on color token contrast checks.');
  });

  it('rejects direct client POST/PUT to activities endpoint', async () => {
    const fakeRes = await memberAgent
      .post(`/api/v1/issues/${issueId}/activities`)
      .send({ action: 'issue.created', actorId: memberUser.id });

    // Method not allowed / 404 / 405 (no route mounted for client creation)
    expect([404, 405]).toContain(fakeRes.status);
  });
});
