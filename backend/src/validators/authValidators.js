import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one digit')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email address is required'),
    password: strongPasswordSchema,
    jobTitle: z.string().trim().max(100).optional().default(''),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Valid email address is required'),
    password: z.string().min(1, 'Password is required'),
  }),
};

export const verifyEmailSchema = {
  body: z.object({
    token: z.string().trim().min(10, 'Verification token is required'),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().trim().email('Valid email address is required'),
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().trim().min(10, 'Reset token is required'),
    newPassword: strongPasswordSchema,
  }),
};

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      jobTitle: z.string().trim().max(100).optional(),
      themePreference: z.enum(['system', 'light', 'dark']).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one profile field must be provided',
    }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: strongPasswordSchema,
  }),
};

export const sessionIdParamSchema = {
  params: z.object({
    sessionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid session identifier'),
  }),
};
