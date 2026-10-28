import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';
import { Team } from '../src/modules/teams/team.model.js';
import { Issue } from '../src/modules/issues/issue.model.js';
import { Comment } from '../src/modules/comments/comment.model.js';

describe('Comment Management', () => {
  let ownerAgent;
  let authorAgent;
  let otherMemberAgent;
  let outsiderAgent;

  let ownerUser;
  let authorUser;
  let otherMemberUser;
  let outsiderUser;

  let workspace;
  let team;
  let issue;
  let commentId;

  beforeAll(async () => {
    await connectDB();

    ownerAgent = request.agent(app);
    authorAgent = request.agent(app);
    otherMemberAgent = request.agent(app);
    outsiderAgent = request.agent(app);

    const ts = Date.now();

    // 1. Owner
    const ownerRes = await ownerAgent.post('/api/v1/auth/register').send({
      name: 'Comment Owner',
      email: `comment_test_owner_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    ownerUser = ownerRes.body.data.user;

    // 2. Author (regular member)
    const authorRes = await authorAgent.post('/api/v1/auth/register').send({
      name: 'Comment Author',
      email: `comment_test_author_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    authorUser = authorRes.body.data.user;

    // 3. Other member (regular member)
    const otherRes = await otherMemberAgent.post('/api/v1/auth/register').send({
      name: 'Comment Other',
      email: `comment_test_other_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    otherMemberUser = otherRes.body.data.user;

    // 4. Outsider
    const outsiderRes = await outsiderAgent.post('/api/v1/auth/register').send({
      name: 'Comment Outsider',
      email: `comment_test_outsider_${ts}@orbital.local`,
      password: 'StrongPassword123!',
    });
    outsiderUser = outsiderRes.body.data.user;

    // 5. Create workspace with owner
    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Comment Test Org',
      slug: `comment-test-org-${ts}`,
    });
    workspace = wsRes.body.data.workspace;

    // 6. Add author and otherMember to workspace
    await Membership.create({
      workspaceId: workspace.id,
      userId: authorUser.id,
      role: 'member',
      status: 'active',
    });
    await Membership.create({
      workspaceId: workspace.id,
      userId: otherMemberUser.id,
      role: 'member',
      status: 'active',
    });

    // 7. Create team & issue
    const teamRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspace.id}/teams`)
      .send({
        name: 'Product Team',
        key: 'PROD',
      });
    team = teamRes.body.data.team;

    const issueRes = await ownerAgent
      .post(`/api/v1/teams/${team.id}/issues`)
      .send({
        title: 'Issue for discussion',
        description: 'Discussing Phase 4 comments',
      });
    issue = issueRes.body.data.issue;
  });

  afterAll(async () => {
    if (workspace?._id || workspace?.id) {
      const wsId = workspace.id || workspace._id;
      await Comment.deleteMany({ workspaceId: wsId });
      await Issue.deleteMany({ workspaceId: wsId });
      await Team.deleteMany({ workspaceId: wsId });
      await Membership.deleteMany({ workspaceId: wsId });
      await Workspace.deleteOne({ _id: wsId });
    }
    if (ownerUser?.id) await User.deleteOne({ _id: ownerUser.id });
    if (authorUser?.id) await User.deleteOne({ _id: authorUser.id });
    if (otherMemberUser?.id) await User.deleteOne({ _id: otherMemberUser.id });
    if (outsiderUser?.id) await User.deleteOne({ _id: outsiderUser.id });
    await disconnectDB();
  });

  it('creates a comment on an issue', async () => {
    const res = await authorAgent
      .post(`/api/v1/issues/${issue.id}/comments`)
      .send({
        body: 'Initial proposal for the UI architecture.',
      });

    expect(res.status).toBe(201);
    expect(res.body.comment).toBeDefined();
    expect(res.body.comment.body).toBe('Initial proposal for the UI architecture.');
    expect(res.body.comment.authorId.name).toBe('Comment Author');
    expect(res.body.comment.isDeleted).toBe(false);
    commentId = res.body.comment.id;
  });

  it('lists comments on an issue in chronological order', async () => {
    // Add second comment by owner
    await ownerAgent
      .post(`/api/v1/issues/${issue.id}/comments`)
      .send({
        body: 'Looks good to me, proceed.',
      });

    const res = await otherMemberAgent.get(`/api/v1/issues/${issue.id}/comments`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].body).toBe('Initial proposal for the UI architecture.');
    expect(res.body.data[1].body).toBe('Looks good to me, proceed.');
  });

  it('allows author to update their comment', async () => {
    const res = await authorAgent
      .patch(`/api/v1/comments/${commentId}`)
      .send({
        body: 'Updated proposal with refined diagrams.',
      });

    expect(res.status).toBe(200);
    expect(res.body.comment.body).toBe('Updated proposal with refined diagrams.');
  });

  it('rejects another member from updating someone else comment', async () => {
    const res = await otherMemberAgent
      .patch(`/api/v1/comments/${commentId}`)
      .send({
        body: 'Malicious attempt to alter author words.',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows workspace owner to delete any comment (soft-delete)', async () => {
    const res = await ownerAgent.delete(`/api/v1/comments/${commentId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Verify soft-deleted content is masked and not exposed
    const listRes = await otherMemberAgent.get(`/api/v1/issues/${issue.id}/comments`);
    expect(listRes.status).toBe(200);
    const deletedComment = listRes.body.data.find((c) => c.id === commentId);
    expect(deletedComment).toBeDefined();
    expect(deletedComment.isDeleted).toBe(true);
    expect(deletedComment.body).toBe('[This comment has been deleted]');
  });

  it('rejects editing a deleted comment', async () => {
    const res = await authorAgent
      .patch(`/api/v1/comments/${commentId}`)
      .send({
        body: 'Trying to resurrect deleted comment.',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('COMMENT_DELETED');
  });

  it('rejects comment operations by an outsider not in the workspace', async () => {
    const postRes = await outsiderAgent
      .post(`/api/v1/issues/${issue.id}/comments`)
      .send({ body: 'Outsider comment' });
    expect(postRes.status).toBe(403);

    const getRes = await outsiderAgent.get(`/api/v1/issues/${issue.id}/comments`);
    expect(getRes.status).toBe(403);
  });
});
