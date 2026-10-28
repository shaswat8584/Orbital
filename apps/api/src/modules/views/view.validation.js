import { z } from 'zod';
import { VIEW_SCOPES, VIEW_VISIBILITIES } from './view.model.js';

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
  if (sort && !ALLOWED_SORTS.includes(sort)) {
    const error = new Error(`Sort field '${sort}' is not allowed`);
    error.statusCode = 400;
    error.code = 'INVALID_SORT';
    throw error;
  }
}

export const createSavedViewSchema = z.object({
  name: z.string().trim().min(1, 'View name is required').max(100),
  scope: z.enum(VIEW_SCOPES).optional().default('issues'),
  filters: z.record(z.any()).optional().default({}),
  sort: z.string().optional().default('-updatedAt'),
  visibleColumns: z.array(z.string()).optional().default([]),
  visibility: z.enum(VIEW_VISIBILITIES).optional().default('private'),
});

export const updateSavedViewSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  filters: z.record(z.any()).optional(),
  sort: z.string().optional(),
  visibleColumns: z.array(z.string()).optional(),
  visibility: z.enum(VIEW_VISIBILITIES).optional(),
});
