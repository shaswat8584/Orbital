import { z } from 'zod';

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const createLabelSchema = z.object({
  name: z.string().trim().min(1, 'Label name is required').max(50, 'Label name cannot exceed 50 characters'),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'Color must be a valid hex color code (e.g. #8B7CFF)')
    .optional()
    .default('#8B7CFF'),
  teamId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid team ID')
    .nullable()
    .optional(),
});

export const updateLabelSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'Color must be a valid hex color code (e.g. #8B7CFF)')
    .optional(),
});
