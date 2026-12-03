import { NextFunction, Request, Response } from 'express';
import { AppError } from '../middlewares/errorHandler.middleware';
import { importErpCatalog } from '../services/erpImport.service';

export async function handleCatalogImport(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.file || !req.file.buffer) {
      throw new AppError(400, 'MISSING_FILE', 'Spreadsheet file (.xlsx) is required in field "file"');
    }

    const summary = await importErpCatalog(req.file.buffer);
    res.status(200).json(summary);
  } catch (error) {
    next(error);
  }
}
