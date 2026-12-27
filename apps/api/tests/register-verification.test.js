import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  signUp: vi.fn(),
  prisma: { session: { upsert: vi.fn(async () => ({})), deleteMany: vi.fn(async () => ({})) }, user: { findUnique: vi.fn(), create: vi.fn(async ({ data }) => data) } },
}));
vi.mock('../src/database/prisma.js', () => ({ default: mocks.prisma }));
vi.mock('../src/database/supabase.js', () => {
  const client = { auth: { signUp: mocks.signUp, admin: { deleteUser: vi.fn() } } };
  return { supabaseAdmin: client, default: client };
});

import app from '../src/app.js';

const body = { name: 'Mallory', email: 'invited@corp.example', password: 'StrongPassword123!' };
const register = () => request(app).post('/api/v1/auth/register').send(body);

describe('registration with Supabase', () => {
  beforeEach(() => mocks.prisma.user.findUnique.mockResolvedValue(null));

  it('gives no session until the email address is confirmed', async () => {
    mocks.signUp.mockResolvedValue({ data: { user: { id: 'u1', identities: [{}] }, session: null }, error: null });
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body.data.requiresEmailConfirmation).toBe(true);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('signs in immediately when the project does not require confirmation', async () => {
    mocks.signUp.mockResolvedValue({ data: { user: { id: 'u1', identities: [{}] }, session: {} }, error: null });
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('reports an existing account that Supabase hides', async () => {
    mocks.signUp.mockResolvedValue({ data: { user: { id: 'fake', identities: [] }, session: null }, error: null });
    expect((await register()).status).toBe(409);
  });
});
