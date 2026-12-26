import { z } from 'zod';

export const STATUS_CATEGORIES = ['backlog', 'unstarted', 'started', 'completed', 'canceled'];

export const createTeamSchema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(80),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,5}$/, 'Team key must be 2-6 uppercase letters/numbers starting with a letter'),
  description: z.string().trim().max(500).optional().default(''),
});

export const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).optional(),
});

export const addTeamMemberSchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required'),
  role: z.enum(['member', 'lead', 'admin']).default('member'),
});

export const statusItemSchema = z.object({
  id: z.string().trim().min(1).optional(),
  _id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1, 'Status name is required').max(50),
  category: z.enum(STATUS_CATEGORIES),
  position: z.number().int().min(0),
});

export const updateStatusesSchema = z.object({
  statuses: z
    .array(statusItemSchema)
    .min(1, 'A team must have at least one workflow status')
    .refine(
      (statuses) => new Set(statuses.map((s) => s.name.toLowerCase())).size === statuses.length,
      { message: 'Choose a different name for each workflow status.' }
    )
    .refine(
      (statuses) => {
        // Ensure all 5 status categories are represented
        const presentCategories = new Set(statuses.map((s) => s.category));
        return STATUS_CATEGORIES.every((cat) => presentCategories.has(cat));
      },
      {
        message: `Statuses must cover all standard categories: ${STATUS_CATEGORIES.join(', ')}`,
      }
    ),
});
