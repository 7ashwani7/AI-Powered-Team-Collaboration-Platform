import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createTeamSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(100),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{2,16}$/, 'Team code must be 2-16 uppercase characters (A-Z, 0-9, _, -)'),
    description: z.string().trim().max(1000).optional().default(''),
    department: z.string().trim().max(80).optional().default(''),
  }),
};

export const teamIdParamSchema = {
  params: z.object({
    teamId: z.string().regex(objectIdRegex, 'Invalid team ID'),
  }),
};

export const updateTeamSchema = {
  params: z.object({
    teamId: z.string().regex(objectIdRegex, 'Invalid team ID'),
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(1000).optional(),
      department: z.string().trim().max(80).optional(),
      isArchived: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export const addTeamMemberSchema = {
  params: z.object({
    teamId: z.string().regex(objectIdRegex, 'Invalid team ID'),
  }),
  body: z.object({
    userId: z.string().regex(objectIdRegex, 'Valid workspace user ID is required'),
    role: z.enum(['team_lead', 'team_member', 'team_observer']).default('team_member'),
  }),
};

export const updateTeamMemberRoleSchema = {
  params: z.object({
    teamId: z.string().regex(objectIdRegex, 'Invalid team ID'),
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
  body: z.object({
    role: z.enum(['team_lead', 'team_member', 'team_observer']),
  }),
};

export const removeTeamMemberSchema = {
  params: z.object({
    teamId: z.string().regex(objectIdRegex, 'Invalid team ID'),
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
};
