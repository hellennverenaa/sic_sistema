import fs from 'fs/promises';
import path from 'path';
import { Brackets, SelectQueryBuilder } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { env } from '../config/env';
import {
  Brand,
  CombinationScope,
  CommunicationAttachment,
  CommunicationChange,
  CommunicationSku,
  CommunicationUnitDispatch,
  DispatchStatus,
  FactoryUnit,
  ProductModel,
  ProductSku,
  TvConfirmation,
} from '../entities';
import { AppError } from '../middlewares/errorHandler.middleware';

export interface CommunicationChangeDto {
  id: number;
  processName: string | null;
  fromText: string;
  toText: string;
  targetSkuCodes: string[];
  sortOrder: number;
}

export interface CommunicationSkuDto {
  id: number;
  productSkuId: number | null;
  skuCode: string;
  combinationLabel: string | null;
}

export interface CommunicationAttachmentDto {
  id: number;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  isInline: boolean;
  url: string;
}

export interface CommunicationCardDto {
  dispatchId: number;
  communicationId: number;
  status: DispatchStatus;
  unit: {
    id: number;
    code: string;
    name: string;
  };
  brand: {
    id: number;
    code: string;
    name: string;
  } | null;
  model: {
    id: number;
    shortName: string;
    erpDescription: string;
    qrSlug: string;
  } | null;
  rawModelName: string | null;
  projectCode: string | null;
  operation: string | null;
  subject: string;
  combinationScope: CombinationScope;
  effectiveSchedule: string | null;
  senderName: string;
  senderEmail: string;
  approverName: string | null;
  approverEmail: string | null;
  approvalType: string | null;
  approvedAt: string | null;
  createdAt: string;
  adjustedOrders: string[];
  lastReplySnippet: string | null;
  changes: CommunicationChangeDto[];
  skus: CommunicationSkuDto[];
  attachmentCount: number;
}

export interface CommunicationDetailDto extends CommunicationCardDto {
  rawBody: string;
  evaluationMatrix: Record<string, unknown> | null;
  attachments: CommunicationAttachmentDto[];
}

export interface PublicMetadataDto {
  units: Array<{
    id: number;
    code: string;
    name: string;
    active: boolean;
    enableRequisitions: boolean;
  }>;
  brands: Array<{
    id: number;
    code: string;
    name: string;
    active: boolean;
  }>;
}

export interface PaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PublicCommunicationsQuery {
  unitCode: string;
  brandCode?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page: number;
  limit: number;
  includeMetadata: boolean;
}

export interface PublicCommunicationsResponseDto {
  kpis: {
    totalActive: number;
    alerts24h: number;
  };
  items: CommunicationCardDto[];
  pagination: PaginationDto;
  metadata?: PublicMetadataDto;
}

export interface PublicQrResponseDto {
  model: {
    id: number;
    shortName: string;
    erpDescription: string;
    qrSlug: string;
    brand: {
      id: number;
      code: string;
      name: string;
    };
  };
  availableCombinations: Array<{
    id: number;
    skuCode: string;
    combination: string | null;
    unitMeasure: string | null;
  }>;
  items: CommunicationCardDto[];
}

export interface ConfirmTvAlertInput {
  dispatchId: number;
  unitCode: string;
  tvIdentifier: string;
  confirmedByUser?: string;
}

export interface TvConfirmationDto {
  id: number;
  dispatchId: number;
  factoryUnitId: number;
  unitCode: string;
  tvIdentifier: string;
  confirmedByUser: string | null;
  confirmedAt: string;
}

export interface ResolvedAttachmentFile {
  filePath: string;
  mimeType: string;
  originalName: string;
  isInline: boolean;
}

const SAFE_STORED_NAME_REGEX = /^[a-zA-Z0-9._-]+$/;

/**
 * Validates storedName strictly to prevent path traversal attacks.
 */
