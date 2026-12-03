import { AppDataSource } from '../config/data-source';
import { AuditAction, AuditLog, FactoryUnit } from '../entities';
import { AuthenticatedUser } from '../middlewares/auth.middleware';
import { AppError } from '../middlewares/errorHandler.middleware';
import { PaginationDto } from './communicationQuery.service';

export interface LogAuditInput {
  action: AuditAction | string;
  entityType: string;
  entityId?: string | number | null;
  actorName: string;
  actorEmail?: string | null;
  factoryUnitCode?: string | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
}

export interface AuditLogItemDto {
  id: number;
  action: string;
  entityType: string;
  entityId: string | null;
  actorName: string;
  actorEmail: string | null;
  factoryUnitCode: string | null;
  summary: string;
  createdAt: string;
}

export interface AuditHistoryQuery {
  action?: string;
  unitCode?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page: number;
  limit: number;
}

export interface AdminHistoryResponseDto {
  items: AuditLogItemDto[];
  pagination: PaginationDto;
}

/**
 * Records an immutable audit event. Failures are logged and never break the main business flow.
 */
export async function logAudit(input: LogAuditInput): Promise<void> {
  try {
    const repo = AppDataSource.getRepository(AuditLog);
    const entry = repo.create({
      action: input.action,
      entityType: input.entityType,
      entityId:
        input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
      actorName: input.actorName.trim() || 'Sistema',
      actorEmail: input.actorEmail?.trim() || null,
      factoryUnitCode: input.factoryUnitCode?.trim().toUpperCase() || null,
      summary: input.summary.trim().slice(0, 500),
      metadata: input.metadata ?? null,
    });
    await repo.save(entry);
  } catch (error) {
    console.warn(
      'Audit log write skipped:',
      error instanceof Error ? error.message : String(error),
    );
  }
}

function normalizeEndDate(raw: string): Date {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T23:59:59.999Z`);
  }
  return new Date(trimmed);
}

/**
 * Lists audit history with lean projection (omits JSONB metadata) and unit scope enforcement.
 */
export async function listAuditHistory(
  user: AuthenticatedUser,
  query: AuditHistoryQuery,
): Promise<AdminHistoryResponseDto> {
  let scopedUnitCode: string | null = null;

  if (user.factoryUnitId !== null) {
    const userUnit = await AppDataSource.getRepository(FactoryUnit).findOne({
      select: ['id', 'code'],
      where: { id: user.factoryUnitId },
    });
    if (!userUnit) {
      throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit ${user.factoryUnitId} not found`);
    }
    scopedUnitCode = userUnit.code;
  }

  const requestedUnitCode = query.unitCode?.trim().toUpperCase() || null;
  if (scopedUnitCode && requestedUnitCode && scopedUnitCode !== requestedUnitCode) {
    throw new AppError(403, 'FORBIDDEN_UNIT_SCOPE', 'Access denied for this factory unit');
  }

  const effectiveUnitCode = scopedUnitCode ?? requestedUnitCode;
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const offset = (page - 1) * limit;

  const qb = AppDataSource.getRepository(AuditLog)
    .createQueryBuilder('a')
    .select([
      'a.id',
      'a.action',
      'a.entityType',
      'a.entityId',
      'a.actorName',
      'a.actorEmail',
      'a.factoryUnitCode',
      'a.summary',
      'a.createdAt',
    ]);

  if (query.action?.trim()) {
    qb.andWhere('a.action = :action', { action: query.action.trim() });
  }

  if (effectiveUnitCode) {
    qb.andWhere('a.factoryUnitCode = :unitCode', { unitCode: effectiveUnitCode });
  }

  if (query.search?.trim()) {
    const pattern = `%${query.search.trim()}%`;
    qb.andWhere(
      '(a.summary ILIKE :pattern OR a.actorName ILIKE :pattern OR COALESCE(a.actorEmail, \'\') ILIKE :pattern OR COALESCE(a.entityId, \'\') ILIKE :pattern)',
      { pattern },
    );
  }

  if (query.startDate?.trim()) {
    qb.andWhere('a.createdAt >= :startDate', { startDate: new Date(query.startDate.trim()) });
  }

  if (query.endDate?.trim()) {
    qb.andWhere('a.createdAt <= :endDate', { endDate: normalizeEndDate(query.endDate) });
  }

  qb.orderBy('a.createdAt', 'DESC').addOrderBy('a.id', 'DESC').offset(offset).limit(limit);

  const [rows, total] = await Promise.all([qb.getMany(), qb.getCount()]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      actorName: row.actorName,
      actorEmail: row.actorEmail,
      factoryUnitCode: row.factoryUnitCode,
      summary: row.summary,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}
