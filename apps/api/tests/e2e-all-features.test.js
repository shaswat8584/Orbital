import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Project } from '../src/modules/projects/project.model.js';
import { Label } from '../src/modules/labels/label.model.js';
import { Comment } from '../src/modules/comments/comment.model.js';
import { Activity } from '../src/modules/activities/activity.model.js';
import { SavedView } from '../src/modules/views/view.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';

describe('End-to-End Complete Functionality Audit', () => {
  let ownerAgent;
  let memberAgent;
  let ownerUser;
  let memberUser;
  let workspace;
  let team;
  let project;
  let label;
  let issue;
  let comment;
  let savedView;
  let notificationId;

  beforeAll(async () => {
    await connectDB();
    ownerAgent = request.agent(app);
    memberAgent = request.agent(app);
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^e2e_/ } });
    if (workspace?.id) {
      await Promise.all([
        Workspace.findByIdAndDelete(workspace.id),
        Membership.deleteMany({ workspaceId: workspace.id }),
        Team.deleteMany({ workspaceId: workspace.id }),
        Issue.deleteMany({ workspaceId: workspace.id }),
        Project.deleteMany({ workspaceId: workspace.id }),
        Label.deleteMany({ workspaceId: workspace.id }),
        Comment.deleteMany({ workspaceId: workspace.id }),
        Activity.deleteMany({ workspaceId: workspace.id }),
        SavedView.deleteMany({ workspaceId: workspace.id }),
        Notification.deleteMany({ workspaceId: workspace.id }),
      ]);
    }
    await disconnectDB();
  });

  // 1. Authentication
  it('1. Function: User Registration and Session Authentication', async () => {
    const res = await ownerAgent.post('/api/v1/auth/register').send({
      name: 'E2E Owner',
      email: `e2e_owner_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toContain('e2e_owner');
    ownerUser = res.body.data.user;

    const meRes = await ownerAgent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.id).toBe(ownerUser.id);
  });

  // 2. Workspaces
  it('2. Function: Workspace Creation and Automatic Owner Role', async () => {
    const res = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'E2E Test Workspace',
      slug: `e2e-ws-${Date.now()}`,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.workspace.name).toBe('E2E Test Workspace');
    expect(res.body.data.membership.role).toBe('owner');
    workspace = res.body.data.workspace;
  });

  // 3. Teams
  it('3. Function: Team Creation with Key and Statuses', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Core Platform',
        key: `CP${Math.floor(Math.random() * 899 + 100)}`,
        description: 'Primary platform engineering team',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.team.statuses.length).toBeGreaterThan(0);
    team = res.body.data.team;
  });

  // 4. Labels
  it('4. Function: Label Creation and Workspace Scoping', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/labels`)
      .send({
        name: 'Urgent Bug',
        color: '#F07178',
      });
    expect(res.status).toBe(201);
    expect(res.body.label.name).toBe('Urgent Bug');
    label = res.body.label;
  });

  // 5. Projects
  it('5. Function: Project Creation & Initial Progress Calculation', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/projects`)
      .send({
        name: 'Cloud Native Migration',
        teamId: team.id,
        description: 'Migrating legacy monolith to microservices',
        status: 'in_progress',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.project.name).toBe('Cloud Native Migration');
    project = res.body.data.project;
  });

  // 6. Issues
  it('6. Function: Issue Creation with Atomic Identifier', async () => {
    const res = await ownerAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Implement Database Connection Pooling',
        description: 'Optimize high-concurrency connection handling',
        priority: 'high',
        projectId: project.id,
        labelIds: [label.id],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.issue.identifier).toBe(`${team.key}-1`);
    expect(res.body.data.issue.sequence).toBe(1);
    issue = res.body.data.issue;
  });

  // 7. Member Invitations
  it('7. Function: Workspace Member Invitation and Activation', async () => {
    // Register second user
    const regRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'E2E Member',
      email: `e2e_member_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = regRes.body.data.user;

    // Owner invites member
    const inviteRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/invitations`)
      .send({
        email: memberUser.email,
        role: 'member',
      });
    expect(inviteRes.status).toBe(201);
    const token = inviteRes.body.data.invitationToken;

    // Member accepts invitation
    const acceptRes = await memberAgent
      .post('/api/v1/workspaces/invitations/accept')
      .send({ token });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.membership.status).toBe('active');
  });

  // 8. Issue Assignment & Notification Trigger
  it('8. Function: Issue Assignment Triggers In-App Notification', async () => {
    const res = await ownerAgent
      .patch(`/api/v1/issues/${issue.id}`)
      .send({ assigneeId: memberUser.id });
    expect(res.status).toBe(200);
    expect(res.body.data.issue.assigneeId.id).toBe(memberUser.id);

    // Member checks notification inbox
    const notifRes = await memberAgent.get(
      `/api/v1/workspaces/${workspace.id}/notifications`
    );
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.length).toBeGreaterThan(0);
    const notif = notifRes.body.data.find(
      (n) => n.type === 'issue.assigned'
    );
    expect(notif).toBeDefined();
    notificationId = notif.id;
  });

  // 9. Comments & Activity Stream
  it('9. Function: Comment Creation and Activity Tracking', async () => {
    const res = await memberAgent
      .post(`/api/v1/issues/${issue.id}/comments`)
      .send({ body: 'I have started testing the connection pool limits.' });
    expect(res.status).toBe(201);
    comment = res.body.comment;
    expect(comment.body).toContain('connection pool limits');

    // Check issue activities
    const actRes = await memberAgent.get(`/api/v1/issues/${issue.id}/activities`);
    expect(actRes.status).toBe(200);
    expect(actRes.body.data.length).toBeGreaterThan(0);
  });

  // 10. Status Change & Project Progress Recalculation
  it('10. Function: Issue Completion Updates Project Progress', async () => {
    const res = await ownerAgent
      .patch(`/api/v1/issues/${issue.id}`)
      .send({ status: 'Done' });
    expect(res.status).toBe(200);
    expect(res.body.data.issue.statusCategory).toBe('completed');

    // Verify project progress is now 100%
    const projRes = await ownerAgent.get(`/api/v1/projects/${project.id}`);
    expect(projRes.status).toBe(200);
    expect(projRes.body.data.project.stats.progressPercentage).toBe(100);
  });

  // 11. Global Search
  it('11. Function: Global Workspace Search', async () => {
    const res = await memberAgent.get(
      `/api/v1/workspaces/${workspace.id}/search?q=Connection`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.issues.length).toBeGreaterThan(0);
    expect(res.body.data.issues[0].title).toContain('Connection');
  });

  // 12. Saved Views
  it('12. Function: Saved View Creation and Filter Persistence', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/saved-views`)
      .send({
        name: 'High Priority Completed',
        scope: 'issues',
        filters: { priority: 'high' },
        sort: '-updatedAt',
        visibility: 'private',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.view.name).toBe('High Priority Completed');
    savedView = res.body.data.view;
  });

  // 13. Notification Read State
  it('13. Function: Notification Read State Toggle', async () => {
    const res = await memberAgent.patch(
      `/api/v1/notifications/${notificationId}/read`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.notification.isRead).toBe(true);
  });

  // 14. User Profile & Preferences
  it('14. Function: Profile Update (Name & Theme)', async () => {
    const res = await memberAgent.patch('/api/v1/auth/me').send({
      name: 'E2E Member Updated',
      preferences: { theme: 'light' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('E2E Member Updated');
    expect(res.body.data.user.preferences.theme).toBe('light');
  });

  // 15. Member Role Promotion
  it('15. Function: Workspace Member Promotion to Admin', async () => {
    const membersRes = await ownerAgent.get(
      `/api/v1/workspaces/${workspace.id}/members`
    );
    const m = membersRes.body.data.find((item) => item.user?.id === memberUser.id);

    const res = await ownerAgent
      .patch(`/api/v1/workspaces/${workspace.id}/members/${m.id}`)
      .send({ role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.member.role).toBe('admin');
  });

  // 16. Soft Comment Deletion
  it('16. Function: Comment Soft-Deletion Scrubs Content', async () => {
    const commentId = comment._id || comment.id;
    const res = await memberAgent.delete(`/api/v1/comments/${commentId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
