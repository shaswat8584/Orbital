import { z } from 'zod';

export const RESERVED_SLUGS = new Set([
  'settings',
  'login',
  'register',
  'reset-password',
  'privacy-policy',
  'privacy',
  'delete-account',
  'terms',
  'invite',
  'workspaces',
  'onboarding',
  'api',
  'health',
  'overview',
  'issues',
  'my-issues',
  'projects',
  'teams',
  'members',
  'profile',
]);

const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be alphanumeric with single hyphens')
  .refine((slug) => !RESERVED_SLUGS.has(slug), {
    message: 'This workspace slug is reserved. Choose a different URL.',
  });

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters long').max(80),
  slug: slugField.optional(),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  slug: slugField.optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  role: z.enum(['admin', 'member']).default('member'),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'member']),
});

