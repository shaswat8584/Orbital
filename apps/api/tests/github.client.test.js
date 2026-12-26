import crypto from 'crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listInstallationRepositories,
  listUserInstallations,
  updateGithubIssue,
} from '../src/modules/integrations/github/github.client.js';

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

    const repos = await listInstallationRepositories('999', { perPage: 2 });

    expect(repos).toEqual([
      { fullName: 'Acme/web', name: 'web', private: false, defaultBranch: 'develop' },
      { fullName: 'beta/core', name: 'core', private: false, defaultBranch: 'main' },
      { fullName: 'zeta/api', name: 'api', private: true, defaultBranch: 'main' },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3); // token + page 1 + page 2
  });

  it('loads the sixth repository page and stops at the reported total', async () => {
    globalThis.fetch = vi.fn(async url => {
      if (url.includes('/access_tokens')) return Response.json({ token: 'test' });
      const page = Number(new URL(url).searchParams.get('page'));
      return Response.json({ total_count: 501, repositories: Array.from({ length: page === 6 ? 1 : 100 },
        (_, i) => ({ full_name: 'org/repo-' + ((page - 1) * 100 + i) })) });
    });
    const repos = await listInstallationRepositories('999');
    expect(repos).toHaveLength(501);
    expect(repos.some(repo => repo.fullName === 'org/repo-500')).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(7);
  });

  it('checks account eligibility on later installation pages', async () => {
    globalThis.fetch = vi.fn(async url => {
      if (url.endsWith('/user')) return Response.json({ login: 'me' });
      const page = Number(new URL(url).searchParams.get('page'));
      return Response.json({ total_count: 2, installations: [{ id: page, account: { login: page === 1 ? 'other' : 'me' } }] });
    });
    expect(await listUserInstallations('test')).toMatchObject([{ accountLogin: 'me', installationId: '2' }]);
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

  it('ignores 404 when deleting a concurrently removed status label in updateGithubIssue', async () => {
    globalThis.fetch = vi.fn(async (url, opts) => {
      if (url.includes('/access_tokens')) {
        return Response.json({ token: 'ghs_test_token' });
      }
      if (opts?.method === 'PATCH') {
        return Response.json({ number: 12, labels: [{ name: 'status:todo' }] });
      }
      if (opts?.method === 'POST' && url.endsWith('/labels')) {
        return Response.json([{ name: 'status:in-progress' }]);
      }
      if (opts?.method === 'DELETE' && url.includes('status%3Atodo')) {
        return new Response('Not Found', { status: 404, statusText: 'Not Found' });
      }
      return new Response('{}', { status: 500 });
    });

    await expect(
      updateGithubIssue({
        installationId: '999',
        repoFullName: 'acme/api',
        issueNumber: 12,
        statusLabel: 'status:in-progress',
        patch: { title: 'Updated' },
      })
    ).resolves.toMatchObject({ number: 12 });
  });
});
