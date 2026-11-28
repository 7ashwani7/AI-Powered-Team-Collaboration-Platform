import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createWorkspaceSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(100),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
      .max(64)
      .optional(),
    description: z.string().trim().max(1000).optional().default(''),
    timezone: z.string().trim().max(64).optional().default('UTC'),
  }),
};

export const switchWorkspaceSchema = {
  params: z.object({
    workspaceId: z.string().regex(objectIdRegex, 'Invalid workspace ID'),
  }),
};

export const updateWorkspaceSettingsSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(1000).optional(),
      settings: z
        .object({
          timezone: z.string().trim().max(64).optional(),
          allowMemberTeamCreation: z.boolean().optional(),
          allowLeadRepoLinking: z.boolean().optional(),
          aiEnabled: z.boolean().optional(),
          overloadTaskThreshold: z.coerce.number().int().min(1).max(100).optional(),
          inactiveProjectDays: z.coerce.number().int().min(3).max(180).optional(),
        })
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one field to update',
    }),
};

export const updateWorkspaceMemberSchema = {
  params: z.object({
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
  body: z
    .object({
      role: z.enum(['owner', 'admin', 'member', 'guest']).optional(),
      status: z.enum(['active', 'suspended']).optional(),
    })
    .refine((data) => data.role !== undefined || data.status !== undefined, {
      message: 'Role or status must be provided',
    }),
};

export const userIdParamSchema = {
  params: z.object({
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
};

export const createInvitationSchema = {
  body: z.object({
    email: z.string().trim().email('Valid email address is required'),
    role: z.enum(['admin', 'member', 'guest']).default('member'),
    teamIds: z.array(z.string().regex(objectIdRegex)).max(25).optional().default([]),
  }),
};

export const invitationIdParamSchema = {
  params: z.object({
    invitationId: z.string().regex(objectIdRegex, 'Invalid invitation ID'),
  }),
};

export const acceptInvitationSchema = {
  body: z.object({
    token: z.string().trim().min(10, 'Invitation token is required'),
  }),
};
