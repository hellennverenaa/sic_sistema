import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { handleCatalogImport } from '../controllers/catalog.controller';
import { UserRole } from '../entities';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { AppError } from '../middlewares/errorHandler.middleware';

const ALLOWED_EXCEL_MIMES = new Set<string>([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/octet-stream',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_EXCEL_MIMES.has(file.mimetype.toLowerCase());
    if ((ext === '.xlsx' || ext === '.xls') && mimeOk) {
      cb(null, true);
      return;
    }
    cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only .xlsx or .xls files are allowed'));
  },
});

export const catalogRouter = Router();

catalogRouter.post(
  '/importar',
  requireAuth,
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  upload.single('file'),
  handleCatalogImport,
);

catalogRouter.post(
  '/import',
  requireAuth,
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  upload.single('file'),
  handleCatalogImport,
);
