import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const aclEntrySchema = z.object({
  subjectType: z.enum(['user', 'team']),
  subjectId: z.string().regex(objectIdRegex, 'Invalid subjectId'),
  access: z.enum(['view', 'comment', 'edit', 'manage']),
});

const permissionsInputSchema = z.object({
  scope: z.enum(['private', 'team', 'workspace', 'custom']).default('workspace'),
  acl: z.array(aclEntrySchema).max(100).optional().default([]),
});

export const folderIdParamSchema = {
  params: z.object({
    folderId: z.string().regex(objectIdRegex, 'Invalid folder ID'),
  }),
};

export const createFolderSchema = {
  body: z.object({
    name: z.string().trim().min(1, 'Folder name is required').max(120),
    parentFolderId: z.string().regex(objectIdRegex).nullable().optional(),
    projectId: z.string().regex(objectIdRegex).nullable().optional(),
    teamId: z.string().regex(objectIdRegex).nullable().optional(),
  }),
};

export const updateFolderSchema = {
  params: folderIdParamSchema.params,
  body: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      parentFolderId: z.string().regex(objectIdRegex).nullable().optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: 'Provide name or parentFolderId',
    }),
};

export const documentIdParamSchema = {
  params: z.object({
    documentId: z.string().regex(objectIdRegex, 'Invalid document ID'),
  }),
};

export const createDocumentSchema = {
  body: z.object({
    title: z.string().trim().min(1, 'Document title is required').max(200),
    content: z.string().max(500000).optional().default(''),
    folderId: z.string().regex(objectIdRegex).nullable().optional(),
    projectId: z.string().regex(objectIdRegex).nullable().optional(),
    teamId: z.string().regex(objectIdRegex).nullable().optional(),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(32)).max(15).optional().default([]),
    permissions: permissionsInputSchema.optional(),
  }),
};

export const updateDocumentSchema = {
  params: documentIdParamSchema.params,
  body: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      content: z.string().max(500000).optional(),
      folderId: z.string().regex(objectIdRegex).nullable().optional(),
      projectId: z.string().regex(objectIdRegex).nullable().optional(),
      teamId: z.string().regex(objectIdRegex).nullable().optional(),
      tags: z.array(z.string().trim().toLowerCase().min(1).max(32)).max(15).optional(),
      changeSummary: z.string().trim().max(300).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: 'Provide at least one document field to update',
    }),
};

export const updateDocumentPermissionsSchema = {
  params: documentIdParamSchema.params,
  body: permissionsInputSchema,
};

export const restoreVersionSchema = {
  params: z.object({
    documentId: z.string().regex(objectIdRegex, 'Invalid document ID'),
    versionNumber: z.coerce.number().int().min(1),
  }),
};
