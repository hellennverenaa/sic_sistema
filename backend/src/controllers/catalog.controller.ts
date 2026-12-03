import { NextFunction, Request, Response } from 'express';
import { AuditAction } from '../entities';
import { AppError } from '../middlewares/errorHandler.middleware';
import { logAudit } from '../services/audit.service';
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
    void logAudit({
      action: AuditAction.CATALOG_IMPORTED,
      entityType: 'Catalog',
      entityId: null,
      actorName: req.user?.displayName ?? 'Sistema',
      actorEmail: req.user?.email ?? null,
      factoryUnitCode: null,
      summary: `Catálogo ERP importado: ${summary.modelsUpserted} modelos e ${summary.skusUpserted} SKUs atualizados (${summary.deduplicatedRows} linhas válidas)`,
      metadata: summary as unknown as Record<string, unknown>,
    });
    res.status(200).json(summary);
  } catch (error) {
    next(error);
  }
}
