import { Buffer } from 'node:buffer';
import crypto from 'crypto';
import { mapOrbitalCategoryToGithub } from './github.utils.js';

function getAppConfig() {
  return {
    appId: process.env.GITHUB_APP_ID || '',
    privateKey: (process.env.GITHUB_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    webhookSecret: process.env.GITHUB_WEBHOOK_SECRET || '',
    appSlug: process.env.GITHUB_APP_SLUG || '',
  };
}

export function isGithubAppConfigured() {
  const { appId, privateKey } = getAppConfig();
  return Boolean(appId && privateKey);
}

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function createGithubAppJwt() {
  const { appId, privateKey } = getAppConfig();
  if (!appId || !privateKey) {
    const err = new Error('GitHub App credentials are not configured');
    err.statusCode = 503;
    err.code = 'GITHUB_NOT_CONFIGURED';
    throw err;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(
    JSON.stringify({
      iat: now - 60,
      exp: now + 9 * 60,
      iss: appId,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = signer
    .sign(privateKey, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signingInput}.${signature}`;
}

async function githubFetch(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: options.signal || globalThis.AbortSignal?.timeout(10000),
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const err = new Error(`GitHub API error (${response.status}): ${text || response.statusText}`);
    // A GitHub 401/403 is not an Orbital 401/403. Keep the original status separate.
    err.githubStatus = response.status;
    err.statusCode = 502;
    err.code = 'GITHUB_API_ERROR';
    throw err;
  }

  if (response.status === 204) return null;
  return response.json();
}

export async function getInstallationAccessToken(installationId) {
  const jwt = createGithubAppJwt();
  const data = await githubFetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    }
  );
  return data.token;
}

export async function createGithubIssue({ installationId, repoFullName, title, body = '', labels = [] }) {
  const token = await getInstallationAccessToken(installationId);
  return githubFetch(`https://api.github.com/repos/${repoFullName}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title, body, labels }),
  });
}

const managedLabels = new Set(['backlog', 'unstarted', 'started', 'completed', 'canceled']
  .map((category) => mapOrbitalCategoryToGithub(category).label));

export async function updateGithubIssue({ installationId, repoFullName, issueNumber, patch = {}, statusLabel }) {
  const token = await getInstallationAccessToken(installationId);
  const url = `https://api.github.com/repos/${repoFullName}/issues/${issueNumber}`;
  const headers = { Authorization: `Bearer ${token}` };
  const issue = await githubFetch(url, { method: 'PATCH', headers, body: JSON.stringify(patch) });
  if (!statusLabel) return issue;

  // PATCH labels replaces the entire set, including labels added by other users.
  const labels = (issue.labels || []).map((item) => typeof item === 'string' ? item : item.name);
  if (!labels.some((name) => name.toLowerCase() === statusLabel)) {
    await githubFetch(`${url}/labels`, {
      method: 'POST', headers, body: JSON.stringify({ labels: [statusLabel] }),
    });
  }
  for (const name of labels) {
    if (managedLabels.has(name.toLowerCase()) && name.toLowerCase() !== statusLabel) {
      try {
        await githubFetch(`${url}/labels/${encodeURIComponent(name)}`, { method: 'DELETE', headers });
      } catch (err) {
        if (err?.githubStatus !== 404) throw err;
      }
    }
  }
  return issue;
}

export async function createGithubComment({ installationId, repoFullName, issueNumber, body }) {
  const token = await getInstallationAccessToken(installationId);
  return githubFetch(
    `https://api.github.com/repos/${repoFullName}/issues/${issueNumber}/comments`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ body }),
    }
  );
}

export async function updateGithubComment({ installationId, repoFullName, commentId, body }) {
  const token = await getInstallationAccessToken(installationId);
  return githubFetch(`https://api.github.com/repos/${repoFullName}/issues/comments/${commentId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ body }),
  });
}

export async function deleteGithubComment({ installationId, repoFullName, commentId }) {
  const token = await getInstallationAccessToken(installationId);
  try {
    await githubFetch(`https://api.github.com/repos/${repoFullName}/issues/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (err) {
    if (err?.githubStatus !== 404) throw err; // Already gone.
  }
}

export async function listGithubIssues({
  installationId,
  repoFullName,
  state = 'open',
}) {
  const token = await getInstallationAccessToken(installationId);
  const issues = [];
  const perPage = 100;
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({ state, per_page: String(perPage), page: String(page) });
    const batch = await githubFetch(`https://api.github.com/repos/${repoFullName}/issues?${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    issues.push(...batch);
    if (batch.length < perPage) return issues;
  }
}

export async function getGithubInstallation(installationId) {
  const jwt = createGithubAppJwt();
  return githubFetch(`https://api.github.com/app/installations/${installationId}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${jwt}` },
  });
}

