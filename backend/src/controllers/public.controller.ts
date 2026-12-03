import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AuditAction } from '../entities';
import { AppError } from '../middlewares/errorHandler.middleware';
import { logAudit } from '../services/audit.service';
import {
  confirmTvAlert,
  getPublicCommunicationDetail,
  getPublicMetadata,
  getPublicQrCommunications,
  listPublicCommunications,
  resolvePublicAttachment,
} from '../services/communicationQuery.service';
import { sseHub } from '../services/sseHub.service';

function getRouteParam(req: Request, key: string): string {
  const raw = req.params[key];
  return Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
}

const positiveIntParamSchema = z.coerce.number().int().positive();

const publicCommunicationsQuerySchema = z
  .object({
    unitCode: z.string().trim().min(1).max(20),
    brandCode: z.string().trim().min(1).max(30).optional(),
    search: z.string().trim().max(150).optional(),
    startDate: z.string().datetime({ offset: true }).optional().or(z.string().date().optional()),
    endDate: z.string().datetime({ offset: true }).optional().or(z.string().date().optional()),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    includeMetadata: z
      .enum(['true', 'false', '1', '0'])
      .optional()
      .transform((v) => v === 'true' || v === '1'),
  })
  .strict();

const qrParamsSchema = z
  .object({
    unitCode: z.string().trim().min(1).max(20),
    brandCode: z.string().trim().min(1).max(30),
    slug: z.string().trim().min(1).max(180),
  })
  .strict();

const qrQuerySchema = z
  .object({
    skuCode: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

const sseParamsSchema = z
  .object({
    unitCode: z.string().trim().min(1).max(20),
    brandCode: z.string().trim().min(1).max(30),
  })
  .strict();

export const tvConfirmBodySchema = z
  .object({
    dispatchId: z.number().int().positive(),
    unitCode: z.string().trim().min(1).max(20),
    tvIdentifier: z.string().trim().min(1).max(120),
    confirmedByUser: z.string().trim().min(1).max(180).optional(),
  })
  .strict();

export async function handleGetPublicMetadata(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const metadata = await getPublicMetadata();
    const body = JSON.stringify(metadata);
    const etag = `W/"${crypto.createHash('sha256').update(body).digest('hex').slice(0, 16)}"`;

    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('ETag', etag);

    if (req.header('if-none-match') === etag) {
      res.status(304).end();
      return;
    }

    res.status(200).type('application/json').send(body);
  } catch (error) {
    next(error);
  }
}

export async function handleListPublicCommunications(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = publicCommunicationsQuerySchema.parse(req.query);
    const result = await listPublicCommunications(parsed);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleGetPublicCommunicationDetail(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const dispatchId = positiveIntParamSchema.parse(getRouteParam(req, 'dispatchId'));
    const detail = await getPublicCommunicationDetail(dispatchId);
    res.status(200).json(detail);
  } catch (error) {
    next(error);
  }
}

export async function handleGetPublicQrCommunications(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const params = qrParamsSchema.parse({
      unitCode: getRouteParam(req, 'unitCode'),
      brandCode: getRouteParam(req, 'brandCode'),
      slug: getRouteParam(req, 'slug'),
    });
    const query = qrQuerySchema.parse(req.query);

    const result = await getPublicQrCommunications(
      params.unitCode,
      params.brandCode,
      params.slug,
      query.skuCode,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export function handlePublicSseEvents(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const params = sseParamsSchema.parse({
      unitCode: getRouteParam(req, 'unitCode'),
      brandCode: getRouteParam(req, 'brandCode'),
    });
    sseHub.subscribe(params.unitCode, params.brandCode, req, res);
  } catch (error) {
    next(error);
  }
}

export async function handlePostTvConfirm(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = tvConfirmBodySchema.parse(req.body);
    const confirmation = await confirmTvAlert(payload);
    void logAudit({
      action: AuditAction.TV_CONFIRMED,
      entityType: 'TvConfirmation',
      entityId: confirmation.id,
      actorName: confirmation.confirmedByUser || confirmation.tvIdentifier,
      actorEmail: null,
      factoryUnitCode: confirmation.unitCode,
      summary: `Alerta TV ${confirmation.tvIdentifier} confirmado para comunicado #${confirmation.dispatchId} (${confirmation.unitCode})`,
    });
    res.status(201).json(confirmation);
  } catch (error) {
    next(error);
  }
}

export async function handleGetPublicAttachment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const storedName = getRouteParam(req, 'storedName');
    const resolved = await resolvePublicAttachment(storedName);

    const disposition = resolved.isInline || resolved.mimeType.startsWith('image/')
      ? 'inline'
      : 'attachment';

    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${resolved.originalName.replace(/"/g, '')}"`,
    );

    res.sendFile(resolved.filePath, (err) => {
      if (err && !res.headersSent) {
        next(new AppError(404, 'ATTACHMENT_SEND_FAILED', 'Unable to stream attachment file'));
      }
    });
  } catch (error) {
    next(error);
  }
}
