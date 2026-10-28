import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { SavedView } from '../src/modules/views/view.model.js';

describe('Saved Views & Filter Allowlists', () => {
  let memberAgentA;
  let memberAgentB;
  let userA;
  let userB;
  let workspace;
  let privateView;
  let sharedView;

  beforeAll(async () => {
    await connectDB();

    memberAgentA = request.agent(app);
    memberAgentB = request.agent(app);

    const ts = Date.now();

    // Register User A (Workspace Owner)
    const userARes = await memberAgentA.post('/api/v1/auth/register').send({
      name: 'View Owner A',
      email: `view_test_a_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    userA = userARes.body.data.user;

    // Register User B (Workspace Colleague)
    const userBRes = await memberAgentB.post('/api/v1/auth/register').send({
      name: 'View Colleague B',
      email: `view_test_b_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    userB = userBRes.body.data.user;

    // Create workspace by User A
    const wsRes = await memberAgentA.post('/api/v1/workspaces').send({
      name: 'Views Test Workspace',
      slug: `views-workspace-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // Add User B as active member of workspace
    await Membership.create({
      workspaceId: workspace.id,
      userId: userB.id,
      role: 'member',
      status: 'active',
    });
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^view_test_/ } });
    if (workspace?.id) {
      await Workspace.findByIdAndDelete(workspace.id);
      await Membership.deleteMany({ workspaceId: workspace.id });
      await SavedView.deleteMany({ workspaceId: workspace.id });
    }
    await disconnectDB();
  });

  it('creates a saved view with valid allowlisted filters and sort', async () => {
    const res = await memberAgentA
      .post(`/api/v1/workspaces/${workspace.id}/saved-views`)
      .send({
        name: 'Urgent Bugs In Progress',
        scope: 'issues',
        filters: {
          priority: 'urgent',
          statusCategory: 'started',
        },
        sort: '-updatedAt',
        visibility: 'private',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.view).toBeDefined();
    expect(res.body.data.view.name).toBe('Urgent Bugs In Progress');
    expect(res.body.data.view.visibility).toBe('private');

    privateView = res.body.data.view;
  });

  it('rejects unallowlisted filter fields with 400 INVALID_FILTER', async () => {
    const res = await memberAgentA
      .post(`/api/v1/workspaces/${workspace.id}/saved-views`)
      .send({
        name: 'Malicious Injected View',
        scope: 'issues',
        filters: {
          $where: 'sleep(1000)', // disallowed key
        },
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILTER');
  });

  it('rejects unallowlisted sort fields with 400 INVALID_SORT', async () => {
    const res = await memberAgentA
      .post(`/api/v1/workspaces/${workspace.id}/saved-views`)
      .send({
        name: 'Invalid Sort View',
        scope: 'issues',
        sort: 'arbitraryUnindexedField',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SORT');
  });

  it('enforces private view isolation: other workspace members cannot see or access it', async () => {
    // 1. User B lists views -> privateView should NOT be in the list
    const listRes = await memberAgentB.get(
      `/api/v1/workspaces/${workspace.id}/saved-views`
    );
    expect(listRes.status).toBe(200);
    const found = listRes.body.data.find((v) => v.id === privateView.id);
    expect(found).toBeUndefined();

    // 2. User B requests privateView directly by ID -> should return 403 Forbidden
    const directRes = await memberAgentB.get(`/api/v1/saved-views/${privateView.id}`);
    expect(directRes.status).toBe(403);
    expect(directRes.body.error.code).toBe('FORBIDDEN');
  });

  it('allows workspace-shared views to be listed and viewed by any member', async () => {
    // User A creates a workspace-shared view
    const createRes = await memberAgentA
      .post(`/api/v1/workspaces/${workspace.id}/saved-views`)
      .send({
        name: 'Team High Priority',
        scope: 'issues',
        filters: { priority: 'high' },
        visibility: 'workspace',
      });
    expect(createRes.status).toBe(201);
    sharedView = createRes.body.data.view;

    // User B lists views -> sharedView SHOULD be present
    const listRes = await memberAgentB.get(
      `/api/v1/workspaces/${workspace.id}/saved-views`
    );
    expect(listRes.status).toBe(200);
    const found = listRes.body.data.find((v) => v.id === sharedView.id);
    expect(found).toBeDefined();

    // User B gets sharedView directly -> succeeds
    const directRes = await memberAgentB.get(`/api/v1/saved-views/${sharedView.id}`);
    expect(directRes.status).toBe(200);
    expect(directRes.body.data.view.name).toBe('Team High Priority');
  });

  it('prevents non-owner regular members from modifying or deleting shared views', async () => {
    // User B attempts to delete sharedView owned by User A
    const deleteRes = await memberAgentB.delete(`/api/v1/saved-views/${sharedView.id}`);
    expect(deleteRes.status).toBe(403);

    // User A (the owner) can delete it
    const ownerDeleteRes = await memberAgentA.delete(
      `/api/v1/saved-views/${sharedView.id}`
    );
    expect(ownerDeleteRes.status).toBe(200);
  });
});
