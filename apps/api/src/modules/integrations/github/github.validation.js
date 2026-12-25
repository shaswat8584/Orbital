import { z } from 'zod';

export const repoMappingSchema = z.object({
  teamId: z.string().uuid(),
  syncMode: z.enum(['two_way', 'inbound', 'off']).default('two_way'),
  statusLabels: z.boolean().default(true),
});

export const githubSettingsSchema = z.object({
  publishPermission: z.enum(['admins', 'all_members']).default('admins'),
  publishDefault: z.enum(['opt_in', 'opt_out']).default('opt_in'),
  deleteBehavior: z.enum(['unlink', 'close_not_planned']).default('unlink'),
});

export const linkGithubProfileSchema = z.object({
  githubId: z.string().trim().min(1, 'GitHub ID is required').optional(),
  githubUsername: z.string().trim().min(1, 'GitHub username is required'),
  githubAvatar: z.string().url().nullable().optional(),
});

export const connectGithubSchema = z.object({
  installationId: z.string().trim().min(1, 'Installation ID is required'),
  accountLogin: z.string().trim().min(1, 'Account login is required'),
  defaultTeamId: z.string().uuid().nullable().optional(),
  repoMappings: z.record(z.string().min(3), repoMappingSchema).optional(),
  settings: githubSettingsSchema.partial().optional(),
});

export const updateGithubConfigSchema = z.object({
  installationId: z.string().trim().min(1).optional(),
  defaultTeamId: z.string().uuid().nullable().optional(),
  repoMappings: z.record(z.string().min(3), repoMappingSchema).optional(),
  repoMappingPatch: z
    .object({
      repoFullName: z.string().min(3),
      mapping: repoMappingSchema.nullable(),
    })
    .optional(),
  settings: githubSettingsSchema.partial().optional(),
});

export const importGithubIssuesSchema = z.object({
  repoFullName: z.string().trim().regex(/^[^/\s]+\/[^/\s]+$/, 'Expected owner/repo format'),
  teamId: z.string().uuid().optional(),
  includeClosed: z.boolean().optional().default(false),
});

export const pushIssueToGithubSchema = z.object({
  repoFullName: z.string().trim().regex(/^[^/\s]+\/[^/\s]+$/, 'Expected owner/repo format'),
});

export const connectVerifiedGithubSchema = z.object({
  picker: z.string().trim().min(1, 'Picker token is required'),
  installationId: z.string().trim().min(1, 'Installation ID is required'),
});
