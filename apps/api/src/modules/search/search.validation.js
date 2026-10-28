import { z } from 'zod';

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query is required').max(100, 'Search query cannot exceed 100 characters'),
  type: z.enum(['all', 'issues', 'projects']).optional().default('all'),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
