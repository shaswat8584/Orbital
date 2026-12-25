import { Buffer } from 'node:buffer';
import {
  connectGithubSchema,
  importGithubIssuesSchema,
  linkGithubProfileSchema,
  pushIssueToGithubSchema,
  updateGithubConfigSchema,
} from './github.validation.js';
import * as githubService from './github.service.js';
import { verifyGithubSignature } from './github.utils.js';

export async function linkProfile(req, res, next) {
  try {
    const parsed = linkGithubProfileSchema.safeParse(req.body);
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
      req.params.workspaceId
    );
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function connectWorkspace(req, res, next) {
  try {
    const parsed = connectGithubSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid GitHub installation payload',
          details: parsed.error.issues,
        },
      });
    }

    const integration = await githubService.connectWorkspaceGithub({
      workspaceId: req.params.workspaceId,
      ...parsed.data,
    });
    res.status(201).json({ data: { integration } });
  } catch (err) {
    next(err);
  }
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
      installationId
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
    });
    res.json({ data: { links } });
  } catch (err) {
    next(err);
  }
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
    res.status(201).json({ data: { link } });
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
    res.json({ data: { link } });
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

export async function getInstallUrl(req, res, next) {
  try {
    const result = await githubService.buildGithubInstallUrl({
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
    });
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function installCallback(req, res, next) {
  try {
    const { redirectUrl } = await githubService.handleGithubInstallCallback({
      installationId: req.query?.installation_id,
      state: req.query?.state,
      setupAction: req.query?.setup_action,
    });
    res.redirect(302, redirectUrl);
  } catch (err) {
    next(err);
  }
}

export async function listRepos(req, res, next) {
  try {
    const result = await githubService.listWorkspaceGithubRepos(
      req.params.workspaceId
    );
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}
