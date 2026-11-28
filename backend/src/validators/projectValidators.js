import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const projectKeyRegex = /^[A-Z][A-Z0-9]{1,9}$/;

function validateDateOrder(data, ctx) {
  if (data.startDate && data.dueDate) {
    const start = new Date(data.startDate);
    const due = new Date(data.dueDate);
    if (due < start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Due date cannot be earlier than start date',
      });
    }
  }
}

export const projectIdParamSchema = {
  params: z.object({
    projectId: z.string().regex(objectIdRegex, 'Invalid project ID'),
  }),
};

export const createProjectSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(140),
      key: z
        .string()
        .trim()
        .toUpperCase()
        .regex(projectKeyRegex, 'Key must be 2-10 uppercase alphanumeric chars starting with a letter'),
      description: z.string().trim().max(5000).optional().default(''),
      status: z
        .enum(['planning', 'active', 'at_risk', 'on_hold', 'completed'])
        .optional()
        .default('planning'),
      priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
      visibility: z.enum(['workspace', 'team', 'private']).optional().default('team'),
      assignedTeams: z.array(z.string().regex(objectIdRegex)).max(50).optional().default([]),
      explicitMembers: z.array(z.string().regex(objectIdRegex)).max(200).optional().default([]),
      startDate: z.string().datetime().nullable().optional(),
      dueDate: z.string().datetime().nullable().optional(),
    })
    .superRefine(validateDateOrder),
};

export const updateProjectSchema = {
  params: projectIdParamSchema.params,
  body: z
    .object({
      name: z.string().trim().min(2).max(140).optional(),
      description: z.string().trim().max(5000).optional(),
      status: z.enum(['planning', 'active', 'at_risk', 'on_hold', 'completed']).optional(),
      priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
      visibility: z.enum(['workspace', 'team', 'private']).optional(),
      assignedTeams: z.array(z.string().regex(objectIdRegex)).max(50).optional(),
      explicitMembers: z.array(z.string().regex(objectIdRegex)).max(200).optional(),
      startDate: z.string().datetime().nullable().optional(),
      dueDate: z.string().datetime().nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one project field to update',
    })
    .superRefine(validateDateOrder),
};

export const assignTeamsSchema = {
  params: projectIdParamSchema.params,
  body: z.object({
    assignedTeams: z.array(z.string().regex(objectIdRegex)).max(50),
  }),
};
