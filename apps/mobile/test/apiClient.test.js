import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient, ApiError } from '../src/lib/apiClient.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('attaches bearer token and preserves /api/v1 base path', async () => {
  let capturedUrl = null;
  let capturedHeaders = null;

  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1/',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      return jsonResponse({ data: { user: { id: 'u1' } } });
    },
  });

  const data = await client.get('/auth/me');
  assert.equal(capturedUrl, 'https://api.example.com/api/v1/auth/me');
  assert.equal(capturedHeaders.Authorization, 'Bearer tok-123');
  assert.deepEqual(data, { user: { id: 'u1' } });
  assert.equal(Object.prototype.hasOwnProperty.call(data, 'data'), false);
});

test('returns null on 204 No Content without parsing body', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () => new Response(null, { status: 204 }),
  });

  const result = await client.delete('/issues/123');
  assert.equal(result, null);
});

test('preserves falsy data values (false, 0, null) when unwrapping envelope', async () => {
  const values = [false, 0, null];
  for (const expected of values) {
    const client = createApiClient({
      baseUrl: 'https://api.example.com/api/v1',
      getAccessToken: async () => 'tok-123',
      fetchImpl: async () => jsonResponse({ data: expected }),
    });
    const actual = await client.get('/check');
    assert.equal(actual, expected);
  }
});

test('requestEnvelope preserves sibling metadata without mutating payload', async () => {
  const payload = {
    data: [{ id: 'n1' }],
    unreadCount: 4,
    pagination: { page: 1, limit: 25, total: 40 },
  };
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () => jsonResponse(payload),
  });

  const envelope = await client.requestEnvelope('/workspaces/w1/notifications');
  assert.deepEqual(envelope, payload);
  assert.equal(envelope.unreadCount, 4);
  assert.equal(envelope.pagination.total, 40);
  assert.equal(JSON.stringify(envelope), JSON.stringify(payload));
});

test('throws structured ApiError for API error payloads', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () =>
      jsonResponse(
        {
          error: {
            code: 'AUTH_SERVICE_UNAVAILABLE',
            message: 'Auth service temporarily unavailable',
            details: [{ field: 'token' }],
          },
        },
        503
      ),
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 503);
      assert.equal(err.code, 'AUTH_SERVICE_UNAVAILABLE');
      assert.equal(err.message, 'Auth service temporarily unavailable');
      assert.deepEqual(err.details, [{ field: 'token' }]);
      return true;
    }
  );
});

test('handles HTML 502 responses cleanly', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () =>
      new Response('<html><body>Bad Gateway</body></html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 502);
      assert.equal(err.code, 'HTTP_ERROR');
      assert.equal(err.message, 'Request failed with status 502.');
      return true;
    }
  );
});

test('throws INVALID_RESPONSE for malformed JSON on 200', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () => new Response('{not-json', { status: 200 }),
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'INVALID_RESPONSE');
      assert.equal(err.status, 200);
      return true;
    }
  );
});

test('times out with TIMEOUT ApiError when fetch respects AbortSignal', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    timeoutMs: 25,
    fetchImpl: (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      }),
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'TIMEOUT');
      assert.equal(err.status, 0);
      return true;
    }
  );
});

test('wraps network failures as NETWORK_ERROR', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () => {
      throw new TypeError('Network request failed');
    },
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'NETWORK_ERROR');
      assert.equal(err.status, 0);
      return true;
    }
  );
});

test('fails protected request locally when no token is available', async () => {
  let called = false;
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => null,
    fetchImpl: async () => {
      called = true;
      return jsonResponse({ data: {} });
    },
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'UNAUTHORIZED');
      assert.equal(err.status, 401);
      return true;
    }
  );
  assert.equal(called, false);
});

test('rejects absolute or protocol-relative paths', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => 'tok-123',
    fetchImpl: async () => jsonResponse({ data: {} }),
  });

  await assert.rejects(() => client.get('https://evil.example/steal'), (err) => err.code === 'INVALID_PATH');
  await assert.rejects(() => client.get('//evil.example/steal'), (err) => err.code === 'INVALID_PATH');
});

test('normalizes rejected getAccessToken errors as AUTH_TOKEN_ERROR with status 0', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    getAccessToken: async () => {
      throw new Error('SecureStore read failed');
    },
    fetchImpl: async () => jsonResponse({ data: {} }),
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'AUTH_TOKEN_ERROR');
      assert.equal(err.status, 0);
      assert.equal(err.message, 'SecureStore read failed');
      return true;
    }
  );
});

test('times out with TIMEOUT when getAccessToken stalls past deadline', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.com/api/v1',
    timeoutMs: 25,
    getAccessToken: () => new Promise(() => {}),
    fetchImpl: async () => jsonResponse({ data: {} }),
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'TIMEOUT');
      assert.equal(err.status, 0);
      return true;
    }
  );
});
