import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Project } from '../src/modules/projects/project.model.js';

describe('Global Search & Workspace Isolation', () => {
  let memberAgent;
  let outsiderAgent;
  let workspace;
  let otherWorkspace;
  let team;
  let otherTeam;

  beforeAll(async () => {
    await connectDB();

    memberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    // Register user
    await memberAgent.post('/api/v1/auth/register').send({
      name: 'Search Tester',
      email: `search_test_member_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });

    await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Search Outsider',
      email: `search_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });

    // Primary workspace & team
    const wsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Search Test Org',
      slug: `search-org-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    const teamRes = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({ name: 'Search Core', key: 'SRCH' });
    team = teamRes.body.data.team;

    // Create an issue in primary workspace
    await memberAgent.post(`/api/v1/teams/${team.id}/issues`).send({
      title: 'Fix authentication cookie bug [v1.2]',
      description: 'Session cookie expiration issue under high concurrency',
    });

    // Create a project in primary workspace
    await memberAgent.post(`/api/v1/workspaces/${workspace.id}/projects`).send({
      name: 'Authentication Overhaul',
      description: 'Next-generation auth architecture with WebAuthn',
      teamId: team.id,
    });

    // Other workspace & team
    const otherWsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Other Org',
      slug: `other-search-org-${ts}`,
    });
    otherWorkspace = otherWsRes.body.data.workspace;

    const otherTeamRes = await memberAgent
      .post(`/api/v1/workspaces/${otherWorkspace.id}/teams`)
      .send({ name: 'Secret Team', key: 'SEC' });
    otherTeam = otherTeamRes.body.data.team;

    // Create issue in other workspace with similar keywords
    await memberAgent.post(`/api/v1/teams/${otherTeam.id}/issues`).send({
      title: 'Fix authentication cookie bug in secret org',
      description: 'Confidential secret project',
    });
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^search_test_/ } });
    if (workspace?.id) {
      await Workspace.findByIdAndDelete(workspace.id);
      await Membership.deleteMany({ workspaceId: workspace.id });
      await Team.deleteMany({ workspaceId: workspace.id });
      await Issue.deleteMany({ workspaceId: workspace.id });
      await Project.deleteMany({ workspaceId: workspace.id });
    }
    if (otherWorkspace?.id) {
      await Workspace.findByIdAndDelete(otherWorkspace.id);
      await Membership.deleteMany({ workspaceId: otherWorkspace.id });
      await Team.deleteMany({ workspaceId: otherWorkspace.id });
      await Issue.deleteMany({ workspaceId: otherWorkspace.id });
      await Project.deleteMany({ workspaceId: otherWorkspace.id });
    }
    await disconnectDB();
  });

  it('finds issues and projects matching query within current workspace only', async () => {
    const res = await memberAgent
      .get(`/api/v1/workspaces/${workspace.id}/search`)
      .query({ q: 'authentication' });

    expect(res.status).toBe(200);
    expect(res.body.data.issues).toBeDefined();
    expect(res.body.data.projects).toBeDefined();

    // Should find the issue in this workspace
    const foundIssue = res.body.data.issues.find((i) => i.title.includes('cookie bug'));
    expect(foundIssue).toBeDefined();
    expect(foundIssue.workspaceId.toString()).toBe(workspace.id);

    // Should NOT find the issue from otherWorkspace
    const crossOrgIssue = res.body.data.issues.find((i) => i.title.includes('secret org'));
    expect(crossOrgIssue).toBeUndefined();

    // Should find the project in this workspace
    const foundProject = res.body.data.projects.find((p) => p.name === 'Authentication Overhaul');
    expect(foundProject).toBeDefined();
  });

  it('safely handles and escapes regex special characters without crashing', async () => {
    const res = await memberAgent
      .get(`/api/v1/workspaces/${workspace.id}/search`)
      .query({ q: '[v1.2]' });

    expect(res.status).toBe(200);
    expect(res.body.data.issues.length).toBeGreaterThan(0);
    expect(res.body.data.issues[0].title).toContain('[v1.2]');
  });

  it('rejects empty search queries with 400 validation error', async () => {
    const res = await memberAgent
      .get(`/api/v1/workspaces/${workspace.id}/search`)
      .query({ q: '   ' });

    expect(res.status).toBe(400);
  });

  it('rejects unauthorized access by non-workspace members', async () => {
    const res = await outsiderAgent
      .get(`/api/v1/workspaces/${workspace.id}/search`)
      .query({ q: 'authentication' });

    expect(res.status).toBe(403);
  });
});
