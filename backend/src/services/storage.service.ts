import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';
import { AppError } from '../middlewares/errorHandler.middleware';

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/plain',
  'text/csv',
]);

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export interface SaveBase64AttachmentInput {
  fileName: string;
  mimeType: string;
  contentBase64: string;
  isInline?: boolean;
}

export interface StoredAttachmentResult {
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  isInline: boolean;
}

/**
 * Sanitizes an untrusted filename to prevent path traversal and invalid filesystem characters.
 */
export function sanitizeFileName(rawName: string): string {
  const baseName = path.basename(rawName.replace(/\\/g, '/'));
  const normalized = baseName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '');

  const trimmed = normalized.slice(0, 120);
  return trimmed.length > 0 ? trimmed : 'attachment.bin';
}

function decodeBase64Content(rawBase64: string): Buffer {
  const stripped = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!stripped || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    throw new AppError(400, 'INVALID_ATTACHMENT_CONTENT', 'Invalid base64 attachment content');
  }
  return Buffer.from(stripped, 'base64');
}

/**
 * Validates and persists a base64 attachment safely inside the configured upload directory.
 */
export async function saveBase64Attachment(
  input: SaveBase64AttachmentInput,
  baseDir?: string,
): Promise<StoredAttachmentResult> {
  const normalizedMime = input.mimeType.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(normalizedMime)) {
    throw new AppError(
      400,
      'INVALID_ATTACHMENT_MIME',
      `Unsupported attachment MIME type: ${input.mimeType}`,
    );
  }

  const buffer = decodeBase64Content(input.contentBase64);
  if (buffer.length === 0) {
    throw new AppError(400, 'EMPTY_ATTACHMENT', 'Attachment content cannot be empty');
  }

  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new AppError(
      413,
      'ATTACHMENT_TOO_LARGE',
      `Attachment exceeds maximum size of ${MAX_ATTACHMENT_BYTES} bytes`,
    );
  }

  const originalName = sanitizeFileName(input.fileName);
  const storedName = `${Date.now()}-${crypto.randomUUID()}-${originalName}`;
  const uploadRoot = path.resolve(baseDir ?? path.join(process.cwd(), env.UPLOAD_DIR));
  const resolvedTarget = path.resolve(uploadRoot, storedName);

  if (!resolvedTarget.startsWith(`${uploadRoot}${path.sep}`)) {
    throw new AppError(400, 'INVALID_STORAGE_PATH', 'Resolved storage path escapes upload root');
  }

  await fs.mkdir(uploadRoot, { recursive: true });
  await fs.writeFile(resolvedTarget, buffer);

  return {
    originalName,
    storedName,
    mimeType: normalizedMime,
    sizeBytes: buffer.length,
    storagePath: resolvedTarget,
    isInline: Boolean(input.isInline),
  };
}

/**
 * Best-effort cleanup for stored files when a database transaction fails.
 */
export async function deleteStoredFiles(paths: string[]): Promise<void> {
  await Promise.allSettled(
    paths.map(async (filePath) => {
      if (filePath) {
        await fs.unlink(filePath);
      }
    }),
  );
}