export function validateStoredName(storedName: string): string {
  const trimmed = storedName.trim();
  if (
    !trimmed ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0') ||
    !SAFE_STORED_NAME_REGEX.test(trimmed)
  ) {
    throw new AppError(400, 'INVALID_ATTACHMENT_NAME', 'Invalid attachment filename');
  }
  return trimmed;
}

/**
 * Builds a lean QueryBuilder over CommunicationUnitDispatch with explicit column projection
 * (never selects rawBody or evaluationMatrix).
 */
export function createLeanDispatchQueryBuilder(): SelectQueryBuilder<CommunicationUnitDispatch> {
  return AppDataSource.getRepository(CommunicationUnitDispatch)
    .createQueryBuilder('d')
    .innerJoin('d.communication', 'c')
    .innerJoin('d.factoryUnit', 'u')
    .leftJoin('c.brand', 'b')
    .leftJoin('c.model', 'm')
    .select([
      'd.id',
      'd.communicationId',
      'd.factoryUnitId',
      'd.status',
      'd.effectiveSchedule',
      'd.approverName',
      'd.approverEmail',
      'd.approvalType',
      'd.lastReplySnippet',
      'd.adjustedOrders',
      'd.approvedAt',
      'u.id',
      'u.code',
      'u.name',
      'c.id',
      'c.brandId',
      'c.modelId',
      'c.rawModelName',
      'c.projectCode',
      'c.operation',
      'c.subject',
      'c.combinationScope',
      'c.senderName',
      'c.senderEmail',
      'c.createdAt',
      'b.id',
      'b.code',
      'b.name',
      'm.id',
      'm.shortName',
      'm.erpDescription',
      'm.qrSlug',
    ]);
}

/**
 * Applies text search across communication metadata and related SKUs using parameterized EXISTS.
 */
export function applyCommunicationSearchFilter(
  qb: SelectQueryBuilder<CommunicationUnitDispatch>,
  search: string,
): void {
  const trimmed = search.trim();
  if (!trimmed) return;

  const pattern = `%${trimmed}%`;
  const commSkuTablePath = AppDataSource.getMetadata(CommunicationSku).tablePath;

  qb.andWhere(
    new Brackets((subQb) => {
      subQb
        .where('c.subject ILIKE :searchPattern', { searchPattern: pattern })
        .orWhere('c.rawModelName ILIKE :searchPattern', { searchPattern: pattern })
        .orWhere('c.projectCode ILIKE :searchPattern', { searchPattern: pattern })
        .orWhere('m.shortName ILIKE :searchPattern', { searchPattern: pattern })
        .orWhere('m.erpDescription ILIKE :searchPattern', { searchPattern: pattern })
        .orWhere(
          `EXISTS (SELECT 1 FROM ${commSkuTablePath} cs WHERE cs."communicationId" = c.id AND cs."skuCode" ILIKE :searchPattern)`,
          { searchPattern: pattern },
        );
    }),
  );
}

/**
 * Batch-hydrates changes, skus and attachment counts for a list of dispatches (zero N+1).
 */
