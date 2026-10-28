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

describe('Project Management & Progress Calculation', () => {
  let memberAgent;
  let outsiderAgent;
  let memberUser;
  let workspace;
  let otherWorkspace;
  let teamA;
  let teamB;
  let otherWsTeam;
  let testProject;

  beforeAll(async () => {
    await connectDB();

    memberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    // 1. Register users
    const memberRes = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Project Lead',
      email: `proj_test_member_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    memberUser = memberRes.body.data.user;

    await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Project Outsider',
      email: `proj_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });

    // 2. Create primary workspace
    const wsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Project Test Org',
      slug: `proj-test-org-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // 3. Create teams in primary workspace
    const teamARes = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({ name: 'Alpha Core', key: 'AL' });
    teamA = teamARes.body.data.team;

    const teamBRes = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({ name: 'Beta Systems', key: 'BE' });
    teamB = teamBRes.body.data.team;

    // 4. Create secondary workspace and team for cross-workspace isolation tests
    const otherWsRes = await memberAgent.post('/api/v1/workspaces').send({
      name: 'Other Org',
      slug: `other-org-${ts}`,
    });
    otherWorkspace = otherWsRes.body.data.workspace;

    const otherTeamRes = await memberAgent
      .post(`/api/v1/workspaces/${otherWorkspace.id}/teams`)
      .send({ name: 'Other Team', key: 'OT' });
    otherWsTeam = otherTeamRes.body.data.team;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^proj_test_/ } });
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

  it('creates a project with team association, owner, and initial progress stats', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/projects`)
      .send({
        name: 'Orbital Redesign 2026',
        description: 'Revamping the user interface',
        teamId: teamA.id,
        ownerId: memberUser.id,
        status: 'in_progress',
        targetDate: new Date('2026-12-31').toISOString(),
      });

    expect(res.status).toBe(201);
    expect(res.body.data.project).toBeDefined();
    expect(res.body.data.project.name).toBe('Orbital Redesign 2026');
    expect(res.body.data.project.status).toBe('in_progress');
    expect(res.body.data.project.stats).toBeDefined();
    expect(res.body.data.project.stats.totalIssues).toBe(0);
    expect(res.body.data.project.stats.progressPercentage).toBe(0);

    testProject = res.body.data.project;
  });

  it('rejects duplicate project name within the same team', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/projects`)
      .send({
        name: 'Orbital Redesign 2026',
        teamId: teamA.id,
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_PROJECT_NAME');
  });

  it('rejects project creation if team belongs to another workspace', async () => {
    const res = await memberAgent
      .post(`/api/v1/workspaces/${workspace.id}/projects`)
      .send({
        name: 'Cross Org Project',
        teamId: otherWsTeam.id, // from otherWorkspace
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_TEAM');
  });

  it('rejects unauthenticated or unauthorized project operations', async () => {
    const res = await outsiderAgent.get(
      `/api/v1/workspaces/${workspace.id}/projects`
    );
    expect(res.status).toBe(403);

    const projectDetailRes = await outsiderAgent.get(
      `/api/v1/projects/${testProject.id}`
    );
    expect(projectDetailRes.status).toBe(403);
  });

  it('rejects cross-workspace project association when creating an issue', async () => {
    // Attempt to create issue in otherWorkspace with testProject (which belongs to workspace)
    const res = await memberAgent
      .post(`/api/v1/teams/${otherWsTeam.id}/issues`)
      .send({
        title: 'Issue in other team',
        projectId: testProject.id,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PROJECT_WORKSPACE_MISMATCH');
  });

  it('rejects cross-team project association when creating an issue', async () => {
    // Attempt to create issue in teamB with testProject (which belongs to teamA)
    const res = await memberAgent
      .post(`/api/v1/teams/${teamB.id}/issues`)
      .send({
        title: 'Issue in teamB with teamA project',
        projectId: testProject.id,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PROJECT_TEAM_MISMATCH');
  });

  it('calculates project progress dynamically from associated issues', async () => {
    // 1. Create completed issue associated with project
    await memberAgent.post(`/api/v1/teams/${teamA.id}/issues`).send({
      title: 'Setup styling tokens',
      status: 'Done', // completed category
      projectId: testProject.id,
    });

    // 2. Create in-progress issue associated with project
    await memberAgent.post(`/api/v1/teams/${teamA.id}/issues`).send({
      title: 'Build navigation bar',
      status: 'In Progress', // started category
      projectId: testProject.id,
    });

    // 3. Create unstarted issue associated with project
    await memberAgent.post(`/api/v1/teams/${teamA.id}/issues`).send({
      title: 'Design icon system',
      status: 'Todo', // unstarted category
      projectId: testProject.id,
    });

    // Fetch project details and verify progress stats
    const res = await memberAgent.get(`/api/v1/projects/${testProject.id}`);
    expect(res.status).toBe(200);

    const stats = res.body.data.project.stats;
    expect(stats.totalIssues).toBe(3);
    expect(stats.completedIssues).toBe(1);
    expect(stats.startedIssues).toBe(1);
    expect(stats.unstartedIssues).toBe(1);
    // 1 out of 3 completed = 33%
    expect(stats.progressPercentage).toBe(33);
  });

  it('updates project status and records completedAt on completion', async () => {
    const res = await memberAgent
      .patch(`/api/v1/projects/${testProject.id}`)
      .send({
        status: 'completed',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.project.status).toBe('completed');
    expect(res.body.data.project.completedAt).toBeDefined();

    // Revert status to in_progress
    const revertRes = await memberAgent
      .patch(`/api/v1/projects/${testProject.id}`)
      .send({
        status: 'in_progress',
      });

    expect(revertRes.status).toBe(200);
    expect(revertRes.body.data.project.status).toBe('in_progress');
    expect(revertRes.body.data.project.completedAt).toBeNull();
  });

  it('enforces deletion policy: unlinks associated issues when project is deleted', async () => {
    // Verify issues currently have testProject.id
    const issuesBefore = await Issue.find({ projectId: testProject.id });
    expect(issuesBefore.length).toBe(3);

    // Delete project
    const deleteRes = await memberAgent.delete(`/api/v1/projects/${testProject.id}`);
    expect(deleteRes.status).toBe(200);

    // Verify project is removed
    const getRes = await memberAgent.get(`/api/v1/projects/${testProject.id}`);
    expect(getRes.status).toBe(404);

    // Verify issues still exist but now have projectId === null
    const issuesAfter = await Issue.find({
      _id: { $in: issuesBefore.map((i) => i._id) },
    });
    expect(issuesAfter.length).toBe(3);
    issuesAfter.forEach((issue) => {
      expect(issue.projectId).toBeNull();
    });
  });
});
