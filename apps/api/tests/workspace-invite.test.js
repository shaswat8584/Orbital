import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';

describe('Workspace Invitation & Auto-Team Enrollment Flow', () => {
  let ownerAgent;
  let ownerUser;
  let inviteeAgent;
  let inviteeUser;
  let workspace;
  let rawInvitationToken;
  let invitedMembershipId;

  beforeAll(async () => {
    await connectDB();
    ownerAgent = request.agent(app);
    inviteeAgent = request.agent(app);

    // Register owner
    const ownerRes = await ownerAgent.post('/api/v1/auth/register').send({
      name: 'Invite Test Owner',
      email: `invite_owner_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    ownerUser = ownerRes.body.data.user;

    // Register invitee
    const inviteeRes = await inviteeAgent.post('/api/v1/auth/register').send({
      name: 'Invite Test Invitee',
      email: `invite_invitee_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    inviteeUser = inviteeRes.body.data.user;

    // Create workspace with default team
    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Hyperion Labs',
      slug: `hyperion-labs-${Date.now()}`,
    });
    workspace = wsRes.body.data.workspace;
  });

  afterAll(async () => {
    if (workspace?.id) {
      await prisma.workspace.delete({ where: { id: workspace.id } }).catch(() => {});
    }
    await prisma.user.deleteMany({
      where: { email: { startsWith: 'invite_' } },
    }).catch(() => {});
    await disconnectDB();
  });

  it('revokes a pending link before the recipient can join, and permits reinviting', async () => {
    const path = `/api/v1/workspaces/${workspace.id}/invitations`;
    const { body: { data } } = await ownerAgent.post(path).send({ email: inviteeUser.email }).expect(201);
    await ownerAgent.delete(`${path}/${data.membership.id}`).expect(200);
    await request(app).get(`/api/v1/workspaces/invitations/${data.invitationToken}`).expect(404);
    await inviteeAgent.post('/api/v1/workspaces/invitations/accept')
      .send({ token: data.invitationToken }).expect(400);
    expect(await prisma.workspaceMembership.count({
      where: { workspaceId: workspace.id, userId: inviteeUser.id },
    })).toBe(0);
  });

  it('allows owner to invite member and returns raw 7-day token', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/invitations`)
      .send({
        email: inviteeUser.email,
        role: 'member',
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('invitationToken');
    expect(res.body.data.membership.status).toBe('invited');
    expect(res.body.data.membership.role).toBe('member');

    rawInvitationToken = res.body.data.invitationToken;
    invitedMembershipId = res.body.data.membership.id;
  });

  it('allows public unauthenticated inspection of the invitation token preview', async () => {
    const res = await request(app).get(`/api/v1/workspaces/invitations/${rawInvitationToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('workspace');
    expect(res.body.data.workspace.name).toBe('Hyperion Labs');
    expect(res.body.data).toHaveProperty('inviter');
    expect(res.body.data.inviter.name).toBe('Invite Test Owner');
    expect(res.body.data.role).toBe('member');
    expect(res.body.data.email).toBe(inviteeUser.email);
    expect(res.body.data).toHaveProperty('expiresAt');
  });

  it('rejects inspection of invalid or non-existent token (404)', async () => {
    const res = await request(app).get('/api/v1/workspaces/invitations/invalid-non-existent-token');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('lists pending invitations for authenticated invitee', async () => {
    const res = await inviteeAgent.get('/api/v1/workspaces/invitations/my-pending');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const found = res.body.data.find((inv) => inv.membershipId === invitedMembershipId);
    expect(found).toBeDefined();
    expect(found.workspace.name).toBe('Hyperion Labs');
  });

  it('allows owner to resend invitation and receive refreshed token', async () => {
    const res = await ownerAgent.post(
      `/api/v1/workspaces/${workspace.id}/invitations/${invitedMembershipId}/resend`
    );

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('invitationToken');
    expect(res.body.data.invitationToken).not.toBe(rawInvitationToken);

    rawInvitationToken = res.body.data.invitationToken;
  });

  it('accepts invitation and automatically enrolls invitee into workspace default team', async () => {
    const res = await inviteeAgent
      .post('/api/v1/workspaces/invitations/accept')
      .send({ token: rawInvitationToken });

    expect(res.status).toBe(200);
    expect(res.body.data.membership.status).toBe('active');

    // Verify user is now active in workspace
    const wsRes = await inviteeAgent.get('/api/v1/workspaces');
    expect(wsRes.status).toBe(200);
    const joinedWs = wsRes.body.data.find((w) => w.id === workspace.id);
    expect(joinedWs).toBeDefined();
    expect(joinedWs.role).toBe('member');

    // Verify user is automatically enrolled in default team
    const teamsRes = await inviteeAgent.get(`/api/v1/workspaces/${workspace.id}/teams`);
    expect(teamsRes.status).toBe(200);
    expect(teamsRes.body.data.length).toBeGreaterThanOrEqual(1);

    const defaultTeam = teamsRes.body.data[0];
    const teamMembersRes = await inviteeAgent.get(`/api/v1/teams/${defaultTeam.id}/members`);
    expect(teamMembersRes.status).toBe(200);

    const foundMember = teamMembersRes.body.data.find(
      (m) => m.user.id === inviteeUser.id || m.user.email === inviteeUser.email
    );
    expect(foundMember).toBeDefined();
    expect(foundMember.role).toBe('member');
  });
});

