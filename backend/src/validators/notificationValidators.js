import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const notificationIdParamSchema = {
  params: z.object({
    notificationId: z.string().regex(objectIdRegex, 'Invalid notification ID'),
  }),
};

export const updatePreferencesSchema = {
  body: z
    .object({
      inApp: z.boolean().optional(),
      email: z.boolean().optional(),
      taskAssigned: z.boolean().optional(),
      mentions: z.boolean().optional(),
      deadlines: z.boolean().optional(),
      meetings: z.boolean().optional(),
      aiRecommendations: z.boolean().optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: 'Provide at least one preference toggle',
    }),
};
