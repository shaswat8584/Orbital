import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';

describe('Notification Pipeline & Inbox State', () => {
  let userAgentA;
  let userAgentB;
  let userA;
  let userB;
  let workspace;
  let team;
  let createdIssue;

  beforeAll(async () => {
    await connectDB();

    userAgentA = request.agent(app);
    userAgentB = request.agent(app);

    const ts = Date.now();

    // Register User A
    const userARes = await userAgentA.post('/api/v1/auth/register').send({
      name: 'Notifier Alice',
      email: `notif_test_a_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    userA = userARes.body.data.user;

    // Register User B
    const userBRes = await userAgentB.post('/api/v1/auth/register').send({
      name: 'Notifier Bob',
      email: `notif_test_b_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    userB = userBRes.body.data.user;

    // Create workspace
    const wsRes = await userAgentA.post('/api/v1/workspaces').send({
      name: 'Notif Test Workspace',
      slug: `notif-workspace-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // Add Bob to workspace
    await Membership.create({
      workspaceId: workspace.id,
      userId: userB.id,
      role: 'member',
      status: 'active',
    });

    // Create team
    const teamRes = await userAgentA
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({ name: 'Platform Core', key: 'PLAT' });
    team = teamRes.body.data.team;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^notif_test_/ } });
    if (workspace?.id) {
      await Workspace.findByIdAndDelete(workspace.id);
      await Membership.deleteMany({ workspaceId: workspace.id });
      await Team.deleteMany({ workspaceId: workspace.id });
      await Issue.deleteMany({ workspaceId: workspace.id });
      await Notification.deleteMany({ workspaceId: workspace.id });
    }
    await disconnectDB();
  });

  it('creates an issue.assigned notification when Alice assigns an issue to Bob', async () => {
    const issueRes = await userAgentA
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Implement database connection pooling',
        assigneeId: userB.id,
      });

    expect(issueRes.status).toBe(201);
    createdIssue = issueRes.body.data.issue;

    // Verify Bob received an unread notification
    const notifRes = await userAgentB.get(
      `/api/v1/workspaces/${workspace.id}/notifications`
    );

    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.length).toBeGreaterThan(0);
    expect(notifRes.body.unreadCount).toBeGreaterThan(0);

    const assignNotif = notifRes.body.data.find(
      (n) => n.type === 'issue.assigned' && n.resourceId === createdIssue.id
    );
    expect(assignNotif).toBeDefined();
    expect(assignNotif.isRead).toBe(false);
  });

  it('does NOT create self-notifications when Alice assigns an issue to herself', async () => {
    const notifsBefore = await Notification.countDocuments({
      recipientId: userA.id,
    });

    await userAgentA.post(`/api/v1/teams/${team.id}/issues`).send({
      title: 'Alice self-assigned task',
      assigneeId: userA.id,
    });

    const notifsAfter = await Notification.countDocuments({
      recipientId: userA.id,
    });
    expect(notifsAfter).toBe(notifsBefore);
  });

  it('creates comment.created notification for the assignee when someone else comments', async () => {
    // Alice comments on the issue assigned to Bob
    const commentRes = await userAgentA
      .post(`/api/v1/issues/${createdIssue.id}/comments`)
      .send({
        body: 'Bob, please check the max pool size setting in production.',
      });

    expect(commentRes.status).toBe(201);

    // Verify Bob received a comment notification
    const bobNotifsRes = await userAgentB.get(
      `/api/v1/workspaces/${workspace.id}/notifications`
    );
    const commentNotif = bobNotifsRes.body.data.find(
      (n) => n.type === 'comment.created'
    );
    expect(commentNotif).toBeDefined();
    expect(commentNotif.title).toContain(createdIssue.identifier);
  });

  it('marks a single notification as read', async () => {
    const bobNotifs = await userAgentB.get(
      `/api/v1/workspaces/${workspace.id}/notifications?unreadOnly=true`
    );
    const firstNotif = bobNotifs.body.data[0];
    expect(firstNotif).toBeDefined();

    const readRes = await userAgentB.patch(
      `/api/v1/notifications/${firstNotif.id}/read`
    );
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.notification.isRead).toBe(true);
  });

  it('marks all remaining unread notifications as read', async () => {
    const bulkRes = await userAgentB.post(
      `/api/v1/workspaces/${workspace.id}/notifications/read-all`
    );
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.success).toBe(true);

    // Verify unread count is now 0
    const checkRes = await userAgentB.get(
      `/api/v1/workspaces/${workspace.id}/notifications`
    );
    expect(checkRes.body.unreadCount).toBe(0);
  });
});
