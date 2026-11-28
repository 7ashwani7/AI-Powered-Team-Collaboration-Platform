import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const meetingIdParamSchema = {
  params: z.object({
    meetingId: z.string().regex(objectIdRegex, 'Invalid meeting ID'),
  }),
};

const agendaItemInput = z.object({
  topic: z.string().trim().min(1).max(240),
  durationMinutes: z.coerce.number().int().min(1).max(240).optional().default(10),
  ownerId: z.string().regex(objectIdRegex).nullable().optional(),
  isCompleted: z.boolean().optional().default(false),
});

export const createMeetingSchema = {
  body: z.object({
    title: z.string().trim().min(2, 'Meeting title must be at least 2 characters').max(200),
    description: z.string().trim().max(2000).optional().default(''),
    scheduledAt: z.string().datetime('Valid ISO date/time is required'),
    durationMinutes: z.coerce.number().int().min(5).max(480).default(30),
    meetingUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || /^https?:\/\//i.test(v), 'Meeting URL must start with http:// or https://')
      .optional()
      .default(''),
    projectId: z.string().regex(objectIdRegex).nullable().optional(),
    teamId: z.string().regex(objectIdRegex).nullable().optional(),
    participantIds: z.array(z.string().regex(objectIdRegex)).max(200).optional().default([]),
    agenda: z.array(agendaItemInput).max(50).optional().default([]),
  }),
};

export const updateMeetingSchema = {
  params: meetingIdParamSchema.params,
  body: z
    .object({
      title: z.string().trim().min(2).max(200).optional(),
      description: z.string().trim().max(2000).optional(),
      scheduledAt: z.string().datetime().optional(),
      durationMinutes: z.coerce.number().int().min(5).max(480).optional(),
      meetingUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => !v || /^https?:\/\//i.test(v), 'Meeting URL must start with http:// or https://')
        .optional(),
      status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).optional(),
      projectId: z.string().regex(objectIdRegex).nullable().optional(),
      teamId: z.string().regex(objectIdRegex).nullable().optional(),
      participantIds: z.array(z.string().regex(objectIdRegex)).max(200).optional(),
      agenda: z.array(agendaItemInput).max(50).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one field to update',
    }),
};

export const rsvpSchema = {
  params: meetingIdParamSchema.params,
  body: z
    .object({
      rsvpStatus: z.enum(['invited', 'accepted', 'declined']).optional(),
      attended: z.boolean().optional(),
    })
    .refine((data) => data.rsvpStatus !== undefined || data.attended !== undefined, {
      message: 'Provide rsvpStatus or attended',
    }),
};

export const updateMeetingNotesSchema = {
  params: meetingIdParamSchema.params,
  body: z
    .object({
      content: z.string().max(100000).optional(),
      transcript: z.string().max(250000).optional(),
      summary: z.string().max(20000).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide notes content, transcript, or summary',
    }),
};

export const addActionItemSchema = {
  params: meetingIdParamSchema.params,
  body: z.object({
    title: z.string().trim().min(2, 'Action item title is required').max(240),
    assigneeId: z.string().regex(objectIdRegex).nullable().optional(),
    dueDate: z.string().datetime().nullable().optional(),
  }),
};

export const updateActionItemSchema = {
  params: z.object({
    meetingId: z.string().regex(objectIdRegex, 'Invalid meeting ID'),
    itemId: z.string().regex(objectIdRegex, 'Invalid action item ID'),
  }),
  body: z.object({
    status: z.enum(['open', 'converted', 'done']).optional(),
    title: z.string().trim().min(2).max(240).optional(),
  }),
};

export const convertActionItemSchema = {
  params: z.object({
    meetingId: z.string().regex(objectIdRegex, 'Invalid meeting ID'),
    itemId: z.string().regex(objectIdRegex, 'Invalid action item ID'),
  }),
  body: z.object({
    projectId: z.string().regex(objectIdRegex, 'Target projectId is required').optional(),
    priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
  }),
};
