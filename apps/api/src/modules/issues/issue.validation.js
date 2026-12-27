import { z } from 'zod';

export const PRIORITY_VALUES = ['none', 'urgent', 'high', 'medium', 'low'];
export const STATUS_CATEGORIES = ['backlog', 'unstarted', 'started', 'completed', 'canceled'];

export const createIssueSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(250),
  description: z.string().trim().optional().default(''),
  status: z.string().trim().optional(),
  priority: z.enum(PRIORITY_VALUES).optional().default('none'),
  assigneeId: z.string().trim().min(1).nullable().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  labelIds: z.array(z.string().trim().min(1)).optional().default([]),
  dueDate: z.string().datetime().nullable().optional(),
  githubRepo: z.string().trim().min(1).optional(),
  syncToGithub: z.boolean().optional(),
});

export const updateIssueSchema = z.object({
  title: z.string().trim().min(1).max(250).optional(),
  description: z.string().trim().optional(),
  status: z.string().trim().optional(),
  priority: z.enum(PRIORITY_VALUES).optional(),
  assigneeId: z.string().trim().min(1).nullable().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  labelIds: z.array(z.string().trim().min(1)).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  githubRepo: z.string().trim().min(1).optional(),
  syncToGithub: z.boolean().optional(),
});

export const listIssuesQuerySchema = z.object({
  teamId: z.string().uuid('teamId must be a UUID').optional(),
  status: z.string().optional(),
  statusCategory: z.enum(STATUS_CATEGORIES).optional(),
  priority: z.enum(PRIORITY_VALUES).optional(),
  assigneeId: z.string().optional(),
  labelId: z.string().optional(),
  projectId: z.string().optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sort: z.enum(['createdAt', '-createdAt', 'updatedAt', '-updatedAt', 'priority', '-priority']).default('-updatedAt'),
});