export async function hydrateDispatchCards(
  dispatches: CommunicationUnitDispatch[],
): Promise<CommunicationCardDto[]> {
  if (dispatches.length === 0) {
    return [];
  }

  const commIds = [...new Set(dispatches.map((d) => d.communicationId))];

  const [changes, skus, attachmentCountsRaw] = await Promise.all([
    AppDataSource.getRepository(CommunicationChange)
      .createQueryBuilder('ch')
      .select([
        'ch.id',
        'ch.communicationId',
        'ch.processName',
        'ch.fromText',
        'ch.toText',
        'ch.targetSkuCodes',
        'ch.sortOrder',
      ])
      .where('ch.communicationId IN (:...commIds)', { commIds })
      .orderBy('ch.sortOrder', 'ASC')
      .addOrderBy('ch.id', 'ASC')
      .getMany(),
    AppDataSource.getRepository(CommunicationSku)
      .createQueryBuilder('cs')
      .select([
        'cs.id',
        'cs.communicationId',
        'cs.productSkuId',
        'cs.skuCode',
        'cs.combinationLabel',
      ])
      .where('cs.communicationId IN (:...commIds)', { commIds })
      .orderBy('cs.id', 'ASC')
      .getMany(),
    AppDataSource.getRepository(CommunicationAttachment)
      .createQueryBuilder('att')
      .select('att.communicationId', 'communicationId')
      .addSelect('COUNT(*)::int', 'count')
      .where('att.communicationId IN (:...commIds)', { commIds })
      .groupBy('att.communicationId')
      .getRawMany<{ communicationId: number; count: number }>(),
  ]);

  const changesByComm = new Map<number, CommunicationChangeDto[]>();
  for (const ch of changes) {
    const list = changesByComm.get(ch.communicationId) ?? [];
    list.push({
      id: ch.id,
      processName: ch.processName,
      fromText: ch.fromText,
      toText: ch.toText,
      targetSkuCodes: ch.targetSkuCodes ?? [],
      sortOrder: ch.sortOrder,
    });
    changesByComm.set(ch.communicationId, list);
  }

  const skusByComm = new Map<number, CommunicationSkuDto[]>();
  for (const sku of skus) {
    const list = skusByComm.get(sku.communicationId) ?? [];
    list.push({
      id: sku.id,
      productSkuId: sku.productSkuId,
      skuCode: sku.skuCode,
      combinationLabel: sku.combinationLabel,
    });
    skusByComm.set(sku.communicationId, list);
  }

  const attachmentCountByComm = new Map<number, number>();
  for (const row of attachmentCountsRaw) {
    attachmentCountByComm.set(Number(row.communicationId), Number(row.count));
  }

  return dispatches.map((d) => ({
    dispatchId: d.id,
    communicationId: d.communicationId,
    status: d.status,
    unit: {
      id: d.factoryUnit.id,
      code: d.factoryUnit.code,
      name: d.factoryUnit.name,
    },
    brand: d.communication.brand
      ? {
          id: d.communication.brand.id,
          code: d.communication.brand.code,
          name: d.communication.brand.name,
        }
      : null,
    model: d.communication.model
      ? {
          id: d.communication.model.id,
          shortName: d.communication.model.shortName,
          erpDescription: d.communication.model.erpDescription,
          qrSlug: d.communication.model.qrSlug,
        }
      : null,
    rawModelName: d.communication.rawModelName,
    projectCode: d.communication.projectCode,
    operation: d.communication.operation,
    subject: d.communication.subject,
    combinationScope: d.communication.combinationScope,
    effectiveSchedule: d.effectiveSchedule,
    senderName: d.communication.senderName,
    senderEmail: d.communication.senderEmail,
    approverName: d.approverName,
    approverEmail: d.approverEmail,
    approvalType: d.approvalType,
    approvedAt: d.approvedAt ? d.approvedAt.toISOString() : null,
    createdAt: d.communication.createdAt.toISOString(),
    adjustedOrders: d.adjustedOrders ?? [],
    lastReplySnippet: d.lastReplySnippet,
    changes: changesByComm.get(d.communicationId) ?? [],
    skus: skusByComm.get(d.communicationId) ?? [],
    attachmentCount: attachmentCountByComm.get(d.communicationId) ?? 0,
  }));
}

/**
 * Fetches a single hydrated CommunicationCardDto (used for SSE payloads after commit).
 */
export async function getDispatchCardById(
  dispatchId: number,
): Promise<CommunicationCardDto | null> {
  const dispatch = await createLeanDispatchQueryBuilder()
    .where('d.id = :dispatchId', { dispatchId })
    .getOne();

  if (!dispatch) {
    return null;
  }

  const cards = await hydrateDispatchCards([dispatch]);
  return cards[0] ?? null;
}

