import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';

describe('Workspace & Membership Isolation', () => {
  let ownerAgent;
  let nonMemberAgent;
  let nonMemberUser;
  let createdWorkspaceId;

  beforeAll(async () => {
    await connectDB();

    ownerAgent = request.agent(app);
    nonMemberAgent = request.agent(app);

    // Register owner
    await ownerAgent.post('/api/v1/auth/register').send({
      name: 'Workspace Owner',
      email: `ws_test_owner_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });

    // Register second user (non-member)
    const nonMemberRes = await nonMemberAgent.post('/api/v1/auth/register').send({
      name: 'External User',
      email: `ws_test_external_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    nonMemberUser = nonMemberRes.body.data.user;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^ws_test_/ } });
    if (createdWorkspaceId) {
      await Workspace.findByIdAndDelete(createdWorkspaceId);
      await Membership.deleteMany({ workspaceId: createdWorkspaceId });
    }
    await disconnectDB();
  });

  it('allows authenticated user to create a workspace and automatically assigns owner role', async () => {
    const res = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Acme Engineering',
      slug: `acme-eng-${Date.now()}`,
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('workspace');
    expect(res.body.data).toHaveProperty('membership');
    expect(res.body.data.workspace.name).toBe('Acme Engineering');
    expect(res.body.data.membership.role).toBe('owner');
    expect(res.body.data.membership.status).toBe('active');

    createdWorkspaceId = res.body.data.workspace.id;
  });

  it('lists created workspace in owner workspaces list', async () => {
    const res = await ownerAgent.get('/api/v1/workspaces');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const found = res.body.data.find((w) => w.id === createdWorkspaceId);
    expect(found).toBeDefined();
    expect(found.role).toBe('owner');
  });

  it('prevents non-member from accessing workspace details (403 Forbidden)', async () => {
    const res = await nonMemberAgent.get(`/api/v1/workspaces/${createdWorkspaceId}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toHaveProperty('code', 'FORBIDDEN');
  });

  it('prevents unauthenticated user from accessing workspace (401 Unauthorized)', async () => {
    const unauthed = request(app);
    const res = await unauthed.get(`/api/v1/workspaces/${createdWorkspaceId}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toHaveProperty('code', 'UNAUTHORIZED');
  });

  it('allows owner to invite a new member and retrieve members list', async () => {
    const inviteRes = await ownerAgent
      .post(`/api/v1/workspaces/${createdWorkspaceId}/invitations`)
      .send({
        email: nonMemberUser.email,
        role: 'member',
      });

    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.data).toHaveProperty('invitationToken');
    expect(inviteRes.body.data.membership.status).toBe('invited');

    // List members
    const membersRes = await ownerAgent.get(`/api/v1/workspaces/${createdWorkspaceId}/members`);
    expect(membersRes.status).toBe(200);
    expect(membersRes.body.data.length).toBeGreaterThanOrEqual(2);
  });
});
