import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/database/connection.js';
import { User } from '../src/modules/users/user.model.js';
import { ApiKey } from '../src/modules/apiKeys/apiKey.model.js';
import { createApiKey } from '../src/modules/apiKeys/apiKey.service.js';

describe('MCP SSE Remote Transport Endpoint', () => {
  let user;
  let rawKey;

  beforeAll(async () => {
    await connectDB();

    user = await User.create({
      name: 'MCP SSE Tester',
      email: `mcp_sse_${Date.now()}@orbital.local`,
      passwordHash: await User.hashPassword('StrongPassword123!'),
    });

    const keyResult = await createApiKey({
      userId: user._id,
      name: 'SSE Test Key',
    });
    rawKey = keyResult.rawKey;
  });

  afterAll(async () => {
    if (user?._id) {
      await User.findByIdAndDelete(user._id);
      await ApiKey.deleteMany({ userId: user._id });
    }
    await disconnectDB();
  });

  it('rejects unauthenticated access to /api/v1/mcp/sse (401)', async () => {
    const res = await request(app).get('/api/v1/mcp/sse');
    expect(res.status).toBe(401);
  });

  it('connects to /api/v1/mcp/sse using Bearer API token and sets SSE headers', async () => {
    const server = app.listen(0);
    const { port } = server.address();
    const controller = new AbortController();

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/mcp/sse`, {
        headers: { Authorization: `Bearer ${rawKey}` },
        signal: controller.signal,
      });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/event-stream');
    } finally {
      controller.abort();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects POST to /api/v1/mcp/messages with missing or invalid session ID', async () => {
    const res = await request(app)
      .post('/api/v1/mcp/messages?sessionId=non-existent-session')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ jsonrpc: '2.0', method: 'ping' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('SESSION_NOT_FOUND');
  });
});
