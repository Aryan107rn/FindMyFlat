import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { AppError } from '../errors/AppError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_UPLOADS_DIR =
  process.env.UPLOADS_DIR?.trim() ||
  (process.env.VERCEL ? path.join(os.tmpdir(), 'findmyflat-uploads') : path.resolve(__dirname, '../../uploads'));

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export function createPhotoUploader(uploadDir: string = DEFAULT_UPLOADS_DIR) {
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME_EXT[file.mimetype.toLowerCase()] ?? '.jpg';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB per image
      files: 6,
    },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME_EXT[file.mimetype.toLowerCase()]) {
        cb(AppError.badRequest(`Unsupported image format (${file.mimetype}). Allowed: JPEG, PNG, WEBP.`));
        return;
      }
      cb(null, true);
    },
  });
}