/**
 * Returns active FactoryUnits and Brands for bootstrap/metadata endpoints.
 */
export async function getPublicMetadata(): Promise<PublicMetadataDto> {
  const [units, brands] = await Promise.all([
    AppDataSource.getRepository(FactoryUnit).find({
      select: ['id', 'code', 'name', 'active', 'enableRequisitions'],
      where: { active: true },
      order: { code: 'ASC' },
    }),
    AppDataSource.getRepository(Brand).find({
      select: ['id', 'code', 'name', 'active'],
      where: { active: true },
      order: { code: 'ASC' },
    }),
  ]);

  return { units, brands };
}

async function resolveActiveUnitByCode(unitCode: string): Promise<FactoryUnit> {
  const normalized = unitCode.trim().toUpperCase();
  const unit = await AppDataSource.getRepository(FactoryUnit).findOne({
    select: ['id', 'code', 'name', 'active', 'enableRequisitions'],
    where: { code: normalized, active: true },
  });

  if (!unit) {
    throw new AppError(404, 'UNIT_NOT_FOUND', `Active factory unit "${normalized}" not found`);
  }

  return unit;
}

async function resolveOptionalBrandByCode(brandCode?: string): Promise<Brand | null> {
  if (!brandCode) return null;
  const normalized = brandCode.trim().toUpperCase();
  if (!normalized || normalized === 'MASTER') {
    return null;
  }

  const brand = await AppDataSource.getRepository(Brand).findOne({
    select: ['id', 'code', 'name', 'active'],
    where: { code: normalized, active: true },
  });

  if (!brand) {
    throw new AppError(404, 'BRAND_NOT_FOUND', `Active brand "${normalized}" not found`);
  }

  return brand;
}

/**
 * Lists ACTIVE communications for a unit (and optional brand) with KPIs in a single request.
 */
export async function listPublicCommunications(
  query: PublicCommunicationsQuery,
): Promise<PublicCommunicationsResponseDto> {
  const [unit, brand] = await Promise.all([
    resolveActiveUnitByCode(query.unitCode),
    resolveOptionalBrandByCode(query.brandCode),
  ]);

  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const offset = (page - 1) * limit;

  const listQb = createLeanDispatchQueryBuilder()
    .where('d.factoryUnitId = :unitId', { unitId: unit.id })
    .andWhere('d.status = :status', { status: DispatchStatus.ACTIVE });

  if (brand) {
    listQb.andWhere('c.brandId = :brandId', { brandId: brand.id });
  }

  if (query.search) {
    applyCommunicationSearchFilter(listQb, query.search);
  }

  if (query.startDate) {
    listQb.andWhere('d.approvedAt >= :startDate', { startDate: new Date(query.startDate) });
  }

  if (query.endDate) {
    listQb.andWhere('d.approvedAt <= :endDate', { endDate: new Date(query.endDate) });
  }

  listQb
    .orderBy('d.approvedAt', 'DESC', 'NULLS LAST')
    .addOrderBy('d.id', 'DESC')
    .offset(offset)
    .limit(limit);

  const kpiQb = AppDataSource.getRepository(CommunicationUnitDispatch)
    .createQueryBuilder('d')
    .innerJoin('d.communication', 'c')
    .select('COUNT(*)::int', 'totalActive')
    .addSelect(
      'COUNT(*) FILTER (WHERE d."approvedAt" >= :since24h)::int',
      'alerts24h',
    )
    .where('d.factoryUnitId = :unitId', { unitId: unit.id })
    .andWhere('d.status = :status', { status: DispatchStatus.ACTIVE })
    .setParameter('since24h', new Date(Date.now() - 24 * 60 * 60 * 1000));

  if (brand) {
    kpiQb.andWhere('c.brandId = :brandId', { brandId: brand.id });
  }

  const [dispatches, total, kpiRaw, metadata] = await Promise.all([
    listQb.getMany(),
    listQb.getCount(),
    kpiQb.getRawOne<{ totalActive: number; alerts24h: number }>(),
    query.includeMetadata ? getPublicMetadata() : Promise.resolve(undefined),
  ]);

  const items = await hydrateDispatchCards(dispatches);
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    kpis: {
      totalActive: Number(kpiRaw?.totalActive ?? 0),
      alerts24h: Number(kpiRaw?.alerts24h ?? 0),
    },
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    ...(metadata ? { metadata } : {}),
  };
}

