import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const assistantQuerySchema = {
  body: z.object({
    question: z.string().trim().min(2, 'Please enter a question for the workspace assistant').max(1500),
    projectId: z.string().regex(objectIdRegex).optional().nullable(),
  }),
};

export const projectIdParamSchema = {
  params: z.object({
    projectId: z.string().regex(objectIdRegex, 'Invalid projectId'),
  }),
};

export const blockerAnalysisSchema = {
  body: z
    .object({
      projectId: z.string().regex(objectIdRegex).optional().nullable(),
    })
    .optional(),
};

export const meetingAnalysisSchema = {
  params: z.object({
    meetingId: z.string().regex(objectIdRegex, 'Invalid meetingId'),
  }),
};

export const documentAnalysisSchema = {
  params: z.object({
    documentId: z.string().regex(objectIdRegex, 'Invalid documentId'),
  }),
  body: z
    .object({
      mode: z.enum(['summarize', 'qa']).default('summarize'),
      question: z.string().trim().max(1500).optional().default(''),
    })
    .optional(),
};

export const recommendationReviewSchema = {
  params: z.object({
    recommendationId: z.string().regex(objectIdRegex, 'Invalid recommendationId'),
  }),
  body: z.object({
    decision: z.enum(['approve', 'reject']),
    confirm: z.boolean().optional().default(false),
    projectId: z.string().regex(objectIdRegex).optional().nullable(),
    reviewComment: z.string().trim().max(500).optional().default(''),
  }),
};
