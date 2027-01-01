import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters long').max(100),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  avatarUrl: z
    .string()
    .url()
    .refine(
      (url) => !url || /^https?:\/\//i.test(url),
      'Avatar URL must use http:// or https:// protocol'
    )
    .nullable()
    .optional(),
  preferences: z
    .object({
      theme: z.enum(['dark', 'light', 'system', 'sky-light', 'sky-dark', 'ink-light', 'ink-dark', 'sketch-lime', 'sketch-citrus', 'lagoon-dark', 'comic', 'retro']).optional(),
    })
    .optional(),
});

export const deleteAccountSchema = z.object({
  email: z.string().trim().min(1, 'Type the email address of this account to confirm.'),
});
