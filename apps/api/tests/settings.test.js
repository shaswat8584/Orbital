import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';

describe('Settings, Profile & Membership Management', () => {
  let ownerAgent;
  let memberAgent;
  let ownerUser;
  let memberUser;
  let workspaceId;
  let memberMembershipId;

  beforeAll(async () => {
    await connectDB();

    ownerAgent = request.agent(app);
    memberAgent = request.agent(app);

    // Register owner
    const ownerRes = await ownerAgent.post('/api/v1/auth/register').send({
      name: 'Settings Owner',
      email: `settings_owner_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    ownerUser = ownerRes.body.data.user;

    // Register second user
    const memberRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Settings Member',
      email: `settings_member_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = memberRes.body.data.user;

    // Create workspace
    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Settings Test Workspace',
      slug: `settings-ws-${Date.now()}`,
    });
    workspaceId = wsRes.body.data.workspace.id;

    // Invite member
    const inviteRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({
        email: memberUser.email,
        role: 'member',
      });
    const token = inviteRes.body.data.invitationToken;

    // Member accepts invitation
    const acceptRes = await memberAgent.post('/api/v1/workspaces/invitations/accept').send({ token });
    memberMembershipId = acceptRes.body.data.membership.id;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^settings_/ } });
    if (workspaceId) {
      await Workspace.findByIdAndDelete(workspaceId);
      await Membership.deleteMany({ workspaceId });
    }
    await disconnectDB();
  });

  it('updates current user profile including name and theme preference', async () => {
    const res = await ownerAgent.patch('/api/v1/auth/me').send({
      name: 'Owner Updated Name',
      preferences: { theme: 'light' },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('Owner Updated Name');
    expect(res.body.data.user.preferences.theme).toBe('light');
  });

  it('allows workspace owner to update member role to admin', async () => {
    const res = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/members/${memberMembershipId}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(200);
    expect(res.body.data.member.role).toBe('admin');
  });

  it('rejects invalid member role', async () => {
    const res = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/members/${memberMembershipId}`)
      .send({ role: 'superhero' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('prevents demoting the workspace owner', async () => {
    // Get owner membership
    const membersRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/members`);
    const ownerMembership = membersRes.body.data.find((m) => m.role === 'owner');

    const res = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/members/${ownerMembership.id}`)
      .send({ role: 'member' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('prevents removing the workspace owner', async () => {
    const membersRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/members`);
    const ownerMembership = membersRes.body.data.find((m) => m.role === 'owner');

    const res = await ownerAgent.delete(
      `/api/v1/workspaces/${workspaceId}/members/${ownerMembership.id}`
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows owner to remove a member from the workspace', async () => {
    const res = await ownerAgent.delete(
      `/api/v1/workspaces/${workspaceId}/members/${memberMembershipId}`
    );

    expect(res.status).toBe(200);
    expect(res.body.data.message).toContain('successfully');
  });

  it('prevents non-owners from deleting the workspace', async () => {
    const res = await memberAgent.delete(`/api/v1/workspaces/${workspaceId}`);
    expect(res.status).toBe(403);
  });

  it('allows owner to delete the workspace and cascades cleanup', async () => {
    const res = await ownerAgent.delete(`/api/v1/workspaces/${workspaceId}`);
    expect(res.status).toBe(200);

    const checkRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}`);
    expect(checkRes.status).toBe(403);
  });
});
