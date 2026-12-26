import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';

describe('Team & Workflow Status Management', () => {
  let ownerAgent;
  let memberAgent;
  let outsiderAgent;
  let ownerUser;
  let memberUser;
  let outsiderUser;
  let workspace;
  let createdTeamId;

  beforeAll(async () => {
    await connectDB();

    ownerAgent = request.agent(app);
    memberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    // 1. Register owner
    const ownerRes = await ownerAgent.post('/api/v1/auth/register').send({
      name: 'Team Owner',
      email: `team_test_owner_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    ownerUser = ownerRes.body.data.user;

    // 2. Register workspace member
    const memberRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Team Colleague',
      email: `team_test_colleague_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = memberRes.body.data.user;

    // 3. Register outsider (not in workspace)
    const outsiderRes = await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Outside User',
      email: `team_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    outsiderUser = outsiderRes.body.data.user;

    // 4. Create workspace
    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Team Test Org',
      slug: `team-test-org-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // 5. Add colleague to workspace
    await prisma.workspaceMembership.create({
      data: {
        workspaceId: workspace.id,
        userId: memberUser.id,
        role: 'member',
      },
    });
  });

  afterAll(async () => {
    if (workspace?.id) {
      await prisma.workspace.delete({ where: { id: workspace.id } }).catch(() => {});
    }
    await prisma.user.deleteMany({
      where: { email: { startsWith: 'team_test_' } },
    }).catch(() => {});
    await disconnectDB();
  });

  it('allows authorized workspace member to create a team with default workflow statuses', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Core Engineering',
        key: 'ENG',
        description: 'Frontend and backend development',
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('team');
    expect(res.body.data.team.name).toBe('Core Engineering');
    expect(res.body.data.team.key).toBe('ENG');
    expect(res.body.data.team.issueCounter).toBe(0);
    expect(res.body.data.team.statuses.length).toBe(5);

    // Verify creator assigned as team lead
    expect(res.body.data.membership.role).toBe('lead');
    createdTeamId = res.body.data.team.id;
  });

  it('rejects duplicate team key in the same workspace', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Another Engineering',
        key: 'ENG',
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toHaveProperty('code', 'TEAM_KEY_ALREADY_EXISTS');
  });

  it('rejects invalid team key format', async () => {
    const res = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Bad Key Team',
        key: '1A', // does not start with letter
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toHaveProperty('code', 'VALIDATION_ERROR');
  });

  it('lists created teams within the workspace', async () => {
    const res = await ownerAgent.get(`/api/v1/workspaces/${workspace.id}/teams`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const found = res.body.data.find((t) => t.id === createdTeamId);
    expect(found).toBeDefined();
    expect(found.memberCount).toBe(1);
  });

  it('rejects team access by an outsider not belonging to the workspace', async () => {
    const res = await outsiderAgent.get(`/api/v1/teams/${createdTeamId}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows adding an active workspace member to the team', async () => {
    const res = await ownerAgent
      .post(`/api/v1/teams/${createdTeamId}/members`)
      .send({
        userId: memberUser.id,
        role: 'member',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.member.role).toBe('member');

    // Verify team member list
    const listRes = await ownerAgent.get(`/api/v1/teams/${createdTeamId}/members`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(2);
  });

  it('rejects adding a non-workspace user to a team', async () => {
    const res = await ownerAgent
      .post(`/api/v1/teams/${createdTeamId}/members`)
      .send({
        userId: outsiderUser.id,
        role: 'member',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('USER_NOT_WORKSPACE_MEMBER');
  });

  it('allows team lead or admin to update team workflow statuses', async () => {
    const customStatuses = [
      { name: 'Icebox', category: 'backlog', position: 0 },
      { name: 'Ready', category: 'unstarted', position: 1 },
      { name: 'Doing', category: 'started', position: 2 },
      { name: 'Finished', category: 'completed', position: 3 },
      { name: 'Abandoned', category: 'canceled', position: 4 },
    ];

    const res = await ownerAgent
      .patch(`/api/v1/teams/${createdTeamId}/statuses`)
      .send({ statuses: customStatuses });

    expect(res.status).toBe(200);
    expect(res.body.data.team.statuses.length).toBe(5);
    expect(res.body.data.team.statuses[0].name).toBe('Icebox');
  });

  it('keeps linked issues visible under a renamed workflow status', async () => {
    const path = `/api/v1/teams/${createdTeamId}`;
    const { body: { data: { issue } } } = await ownerAgent.post(`${path}/issues`)
      .send({ title: 'Test workflow rename', status: 'Ready' }).expect(201);
    const statuses = await prisma.teamStatus.findMany({ where: { teamId: createdTeamId } });
    const ready = statuses.find((status) => status.name === 'Ready');
    ready.name = 'Queued';
    await ownerAgent.patch(`${path}/statuses`).send({ statuses }).expect(200);
    const res = await ownerAgent.get(`${path}/issues?status=Queued`).expect(200);
    expect(res.body.data).toContainEqual(expect.objectContaining({
      id: issue.id, statusId: ready.id, status: 'Queued', statusCategory: 'unstarted',
    }));
  });

  it('rejects status update that omits required status categories', async () => {
    const invalidStatuses = [
      { name: 'Backlog', category: 'backlog', position: 0 },
      // omitted unstarted, started, completed, canceled
    ];

    const res = await ownerAgent
      .patch(`/api/v1/teams/${createdTeamId}/statuses`)
      .send({ statuses: invalidStatuses });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
