import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';
import { DELETED_USER_NAME, isDeletedUser } from '../src/modules/auth/accountDeletion.service.js';
import { RESERVED_SLUGS } from '../src/modules/workspaces/workspace.validation.js';

describe('Account deletion', () => {
  const stamp = Date.now();
  const ada = { name: 'Ada Delete', email: `del_test_ada_${stamp}@orbital.local`, password: 'StrongPassword123!' };
  const bo = { name: 'Bo Stay', email: `del_test_bo_${stamp}@orbital.local`, password: 'StrongPassword123!' };
  let adaAgent;
  let adaId;
  let boId;
  let soloWorkspaceId;
  let sharedWorkspaceId;

  beforeAll(async () => {
    await connectDB();
    adaAgent = request.agent(app);
    const adaRes = await adaAgent.post('/api/v1/auth/register').send(ada);
    adaId = adaRes.body.data.user.id;
    const boRes = await request(app).post('/api/v1/auth/register').send(bo);
    boId = boRes.body.data.user.id;

    const solo = await adaAgent.post('/api/v1/workspaces').send({ name: 'Solo', slug: `del-solo-${stamp}` });
    soloWorkspaceId = solo.body.data.workspace?.id || solo.body.data.id;
    const shared = await adaAgent.post('/api/v1/workspaces').send({ name: 'Shared', slug: `del-shared-${stamp}` });
    sharedWorkspaceId = shared.body.data.workspace?.id || shared.body.data.id;
    await prisma.workspaceMembership.create({
      data: { workspaceId: sharedWorkspaceId, userId: boId, role: 'member' },
    });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { slug: { startsWith: 'del-' } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: [adaId, boId].filter(Boolean) } } }).catch(() => {});
    await disconnectDB();
  });

  it('reserves the public page addresses as workspace slugs', () => {
    expect(RESERVED_SLUGS.has('privacy-policy')).toBe(true);
    expect(RESERVED_SLUGS.has('delete-account')).toBe(true);
  });

  it('asks for the account email before deleting', async () => {
    const res = await adaAgent.delete('/api/v1/auth/me').send({ email: 'someone-else@orbital.local' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CONFIRMATION_MISMATCH');
  });

  it('refuses while the person is the only owner of a workspace others use', async () => {
    const res = await adaAgent.delete('/api/v1/auth/me').send({ email: ada.email });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OWNS_SHARED_WORKSPACES');
    expect(res.body.error.details.map((ws) => ws.id)).toEqual([sharedWorkspaceId]);
  });

  it('deletes personal data, keeps shared work and ends the session', async () => {
    await prisma.workspaceMembership.updateMany({
      where: { workspaceId: sharedWorkspaceId, userId: boId },
      data: { role: 'owner' },
    });

    const res = await adaAgent.delete('/api/v1/auth/me').send({ email: ada.email.toUpperCase() });
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);

    expect(await prisma.workspace.findUnique({ where: { id: soloWorkspaceId } })).toBeNull();
    const shared = await prisma.workspace.findUnique({ where: { id: sharedWorkspaceId } });
    expect(shared).not.toBeNull();
    expect(await prisma.workspaceMembership.count({ where: { userId: adaId } })).toBe(0);

    const row = await prisma.user.findUnique({ where: { id: adaId } });
    expect(isDeletedUser(row)).toBe(true);
    expect(row.name).toBe(DELETED_USER_NAME);
    expect(row.email).not.toContain('del_test_ada');

    const me = await adaAgent.get('/api/v1/auth/me');
    expect(me.status).toBe(401);
  });

  it('lets the same email address register again', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(ada);
    expect(res.status).toBe(201);
    await prisma.user.deleteMany({ where: { email: ada.email } });
  });
});