// Asks GitHub whether a person still owns the account, or still administers the organization.
// Needs the organization permission Members: read, which connecting an organization already requires.
export async function checkInstallationOwner({ installationId, githubUserId }) {
  try {
    const { account } = await getGithubInstallation(installationId);
    const accountLogin = account.login;
    if (account.type !== 'Organization') {
      return { status: String(account.id) === githubUserId ? 'verified' : 'revoked', accountLogin };
    }
    const headers = { Authorization: `Bearer ${await getInstallationAccessToken(installationId)}` };
    // Look the person up by ID, because a username can be renamed and taken by someone else.
    const user = await githubFetch(`https://api.github.com/user/${encodeURIComponent(githubUserId)}`, {
      method: 'GET', headers,
    });
    const membership = await githubFetch(
      `https://api.github.com/orgs/${encodeURIComponent(accountLogin)}/memberships/${encodeURIComponent(user.login)}`,
      { method: 'GET', headers }
    );
    const isAdmin = membership?.state === 'active' && membership?.role === 'admin';
    return { status: isAdmin ? 'verified' : 'revoked', accountLogin };
  } catch (err) {
    // 404 means the installation, the person or the membership is gone. Anything else is no answer.
    if (err?.githubStatus === 404) return { status: 'revoked' };
    console.warn('Could not confirm GitHub account access:', err.message);
    return { status: 'unknown' };
  }
}

async function listGithubPages(path, field, headers, perPage = 100) {
  const items = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({ per_page: String(perPage), page: String(page) });
    const data = await githubFetch('https://api.github.com/' + path + '?' + query, { method: 'GET', headers });
    const batch = data?.[field];
    if (!Array.isArray(batch) || !batch.length) break;
    items.push(...batch);
    if (typeof data.total_count === 'number' ? items.length >= data.total_count : batch.length < perPage) break;
  }
  return items;
}

export async function listInstallationRepositories(installationId, { perPage = 100 } = {}) {
  const token = await getInstallationAccessToken(installationId);
  const repositories = await listGithubPages('installation/repositories', 'repositories', {
    Authorization: 'Bearer ' + token,
  }, perPage);

  return repositories
    .map((r) => ({
      fullName: r.full_name,
      name: r.name,
      private: Boolean(r.private),
      defaultBranch: r.default_branch || 'main',
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' }));
}

export async function exchangeGithubOAuthCode({ code, redirectUri }) {
  const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    const err = new Error('GitHub OAuth credentials are not configured');
    err.statusCode = 503;
    err.code = 'GITHUB_NOT_CONFIGURED';
    throw err;
  }

  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    signal: globalThis.AbortSignal?.timeout(10000),
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      ...(redirectUri ? { redirect_uri: redirectUri } : {}),
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.access_token) {
    const err = new Error(data?.error_description || data?.error || 'GitHub OAuth exchange failed');
    err.statusCode = response.ok ? 401 : response.status;
    err.code = data?.error === 'redirect_uri_mismatch' ? 'GITHUB_REDIRECT_MISMATCH' : 'GITHUB_API_ERROR';
    throw err;
  }
  return data.access_token;
}

export async function listUserInstallations(userAccessToken) {
  const headers = { Authorization: `Bearer ${userAccessToken}` };
  const [userData, list] = await Promise.all([
    githubFetch('https://api.github.com/user', { method: 'GET', headers }),
    listGithubPages('user/installations', 'installations', headers),
  ]);

  const currentLogin = String(userData?.login || '').toLowerCase();
  const candidates = list.filter((inst) => inst?.id && inst?.account?.login);

  const checks = await Promise.all(
    candidates.map(async (inst) => {
      const login = inst.account.login;
      const type = inst.account.type || 'User';
      if (type !== 'Organization') {
        return currentLogin && login.toLowerCase() === currentLogin ? inst : null;
      }
      try {
        const membership = await githubFetch(
          `https://api.github.com/user/memberships/orgs/${encodeURIComponent(login)}`,
          { method: 'GET', headers }
        );
        return membership?.state === 'active' && membership?.role === 'admin' ? inst : null;
      } catch {
        return null;
      }
    })
  );

  return checks
    .filter(Boolean)
    .map((inst) => ({
      installationId: String(inst.id),
      accountLogin: inst.account.login,
      accountType: inst.account.type || 'User',
      avatarUrl: inst.account.avatar_url || null,
      ownerGithubId: userData?.id ? String(userData.id) : null,
    }))
    .sort((a, b) => a.accountLogin.localeCompare(b.accountLogin, undefined, { sensitivity: 'base' }));
}
