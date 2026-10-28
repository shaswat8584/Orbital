import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';

describe('Production Readiness & Security Hardening', () => {
  let agentA;
  let agentB;
  let userA;
  let userB;
  let workspaceA;
  let workspaceB;
  let teamA;

  beforeAll(async () => {
    await connectDB();

    agentA = request.agent(app);
    agentB = request.agent(app);

    // Register User A
    const resA = await agentA.post('/api/v1/auth/register').send({
      name: 'Production Engineer A',
      email: `prod_a_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    userA = resA.body.data.user;

    // Register User B
    const resB = await agentB.post('/api/v1/auth/register').send({
      name: 'Production Engineer B',
      email: `prod_b_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    userB = resB.body.data.user;

    // Create Workspace A
    const wsResA = await agentA.post('/api/v1/workspaces').send({
      name: 'Workspace Alpha',
      slug: `ws-alpha-${Date.now()}`,
    });
    workspaceA = wsResA.body.data.workspace;

    // Create Team in Workspace A
    const teamRes = await agentA
      .post(`/api/v1/workspaces/${workspaceA.id}/teams`)
      .send({
        name: 'Backend Core',
        key: `BC${Math.floor(Math.random() * 899 + 100)}`,
        description: 'Core backend team',
      });
    teamA = teamRes.body.data.team;

    // Create Workspace B
    const wsResB = await agentB.post('/api/v1/workspaces').send({
      name: 'Workspace Beta',
      slug: `ws-beta-${Date.now()}`,
    });
    workspaceB = wsResB.body.data.workspace;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^prod_/ } });
    if (workspaceA) {
      await Workspace.findByIdAndDelete(workspaceA.id);
      await Membership.deleteMany({ workspaceId: workspaceA.id });
      await Team.deleteMany({ workspaceId: workspaceA.id });
      await Issue.deleteMany({ workspaceId: workspaceA.id });
    }
    if (workspaceB) {
      await Workspace.findByIdAndDelete(workspaceB.id);
      await Membership.deleteMany({ workspaceId: workspaceB.id });
    }
    await disconnectDB();
  });

  it('guarantees unique atomic issue sequences under concurrent creation', async () => {
    const concurrentRequests = Array.from({ length: 8 }, (_, idx) =>
      agentA.post(`/api/v1/teams/${teamA.id}/issues`).send({
        title: `Concurrent Issue #${idx + 1}`,
        priority: 'medium',
      })
    );

    const results = await Promise.all(concurrentRequests);

    // All must succeed with 201
    results.forEach((res) => {
      expect(res.status).toBe(201);
      expect(res.body.data.issue).toBeDefined();
    });

    // All sequences and identifiers must be unique
    const identifiers = results.map((r) => r.body.data.issue.identifier);
    const uniqueIdentifiers = new Set(identifiers);
    expect(uniqueIdentifiers.size).toBe(8);

    const sequences = results.map((r) => r.body.data.issue.sequence);
    expect(sequences.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('enforces strict cross-workspace data isolation', async () => {
    // User B attempts to access issues in Team A (which belongs to Workspace A)
    const res = await agentB.get(`/api/v1/teams/${teamA.id}/issues`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('never exposes passwordHash or credentials in any API responses', async () => {
    const meRes = await agentA.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.passwordHash).toBeUndefined();
    expect(meRes.body.data.user.password).toBeUndefined();

    const membersRes = await agentA.get(`/api/v1/workspaces/${workspaceA.id}/members`);
    expect(membersRes.status).toBe(200);
    membersRes.body.data.forEach((member) => {
      if (member.user) {
        expect(member.user.passwordHash).toBeUndefined();
      }
    });
  });

  it('rejects oversized request payloads exceeding 1MB limit', async () => {
    // 1.2 MB string payload
    const hugePayload = 'X'.repeat(1.2 * 1024 * 1024);

    const res = await agentA
      .post(`/api/v1/teams/${teamA.id}/issues`)
      .send({ title: 'Oversized', description: hugePayload });

    expect(res.status).toBe(413);
  });

  it('validates pagination bounds and handles out-of-range pages gracefully', async () => {
    const res = await agentA.get(`/api/v1/workspaces/${workspaceA.id}/issues?page=999&limit=10`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.page).toBe(999);
    expect(res.body.pagination.limit).toBe(10);
  });

  it('returns structured standardized JSON error for non-existent routes', async () => {
    const res = await agentA.get('/api/v1/non-existent-endpoint');
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.message).toContain('Endpoint');
  });
});
