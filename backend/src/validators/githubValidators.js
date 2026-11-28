import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const linkRepositorySchema = {
  body: z.object({
    projectId: z.string().regex(objectIdRegex, 'Valid projectId is required'),
    repoId: z.string().min(1),
    fullName: z.string().trim().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'Invalid repo fullName'),
    defaultBranch: z.string().trim().optional().default('main'),
  }),
};

export const unlinkRepositorySchema = {
  body: z.object({
    fullName: z.string().trim().min(3),
  }),
};

export const syncRepositorySchema = {
  body: z.object({
    fullName: z.string().trim().min(3),
  }),
};

export const linkTaskActivitySchema = {
  params: z.object({
    activityId: z.string().regex(objectIdRegex, 'Invalid activity ID'),
  }),
  body: z.object({
    taskId: z.string().regex(objectIdRegex, 'Valid taskId is required'),
  }),
};
