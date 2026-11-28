import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const taskStatusEnum = z.enum(['todo', 'in_progress', 'in_review', 'blocked', 'done']);
const priorityEnum = z.enum(['low', 'medium', 'high', 'critical']);

export const taskIdParamSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
  }),
};

export const createTaskSchema = {
  body: z.object({
    projectId: z.string().regex(objectIdRegex, 'Valid projectId is required'),
    title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(240),
    description: z.string().trim().max(10000).optional().default(''),
    status: taskStatusEnum.optional().default('todo'),
    priority: priorityEnum.optional().default('medium'),
    assignees: z.array(z.string().regex(objectIdRegex)).max(25).optional().default([]),
    dueDate: z.string().datetime().nullable().optional(),
    labels: z
      .array(z.string().trim().toLowerCase().min(1).max(32))
      .max(15)
      .optional()
      .default([]),
  }),
};

export const updateTaskSchema = {
  params: taskIdParamSchema.params,
  body: z
    .object({
      title: z.string().trim().min(2).max(240).optional(),
      description: z.string().trim().max(10000).optional(),
      status: taskStatusEnum.optional(),
      priority: priorityEnum.optional(),
      assignees: z.array(z.string().regex(objectIdRegex)).max(25).optional(),
      dueDate: z.string().datetime().nullable().optional(),
      labels: z.array(z.string().trim().toLowerCase().min(1).max(32)).max(15).optional(),
      boardOrder: z.coerce.number().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one field to update',
    }),
};

export const subtaskCreateSchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    title: z.string().trim().min(1, 'Subtask title is required').max(200),
    assigneeId: z.string().regex(objectIdRegex).nullable().optional(),
  }),
};

export const subtaskUpdateSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
    subtaskId: z.string().regex(objectIdRegex, 'Invalid subtask ID'),
  }),
  body: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      isCompleted: z.boolean().optional(),
      assigneeId: z.string().regex(objectIdRegex).nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one subtask field to update',
    }),
};

export const subtaskDeleteSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
    subtaskId: z.string().regex(objectIdRegex, 'Invalid subtask ID'),
  }),
};

export const dependencySchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    targetTaskId: z.string().regex(objectIdRegex, 'Valid targetTaskId is required'),
    relation: z.enum(['blocks', 'blocked_by']).default('blocked_by'),
  }),
};

export const dependencyRemoveSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
    targetTaskId: z.string().regex(objectIdRegex, 'Invalid target task ID'),
  }),
};

export const commentCreateSchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
    mentions: z.array(z.string().regex(objectIdRegex)).max(25).optional().default([]),
  }),
};

export const commentUpdateSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
    commentId: z.string().regex(objectIdRegex, 'Invalid comment ID'),
  }),
  body: z.object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
  }),
};

export const commentDeleteSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
    commentId: z.string().regex(objectIdRegex, 'Invalid comment ID'),
  }),
};

export const attachmentParamSchema = {
  params: z.object({
    taskId: z.string().regex(objectIdRegex, 'Invalid task ID'),
    attachmentId: z.string().regex(objectIdRegex, 'Invalid attachment ID'),
  }),
};
