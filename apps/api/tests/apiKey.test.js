import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { ApiKey } from '../src/modules/apiKeys/apiKey.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/memberships/membership.model.js';

describe('Personal API Key & Bearer Token Authentication', () => {
  let userAgent;
  let user;
  let generatedRawKey;
  let createdKeyId;
  let workspace;

  beforeAll(async () => {
    await connectDB();
    userAgent = request.agent(app);

    // Register test user
    const regRes = await userAgent.post('/api/v1/auth/register').send({
      name: 'API Key Tester',
      email: `apikey_test_${Date.now()}@orbital.local`,
      password: 'StrongPassword123!',
    });
    user = regRes.body.data.user;

    // Create a workspace for the user
    const wsRes = await userAgent.post('/api/v1/workspaces').send({
      name: 'API Key Test Workspace',
      slug: `apikey-ws-${Date.now()}`,
    });
    workspace = wsRes.body.data.workspace;
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $regex: /^apikey_test_/ } });
    if (user?._id) {
      await ApiKey.deleteMany({ userId: user._id });
    }
    if (workspace?.id) {
      await Workspace.findByIdAndDelete(workspace.id);
      await Membership.deleteMany({ workspaceId: workspace.id });
    }
    await disconnectDB();
  });

  it('rejects API key creation without a key name', async () => {
    const res = await userAgent.post('/api/v1/api-keys').send({
      name: '',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates a personal API key and returns raw token with orb_ prefix once', async () => {
    const res = await userAgent.post('/api/v1/api-keys').send({
      name: 'Claude Desktop Integration',
      expiresInDays: 30,
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('rawKey');
    expect(res.body.data).toHaveProperty('apiKey');
    expect(res.body.data.rawKey).toMatch(/^orb_[a-zA-Z0-9_-]{24,}$/);
    expect(res.body.data.apiKey.name).toBe('Claude Desktop Integration');
    expect(res.body.data.apiKey.keyPrefix).toMatch(/^orb_[a-zA-Z0-9_-]{4}\.\.\.[a-zA-Z0-9_-]{4}$/);
    expect(res.body.data.apiKey).not.toHaveProperty('keyHash');
    expect(res.body.data.apiKey.lastUsedAt).toBeNull();
    expect(res.body.data.apiKey.expiresAt).toBeDefined();

    generatedRawKey = res.body.data.rawKey;
    createdKeyId = res.body.data.apiKey.id;
  });

  it('lists created API keys for the authenticated user without leaking raw keys or hashes', async () => {
    const res = await userAgent.get('/api/v1/api-keys');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);

    const found = res.body.data.find((k) => k.id === createdKeyId);
    expect(found).toBeDefined();
    expect(found.name).toBe('Claude Desktop Integration');
    expect(found).not.toHaveProperty('keyHash');
    expect(found).not.toHaveProperty('rawKey');
  });

  it('authenticates API requests using Authorization: Bearer orb_... header', async () => {
    // Unauthenticated request using clean agent without session
    const res = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${generatedRawKey}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const found = res.body.data.find((w) => w.id === workspace.id);
    expect(found).toBeDefined();
    expect(found.name).toBe('API Key Test Workspace');
  });

  it('updates lastUsedAt timestamp on the API key document after use', async () => {
    const keyDoc = await ApiKey.findById(createdKeyId);
    expect(keyDoc.lastUsedAt).not.toBeNull();
    expect(new Date(keyDoc.lastUsedAt).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('rejects requests with an invalid Bearer orb_ key (401)', async () => {
    const res = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', 'Bearer orb_fake_invalid_key_1234567890');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_API_KEY');
  });

  it('revokes an API key successfully', async () => {
    const res = await userAgent.delete(`/api/v1/api-keys/${createdKeyId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.success).toBe(true);

    // Verify it is no longer listed
    const listRes = await userAgent.get('/api/v1/api-keys');
    expect(listRes.body.data.find((k) => k.id === createdKeyId)).toBeUndefined();
  });

  it('rejects authentication with a revoked API key (401)', async () => {
    const res = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${generatedRawKey}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_API_KEY');
  });
});

