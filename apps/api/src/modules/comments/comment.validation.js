import { z } from 'zod';

export const createCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment body cannot be empty')
    .max(5000, 'Comment body cannot exceed 5000 characters'),
});

export const updateCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment body cannot be empty')
    .max(5000, 'Comment body cannot exceed 5000 characters'),
});