/**
 * Returns full details (including rawBody, evaluationMatrix and attachments) for an ACTIVE dispatch.
 */
export async function getPublicCommunicationDetail(
  dispatchId: number,
): Promise<CommunicationDetailDto> {
  const dispatch = await AppDataSource.getRepository(CommunicationUnitDispatch)
    .createQueryBuilder('d')
    .innerJoinAndSelect('d.communication', 'c')
    .innerJoinAndSelect('d.factoryUnit', 'u')
    .leftJoinAndSelect('c.brand', 'b')
    .leftJoinAndSelect('c.model', 'm')
    .where('d.id = :dispatchId', { dispatchId })
    .andWhere('d.status = :status', { status: DispatchStatus.ACTIVE })
    .getOne();

  if (!dispatch) {
    throw new AppError(
      404,
      'COMMUNICATION_NOT_FOUND',
      `Active communication dispatch ${dispatchId} not found`,
    );
  }

  const [cards, attachments] = await Promise.all([
    hydrateDispatchCards([dispatch]),
    AppDataSource.getRepository(CommunicationAttachment).find({
      select: ['id', 'originalName', 'storedName', 'mimeType', 'sizeBytes', 'isInline'],
      where: { communicationId: dispatch.communicationId },
      order: { id: 'ASC' },
    }),
  ]);

  const card = cards[0];
  return {
    ...card,
    rawBody: dispatch.communication.rawBody,
    evaluationMatrix: dispatch.communication.evaluationMatrix,
    attachments: attachments.map((att) => ({
      id: att.id,
      originalName: att.originalName,
      storedName: att.storedName,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      isInline: att.isInline,
      url: `/api/public/attachments/${encodeURIComponent(att.storedName)}`,
    })),
  };
}

/**
 * Returns model metadata, available SKUs/combinations and ACTIVE communications for a QR Code slug.
 */
export async function getPublicQrCommunications(
  unitCode: string,
  brandCode: string,
  slug: string,
  skuCode?: string,
): Promise<PublicQrResponseDto> {
  const [unit, brand] = await Promise.all([
    resolveActiveUnitByCode(unitCode),
    resolveOptionalBrandByCode(brandCode),
  ]);

  const modelQb = AppDataSource.getRepository(ProductModel)
    .createQueryBuilder('m')
    .innerJoinAndSelect('m.brand', 'b')
    .where('m.qrSlug = :slug', { slug: slug.trim() })
    .andWhere('m.active = true');

  if (brand) {
    modelQb.andWhere('m.brandId = :brandId', { brandId: brand.id });
  }

  const model = await modelQb.getOne();
  if (!model) {
    throw new AppError(404, 'MODEL_NOT_FOUND', `Active model with slug "${slug}" not found`);
  }

  const listQb = createLeanDispatchQueryBuilder()
    .where('d.factoryUnitId = :unitId', { unitId: unit.id })
    .andWhere('d.status = :status', { status: DispatchStatus.ACTIVE })
    .andWhere('c.modelId = :modelId', { modelId: model.id });

  const trimmedSku = skuCode?.trim();
  if (trimmedSku) {
    const commSkuTablePath = AppDataSource.getMetadata(CommunicationSku).tablePath;
    listQb.andWhere(
      new Brackets((subQb) => {
        subQb
          .where('c.combinationScope = :allScope', {
            allScope: CombinationScope.ALL_COMBINATIONS,
          })
          .orWhere(
            `EXISTS (SELECT 1 FROM ${commSkuTablePath} cs WHERE cs."communicationId" = c.id AND cs."skuCode" = :skuCode)`,
            { skuCode: trimmedSku },
          );
      }),
    );
  }

  listQb
    .orderBy('d.approvedAt', 'DESC', 'NULLS LAST')
    .addOrderBy('d.id', 'DESC');

  const [availableCombinations, dispatches] = await Promise.all([
    AppDataSource.getRepository(ProductSku).find({
      select: ['id', 'skuCode', 'combination', 'unitMeasure'],
      where: { modelId: model.id, active: true },
      order: { skuCode: 'ASC' },
    }),
    listQb.getMany(),
  ]);

  const items = await hydrateDispatchCards(dispatches);

  return {
    model: {
      id: model.id,
      shortName: model.shortName,
      erpDescription: model.erpDescription,
      qrSlug: model.qrSlug,
      brand: {
        id: model.brand.id,
        code: model.brand.code,
        name: model.brand.name,
      },
    },
    availableCombinations,
    items,
  };
}

