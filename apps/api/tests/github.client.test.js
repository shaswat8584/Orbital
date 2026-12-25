import crypto from 'crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listInstallationRepositories } from '../src/modules/integrations/github/github.client.js';

const { privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

describe('github.client — listInstallationRepositories', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.GITHUB_APP_ID = '12345';
    process.env.GITHUB_PRIVATE_KEY = privateKey;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('paginates across pages and sorts repositories case-insensitively', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/access_tokens')) {
        return {
          ok: true,
          status: 201,
          json: async () => ({ token: 'ghs_test_token' }),
        };
      }
      if (url.includes('page=1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_count: 3,
            repositories: [
              { full_name: 'zeta/api', name: 'api', private: true, default_branch: 'main' },
              { full_name: 'Acme/web', name: 'web', private: false, default_branch: 'develop' },
            ],
          }),
        };
      }
      if (url.includes('page=2')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_count: 3,
            repositories: [
              { full_name: 'beta/core', name: 'core', private: false },
            ],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ total_count: 3, repositories: [] }),
      };
    });
    globalThis.fetch = fetchMock;

    const repos = await listInstallationRepositories('999', { perPage: 2, maxPages: 5 });

    expect(repos).toEqual([
      { fullName: 'Acme/web', name: 'web', private: false, defaultBranch: 'develop' },
      { fullName: 'beta/core', name: 'core', private: false, defaultBranch: 'main' },
      { fullName: 'zeta/api', name: 'api', private: true, defaultBranch: 'main' },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3); // token + page 1 + page 2
  });

  it('throws GITHUB_API_ERROR on non-2xx responses', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (url.includes('/access_tokens')) {
        return {
          ok: true,
          status: 201,
          json: async () => ({ token: 'ghs_test_token' }),
        };
      }
      return {
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        text: async () => 'upstream failed',
      };
    });

    await expect(listInstallationRepositories('999')).rejects.toMatchObject({
      code: 'GITHUB_API_ERROR',
      statusCode: 502,
      message: expect.stringContaining('upstream failed'),
    });
  });
});
