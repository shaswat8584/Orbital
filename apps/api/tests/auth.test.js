import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import prisma from '../src/database/prisma.js';

describe('Authentication Workflows', () => {
  const uniqueId = Date.now();
  const testUser = {
    name: 'Alice Developer',
    email: `auth_test_alice_${uniqueId}@orbital.local`,
    password: 'SuperSecretPassword123!',
  };

  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: {
        email: { startsWith: 'auth_test_' },
      },
    }).catch(() => {});
    await disconnectDB();
  });

  it('registers a new user successfully and establishes session', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/register').send(testUser);

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('user');
    expect(res.body.data.user.name).toBe(testUser.name);
    expect(res.body.data.user.email).toBe(testUser.email.toLowerCase());
    expect(res.body.data.user).not.toHaveProperty('passwordHash');

    // Verify session persistence with GET /me
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(testUser.email.toLowerCase());
  });

  it('rejects registration with duplicate email', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(testUser);
    expect(res.status).toBe(409);
    expect(res.body.error).toHaveProperty('code', 'EMAIL_ALREADY_EXISTS');
  });

  it('rejects registration with invalid input', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toHaveProperty('code', 'VALIDATION_ERROR');
  });

  it('authenticates user with valid credentials', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/login').send({
      email: testUser.email,
      password: testUser.password,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(testUser.email.toLowerCase());

    // Verify session persistence
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.name).toBe(testUser.name);
  });

  it('rejects login with non-existent user email', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: `non_existent_${uniqueId}@orbital.local`,
      password: 'WrongPassword456!',
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toHaveProperty('code', 'INVALID_CREDENTIALS');
  });

  it('terminates session on logout', async () => {
    const agent = request.agent(app);

    // Login first
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: testUser.email,
      password: testUser.password,
    });
    expect(loginRes.status).toBe(200);

    // Logout
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    // Verify subsequent /me is rejected with 401
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('updates profile information', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send({
      email: testUser.email,
      password: testUser.password,
    });

    const res = await agent.patch('/api/v1/auth/me').send({
      name: 'Alice Updated',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('Alice Updated');
  });
});