/**
 * Records a TV floor acknowledgment in TvConfirmation for an ACTIVE dispatch.
 */
export async function confirmTvAlert(
  input: ConfirmTvAlertInput,
): Promise<TvConfirmationDto> {
  const unit = await resolveActiveUnitByCode(input.unitCode);

  const dispatch = await AppDataSource.getRepository(CommunicationUnitDispatch).findOne({
    select: ['id', 'factoryUnitId', 'status'],
    where: { id: input.dispatchId, factoryUnitId: unit.id },
  });

  if (!dispatch) {
    throw new AppError(
      404,
      'DISPATCH_NOT_FOUND',
      `Dispatch ${input.dispatchId} not found for unit ${unit.code}`,
    );
  }

  if (dispatch.status !== DispatchStatus.ACTIVE) {
    throw new AppError(
      409,
      'DISPATCH_NOT_ACTIVE',
      `Dispatch ${input.dispatchId} is not active (current status: ${dispatch.status})`,
    );
  }

  const repo = AppDataSource.getRepository(TvConfirmation);
  const confirmation = repo.create({
    dispatchId: dispatch.id,
    factoryUnitId: unit.id,
    tvIdentifier: input.tvIdentifier.trim(),
    confirmedByUser: input.confirmedByUser?.trim() || null,
  });

  const saved = await repo.save(confirmation);

  return {
    id: saved.id,
    dispatchId: saved.dispatchId,
    factoryUnitId: saved.factoryUnitId,
    unitCode: unit.code,
    tvIdentifier: saved.tvIdentifier,
    confirmedByUser: saved.confirmedByUser,
    confirmedAt: saved.confirmedAt.toISOString(),
  };
}

/**
 * Safely resolves an attachment file path inside UPLOAD_DIR after anti-path-traversal checks.
 */
export async function resolvePublicAttachment(
  storedName: string,
): Promise<ResolvedAttachmentFile> {
  const safeName = validateStoredName(storedName);

  const attachment = await AppDataSource.getRepository(CommunicationAttachment).findOne({
    select: ['id', 'storedName', 'originalName', 'mimeType', 'isInline'],
    where: { storedName: safeName },
  });

  if (!attachment) {
    throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found');
  }

  const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR);
  const resolvedTarget = path.resolve(uploadRoot, attachment.storedName);

  if (!resolvedTarget.startsWith(`${uploadRoot}${path.sep}`)) {
    throw new AppError(400, 'INVALID_STORAGE_PATH', 'Resolved storage path escapes upload root');
  }

  try {
    await fs.access(resolvedTarget);
  } catch {
    throw new AppError(404, 'ATTACHMENT_FILE_MISSING', 'Attachment file missing on disk');
  }

  return {
    filePath: resolvedTarget,
    mimeType: attachment.mimeType,
    originalName: attachment.originalName,
    isInline: attachment.isInline,
  };
}
