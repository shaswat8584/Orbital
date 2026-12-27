import { Buffer } from 'node:buffer';
import {
  connectVerifiedGithubSchema,
  importGithubIssuesSchema,
  linkGithubProfileSchema,
  pushIssueToGithubSchema,
  updateGithubConfigSchema,
} from './github.validation.js';
import { redactIssueLinks } from './github.visibility.js';
import * as githubService from './github.service.js';
import { hashBrowserKey, verifyGithubSignature } from './github.utils.js';
import { env } from '../../../config/env.js';

export async function linkProfile(req, res, next) {
  try {
    const identity = req.supabaseUser?.identities?.find((item) => item.provider === 'github');
    const details = identity?.identity_data || {};
    const verifiedUsername = details.user_name || details.preferred_username;
    if (!identity || !verifiedUsername) {
      return res.status(403).json({
        error: {
          code: 'GITHUB_VERIFICATION_REQUIRED',
          message: 'Verify your GitHub account via OAuth before linking it.',
          details: [],
        },
      });
    }

    const parsed = linkGithubProfileSchema.safeParse({
      githubId: String(details.provider_id || identity.id),
      githubUsername: verifiedUsername,
      githubAvatar: details.avatar_url || null,
    });
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid GitHub profile payload',
          details: parsed.error.issues,
        },
      });
    }

    const user = await githubService.linkGithubProfile({
      userId: req.user.id,
      ...parsed.data,
    });
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function unlinkProfile(req, res, next) {
  try {
    const user = await githubService.unlinkGithubProfile(req.user.id);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function getWorkspaceConfig(req, res, next) {
  try {
    const result = await githubService.getWorkspaceGithubIntegration(
      req.params.workspaceId, req.user.id
    );
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export function connectWorkspace(req, res) {
  res.status(403).json({
    error: { code: 'GITHUB_VERIFICATION_REQUIRED', message: 'Use Connect GitHub to verify your account.' },
  });
}

export async function updateWorkspaceConfig(req, res, next) {
  try {
    const parsed = updateGithubConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid GitHub configuration update',
          details: parsed.error.issues,
        },
      });
    }

    const integration = await githubService.updateWorkspaceGithub({
      workspaceId: req.params.workspaceId,
      ...parsed.data,
      actorId: req.user.id,
    });
    res.json({ data: { integration } });
  } catch (err) {
    next(err);
  }
}

export async function disconnectWorkspace(req, res, next) {
  try {
    const installationId = req.query?.installationId
      ? String(req.query.installationId).trim()
      : undefined;
    await githubService.disconnectWorkspaceGithub(
      req.params.workspaceId,
      installationId, req.user.id
    );
    res.json({ data: { message: 'GitHub integration disconnected' } });
  } catch (err) {
    next(err);
  }
}

export async function importIssues(req, res, next) {
  try {
    const parsed = importGithubIssuesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid import request',
          details: parsed.error.issues,
        },
      });
    }

    const result = await githubService.importGithubIssues({
      workspaceId: req.params.workspaceId,
      actorId: req.user.id,
      ...parsed.data,
    });
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function listIssueLinks(req, res, next) {
  try {
    const links = await githubService.listIssueLinks({
      issueId: req.params.issueId,
      workspaceId: req.membership.workspaceId,
      userId: req.user.id,
    });
    res.json({ data: { links } });
  } catch (err) {
    next(err);
  }
}

async function visibleLink(req, link) {
  const [visible] = await redactIssueLinks({
    workspaceId: req.membership.workspaceId, userId: req.user.id, links: [link],
  });
  return visible;
}

export async function pushIssueLink(req, res, next) {
  try {
    const parsed = pushIssueToGithubSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid repository name',
          details: parsed.error.issues,
        },
      });
    }

    const link = await githubService.pushIssueToGithub({
      issueId: req.params.issueId,
      workspaceId: req.membership.workspaceId,
      repoFullName: parsed.data.repoFullName,
      actorId: req.user.id,
      actorRole: req.membership.role,
    });
    res.status(201).json({ data: { link: await visibleLink(req, link) } });
  } catch (err) {
    next(err);
  }
}

export async function retryIssueLink(req, res, next) {
  try {
    const link = await githubService.retryIssueGithubSync({
      issueId: req.params.issueId,
      workspaceId: req.membership.workspaceId,
      actorId: req.user.id,
      actorRole: req.membership.role,
    });
    res.json({ data: { link: await visibleLink(req, link) } });
  } catch (err) {
    next(err);
  }
}

export async function webhook(req, res, next) {
  try {
    const secret = process.env.GITHUB_WEBHOOK_SECRET;
    const signature = req.headers['x-hub-signature-256'];
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}), 'utf8');

    if (!verifyGithubSignature(rawBody, signature, secret)) {
      return res.status(401).json({
        error: {
          code: 'INVALID_SIGNATURE',
          message: 'Invalid GitHub webhook signature',
          details: [],
        },
      });
    }

    const event = req.headers['x-github-event'];
    const result = await githubService.handleGithubWebhook({
      event,
      payload: req.body,
    });

    res.status(200).json({ data: result });
  } catch (err) {
    next(err);
  }
}

// Use the configured address. The Host header is chosen by whoever sends the request.
function githubCallbackUrl(req) {
  const base = env.API_PUBLIC_URL || env.RENDER_EXTERNAL_URL || `${req.protocol}://${req.get('host')}`;
  return `${base.replace(/\/+$/, '')}/api/v1/integrations/github/callback`;
}

function browserKeyHash(req) {
  const hash = hashBrowserKey(req.get('X-Github-Browser-Key'));
  if (hash) return hash;
  throw Object.assign(new Error('Reload the page and connect GitHub again.'), {
    statusCode: 400, code: 'BROWSER_KEY_REQUIRED',
  });
}

export async function getInstallUrl(req, res, next) {
  try {
    const result = await githubService.buildGithubInstallUrl({
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
      browserKeyHash: browserKeyHash(req),
    });
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function getOAuthPickerUrl(req, res, next) {
  try {
    const result = await githubService.buildGithubOAuthPickerUrl({
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
      browserKeyHash: browserKeyHash(req),
      callbackUrl: githubCallbackUrl(req),
    });
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function listAvailableInstallations(req, res, next) {
  try {
    const result = await githubService.getVerifiedPickerInstallations({
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
      browserKeyHash: browserKeyHash(req),
      picker: req.get('X-Github-Picker'),
    });
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function connectVerified(req, res, next) {
  try {
    const parsed = connectVerifiedGithubSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid verified installation payload',
          details: parsed.error.issues,
        },
      });
    }

    const integration = await githubService.connectVerifiedInstallation({
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
      browserKeyHash: browserKeyHash(req),
      ...parsed.data,
    });
    res.status(201).json({ data: { integration } });
  } catch (err) {
    next(err);
  }
}

export async function installCallback(req, res, next) {
  try {
    const { redirectUrl } = await githubService.handleGithubInstallCallback({
      installationId: req.query?.installation_id,
      code: req.query?.code,
      state: req.query?.state,
      setupAction: req.query?.setup_action,
      oauthError: req.query?.error,
      callbackUrl: githubCallbackUrl(req),
    });
    res.redirect(302, redirectUrl);
  } catch (err) {
    next(err);
  }
}

export async function listRepos(req, res, next) {
  try {
    const result = await githubService.listWorkspaceGithubRepos(
      req.params.workspaceId, req.user.id
    );
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}
