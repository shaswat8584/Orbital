import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';
import { generateDefaultTeamKey } from '../src/modules/teams/team.service.js';
import {
  RESERVED_SLUGS,
  createWorkspaceSchema,
  updateWorkspaceSchema,
} from '../src/modules/workspaces/workspace.validation.js';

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
    if (createdWorkspaceId) {
      await prisma.workspace.delete({ where: { id: createdWorkspaceId } }).catch(() => {});
    }
    await prisma.user.deleteMany({
      where: { email: { startsWith: 'ws_test_' } },
    }).catch(() => {});
    await disconnectDB();
  });

  it('rejects reserved workspace slugs in create and update schemas', () => {
    for (const slug of RESERVED_SLUGS) {
      expect(createWorkspaceSchema.safeParse({ name: 'Test Workspace', slug }).success).toBe(false);
      expect(updateWorkspaceSchema.safeParse({ slug }).success).toBe(false);
    }
    expect(createWorkspaceSchema.safeParse({ name: 'Test Workspace', slug: 'acme-corp' }).success).toBe(true);
    expect(updateWorkspaceSchema.safeParse({ slug: 'SETTINGS' }).success).toBe(false);
  });

  it('allows authenticated user to create a workspace, assigns owner role, and auto-provisions default team', async () => {
    const res = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Acme Engineering',
      slug: `acme-eng-${Date.now()}`,
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('workspace');
    expect(res.body.data).toHaveProperty('membership');
    expect(res.body.data).toHaveProperty('team');
    expect(res.body.data.workspace.name).toBe('Acme Engineering');
    expect(res.body.data.membership.role).toBe('owner');
    expect(res.body.data.membership.status).toBe('active');
    expect(res.body.data.team.name).toBe('Acme Engineering');
    expect(res.body.data.team.key).toBe('AE');
    expect(res.body.data.team.statuses.length).toBe(5);

    createdWorkspaceId = res.body.data.workspace.id;
  });

  it('automatically provisions the creator as team lead with default workflow statuses in the default team', async () => {
    const teamsRes = await ownerAgent.get(`/api/v1/workspaces/${createdWorkspaceId}/teams`);
    expect(teamsRes.status).toBe(200);
    expect(teamsRes.body.data.length).toBe(1);
    const defaultTeam = teamsRes.body.data[0];
    expect(defaultTeam.name).toBe('Acme Engineering');
    expect(defaultTeam.key).toBe('AE');
    expect(defaultTeam.memberCount).toBe(1);

    const membersRes = await ownerAgent.get(`/api/v1/teams/${defaultTeam.id}/members`);
    expect(membersRes.status).toBe(200);
    expect(membersRes.body.data.length).toBe(1);
    expect(membersRes.body.data[0].role).toBe('lead');
  });

  it('generates valid team keys for various workspace name formats', () => {
    expect(generateDefaultTeamKey('Acme Corporation')).toBe('AC');
    expect(generateDefaultTeamKey('Core Platform Engineering')).toBe('CPE');
    expect(generateDefaultTeamKey('Orbital')).toBe('ORB');
    expect(generateDefaultTeamKey('Go')).toBe('GO');
    expect(generateDefaultTeamKey('123 Product')).toBe('PRO');
    expect(generateDefaultTeamKey('99999')).toBe('GEN');
    expect(generateDefaultTeamKey('')).toBe('GEN');
    expect(generateDefaultTeamKey(null)).toBe('GEN');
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
