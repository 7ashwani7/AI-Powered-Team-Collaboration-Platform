import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { env } from '../../config/env.js';
import { BadRequestError } from '../../utils/AppError.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pdf',
  '.txt',
  '.csv',
  '.md',
  '.json',
  '.zip',
  '.docx',
  '.xlsx',
]);

export function getUploadRoot() {
  return path.resolve(process.cwd(), env.UPLOAD_DIR || './uploads');
}

export function isAllowedAttachment(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  return ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.has(ext);
}

const memoryStorage = multer.memoryStorage();

export const attachmentUploadMiddleware = multer({
  storage: memoryStorage,
  limits: {
    fileSize: (env.UPLOAD_MAX_SIZE_MB || 10) * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedAttachment(file)) {
      return cb(
        new BadRequestError(
          'Unsupported or unsafe file type. Allowed: png, jpg, webp, pdf, txt, md, csv, json, docx, xlsx, zip',
          null,
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

/**
 * Saves a validated upload buffer into an isolated workspace directory using a randomized UUID filename.
 */
export async function saveWorkspaceAttachment(workspaceId, file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const safeName = `${randomUUID()}${ext}`;
  const workspaceDir = path.join(getUploadRoot(), String(workspaceId));
  await fs.mkdir(workspaceDir, { recursive: true });

  const fullPath = path.join(workspaceDir, safeName);
  await fs.writeFile(fullPath, file.buffer);

  return {
    fileName: safeName,
    originalName: path.basename(file.originalname).slice(0, 180),
    mimeType: file.mimetype,
    sizeBytes: file.size,
    storageKey: `${workspaceId}/${safeName}`,
  };
}

export function resolveAttachmentPath(storageKey) {
  const root = getUploadRoot();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new BadRequestError('Invalid attachment storage path');
  }
  return resolved;
}

export async function deleteStoredAttachment(storageKey) {
  try {
    const fullPath = resolveAttachmentPath(storageKey);
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing files during cleanup
  }
}
