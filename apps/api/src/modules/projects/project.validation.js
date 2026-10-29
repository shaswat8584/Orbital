import { z } from "zod";

export const PROJECT_STATUSES = [
  "planned",
  "in_progress",
  "completed",
  "canceled",
];

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(120),
  description: z.string().trim().max(2000).optional().default(""),
  teamId: z.string().trim().min(1, "Team ID is required"),
  status: z.enum(PROJECT_STATUSES).optional().default("planned"),
  ownerId: z.string().trim().min(1).nullable().optional(),
  targetDate: z.string().datetime().nullable().optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  teamId: z.string().trim().min(1).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  ownerId: z.string().trim().min(1).nullable().optional(),
  targetDate: z.string().datetime().nullable().optional(),
});

export const listProjectsQuerySchema = z.object({
  teamId: z.string().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  ownerId: z.string().optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sort: z
    .enum([
      "createdAt",
      "-createdAt",
      "updatedAt",
      "-updatedAt",
      "name",
      "-name",
      "targetDate",
      "-targetDate",
    ])
    .default("-updatedAt"),
});
