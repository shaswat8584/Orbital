import { z } from 'zod';

export const filterValueSchema = z.union([
  z.string().trim().max(200),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const createSavedViewSchema = z.object({
  name: z.string().trim().min(1, 'View name is required').max(100),
  scope: z.enum(['issues', 'projects']).optional().default('issues'),
  filters: z.record(filterValueSchema).optional().default({}),
  sort: z.string().optional().default('-updatedAt'),
  visibility: z.enum(['private', 'workspace']).optional().default('private'),
});

export const updateSavedViewSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  scope: z.enum(['issues', 'projects']).optional(),
  filters: z.record(filterValueSchema).optional(),
  sort: z.string().optional(),
  visibility: z.enum(['private', 'workspace']).optional(),
});

export const ALLOWED_ISSUE_FILTERS = [
  'status',
  'statusCategory',
  'priority',
  'assigneeId',
  'labelId',
  'projectId',
  'teamId',
  'q',
];

export const ALLOWED_PROJECT_FILTERS = [
  'status',
  'teamId',
  'ownerId',
  'q',
];

export const ALLOWED_SORTS = [
  'createdAt',
  '-createdAt',
  'updatedAt',
  '-updatedAt',
  'priority',
  '-priority',
  'title',
  '-title',
  'name',
  '-name',
];

export function validateFilters(filters = {}, scope = 'issues') {
  const allowedKeys = scope === 'projects' ? ALLOWED_PROJECT_FILTERS : ALLOWED_ISSUE_FILTERS;
  const filterKeys = Object.keys(filters);

  for (const key of filterKeys) {
    if (!allowedKeys.includes(key)) {
      const error = new Error(`Filter field '${key}' is not allowed for scope '${scope}'`);
      error.statusCode = 400;
      error.code = 'INVALID_FILTER';
      throw error;
    }
  }
}

export function validateSort(sort) {
  if (sort !== undefined && sort !== null && !ALLOWED_SORTS.includes(sort)) {
    const error = new Error(`Sort field '${sort}' is not supported`);
    error.statusCode = 400;
    error.code = 'INVALID_SORT';
    throw error;
  }
}
