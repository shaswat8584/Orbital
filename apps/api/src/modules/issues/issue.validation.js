import { z } from 'zod';
import { PRIORITY_VALUES } from './issue.model.js';
import { STATUS_CATEGORIES } from '../teams/team.model.js';

export const createIssueSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(250),
  description: z.string().trim().optional().default(''),
  status: z.string().trim().optional(),
  priority: z.enum(PRIORITY_VALUES).optional().default('none'),
  assigneeId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid assignee user ID')
    .nullable()
    .optional(),
  projectId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid project ID')
    .nullable()
    .optional(),
  labelIds: z
    .array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid label ID'))
    .optional()
    .default([]),
  dueDate: z.string().datetime().nullable().optional(),
});

export const updateIssueSchema = z.object({
  title: z.string().trim().min(1).max(250).optional(),
  description: z.string().trim().optional(),
  status: z.string().trim().optional(),
  priority: z.enum(PRIORITY_VALUES).optional(),
  assigneeId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid assignee user ID')
    .nullable()
    .optional(),
  projectId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid project ID')
    .nullable()
    .optional(),
  labelIds: z
    .array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid label ID'))
    .optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

export const listIssuesQuerySchema = z.object({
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
