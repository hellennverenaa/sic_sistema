import { In } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import {
  ApprovalRule,
  ApprovalRuleType,
  Brand,
  Communication,
  CommunicationChange,
  CommunicationUnitDispatch,
  DispatchStatus,
  FactoryUnit,
  ProductModel,
  ProductSku,
} from '../entities';
import { AuthenticatedUser } from '../middlewares/auth.middleware';
import { AppError } from '../middlewares/errorHandler.middleware';
import {
  applyCommunicationSearchFilter,
  CommunicationCardDto,
  CommunicationChangeDto,
  createLeanDispatchQueryBuilder,
  getDispatchCardById,
  hydrateDispatchCards,
  PaginationDto,
} from './communicationQuery.service';
import { sseHub } from './sseHub.service';

export interface AdminDispatchesQuery {
  unitCode?: string;
  brandCode?: string;
  status?: DispatchStatus;
  search?: string;
  page: number;
  limit: number;
}

export interface AdminDispatchesResponseDto {
  countsByStatus: Record<DispatchStatus, number>;
  items: CommunicationCardDto[];
  pagination: PaginationDto;
}

export interface ApproveDispatchInput {
  adjustedOrders?: string[];
  effectiveSchedule?: string | null;
}

export interface ChangeBlockInput {
  processName?: string | null;
  fromText: string;
  toText: string;
  targetSkuCodes?: string[];
  sortOrder?: number;
}

export interface AdminModelsQuery {
  brandCode?: string;
  search?: string;
  onlyActive?: boolean;
  page: number;
  limit: number;
}

export interface AdminModelItemDto {
  id: number;
  brandId: number;
  brand: {
    id: number;
    code: string;
    name: string;
  };
  erpDescription: string;
  shortName: string;
  qrSlug: string;
  active: boolean;
  skus: Array<{
    id: number;
    skuCode: string;
    combination: string | null;
    unitMeasure: string | null;
    active: boolean;
  }>;
}

export interface UpdateProductSkuInput {
  combination?: string | null;
  active?: boolean;
}

export interface ApprovalRuleDto {
  id: number;
  factoryUnitId: number | null;
  unitCode: string | null;
  ruleType: ApprovalRuleType;
  approverIdentifier: string;
  displayName: string | null;
  active: boolean;
}

export interface CreateApprovalRuleInput {
  factoryUnitId?: number | null;
  ruleType: ApprovalRuleType;
  approverIdentifier: string;
  displayName?: string | null;
  active?: boolean;
}

export interface UpdateApprovalRuleInput {
  factoryUnitId?: number | null;
  ruleType?: ApprovalRuleType;
  approverIdentifier?: string;
  displayName?: string | null;
  active?: boolean;
}

function assertUserScope(
  user: AuthenticatedUser,
  targetUnitId: number | null,
  targetBrandId: number | null,
): void {
  if (
    user.factoryUnitId !== null &&
    targetUnitId !== null &&
    user.factoryUnitId !== targetUnitId
  ) {
    throw new AppError(403, 'FORBIDDEN_UNIT_SCOPE', 'Access denied for this factory unit');
  }

  if (user.brandId !== null && targetBrandId !== null && user.brandId !== targetBrandId) {
    throw new AppError(403, 'FORBIDDEN_BRAND_SCOPE', 'Access denied for this brand');
  }
}

/**
 * Lists dispatches for Management Hub with grouped status counters in a single call.
 */
export async function listAdminDispatches(
  user: AuthenticatedUser,
  query: AdminDispatchesQuery,
): Promise<AdminDispatchesResponseDto> {
  const [unit, brand] = await Promise.all([
    query.unitCode
      ? AppDataSource.getRepository(FactoryUnit).findOne({
          select: ['id', 'code'],
          where: { code: query.unitCode.trim().toUpperCase() },
        })
      : Promise.resolve(null),
    query.brandCode && query.brandCode.trim().toUpperCase() !== 'MASTER'
      ? AppDataSource.getRepository(Brand).findOne({
          select: ['id', 'code'],
          where: { code: query.brandCode.trim().toUpperCase() },
        })
      : Promise.resolve(null),
  ]);

  if (query.unitCode && !unit) {
    throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit "${query.unitCode}" not found`);
  }

  if (query.brandCode && query.brandCode.trim().toUpperCase() !== 'MASTER' && !brand) {
    throw new AppError(404, 'BRAND_NOT_FOUND', `Brand "${query.brandCode}" not found`);
  }

  const effectiveUnitId = user.factoryUnitId ?? unit?.id ?? null;
  const effectiveBrandId = user.brandId ?? brand?.id ?? null;

  if (user.factoryUnitId !== null && unit && unit.id !== user.factoryUnitId) {
    throw new AppError(403, 'FORBIDDEN_UNIT_SCOPE', 'Access denied for this factory unit');
  }

  if (user.brandId !== null && brand && brand.id !== user.brandId) {
    throw new AppError(403, 'FORBIDDEN_BRAND_SCOPE', 'Access denied for this brand');
  }

  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const offset = (page - 1) * limit;

  const countsQb = AppDataSource.getRepository(CommunicationUnitDispatch)
    .createQueryBuilder('d')
    .innerJoin('d.communication', 'c')
    .leftJoin('c.model', 'm')
    .select('d.status', 'status')
    .addSelect('COUNT(*)::int', 'count');

  const listQb = createLeanDispatchQueryBuilder();

  if (effectiveUnitId !== null) {
    countsQb.andWhere('d.factoryUnitId = :effectiveUnitId', { effectiveUnitId });
    listQb.andWhere('d.factoryUnitId = :effectiveUnitId', { effectiveUnitId });
  }

  if (effectiveBrandId !== null) {
    countsQb.andWhere('c.brandId = :effectiveBrandId', { effectiveBrandId });
    listQb.andWhere('c.brandId = :effectiveBrandId', { effectiveBrandId });
  }

  if (query.search) {
    applyCommunicationSearchFilter(countsQb, query.search);
    applyCommunicationSearchFilter(listQb, query.search);
  }

  if (query.status) {
    listQb.andWhere('d.status = :status', { status: query.status });
  }

  countsQb.groupBy('d.status');

  listQb
    .orderBy('d.approvedAt', 'DESC', 'NULLS LAST')
    .addOrderBy('c.createdAt', 'DESC')
    .addOrderBy('d.id', 'DESC')
    .offset(offset)
    .limit(limit);

  const [groupedCounts, dispatches, total] = await Promise.all([
    countsQb.getRawMany<{ status: DispatchStatus; count: number }>(),
    listQb.getMany(),
    listQb.getCount(),
  ]);

  const countsByStatus: Record<DispatchStatus, number> = {
    [DispatchStatus.PENDING_PCP]: 0,
    [DispatchStatus.NEEDS_REVIEW]: 0,
    [DispatchStatus.MISSING_DE_PARA]: 0,
    [DispatchStatus.ACTIVE]: 0,
    [DispatchStatus.ARCHIVED]: 0,
  };

  for (const row of groupedCounts) {
    if (row.status in countsByStatus) {
      countsByStatus[row.status] = Number(row.count);
    }
  }

  const items = await hydrateDispatchCards(dispatches);

  return {
    countsByStatus,
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Manually approves a dispatch to ACTIVE (requires >= 1 DE/PARA change block) and broadcasts SSE after commit.
 */
export async function approveDispatch(
  user: AuthenticatedUser,
  dispatchId: number,
  input: ApproveDispatchInput,
): Promise<{ dispatch: CommunicationCardDto }> {
  await AppDataSource.transaction(async (manager) => {
    const dispatchRepo = manager.getRepository(CommunicationUnitDispatch);
    const changeRepo = manager.getRepository(CommunicationChange);

    const dispatch = await dispatchRepo
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.communication', 'c')
      .where('d.id = :dispatchId', { dispatchId })
      .getOne();

    if (!dispatch) {
      throw new AppError(404, 'DISPATCH_NOT_FOUND', `Dispatch ${dispatchId} not found`);
    }

    assertUserScope(user, dispatch.factoryUnitId, dispatch.communication.brandId);

    if (dispatch.status === DispatchStatus.ARCHIVED) {
      throw new AppError(
        409,
        'DISPATCH_ARCHIVED',
        `Archived dispatch ${dispatchId} cannot be approved`,
      );
    }

    const changeCount = await changeRepo.count({
      where: { communicationId: dispatch.communicationId },
    });

    if (changeCount === 0) {
      throw new AppError(
        422,
        'MISSING_DE_PARA',
        'At least one DE/PARA change block is required before approving',
      );
    }

    dispatch.status = DispatchStatus.ACTIVE;
    dispatch.approverName = user.displayName;
    dispatch.approverEmail = user.email;
    dispatch.approvalType = 'MANUAL';
    dispatch.approvedAt = new Date();

    if (input.adjustedOrders !== undefined) {
      dispatch.adjustedOrders = input.adjustedOrders.map((o) => o.trim()).filter(Boolean);
    }

    if (input.effectiveSchedule !== undefined) {
      dispatch.effectiveSchedule = input.effectiveSchedule?.trim() || null;
    }

    await dispatchRepo.save(dispatch);
  });

  const card = await getDispatchCardById(dispatchId);
  if (!card) {
    throw new AppError(404, 'DISPATCH_NOT_FOUND', `Dispatch ${dispatchId} not found after update`);
  }

  try {
    sseHub.broadcastNewCommunication(card.unit.code, card.brand?.code ?? null, card);
  } catch (error) {
    console.warn('SSE broadcast failed after manual approval:', error);
  }

  return { dispatch: card };
}

/**
 * Replaces DE/PARA blocks for a communication and promotes MISSING_DE_PARA dispatches to PENDING_PCP.
 */
export async function replaceCommunicationChanges(
  user: AuthenticatedUser,
  communicationId: number,
  changes: ChangeBlockInput[],
): Promise<{
  communicationId: number;
  changes: CommunicationChangeDto[];
  movedDispatchesToPendingPcp: number;
}> {
  if (changes.length === 0) {
    throw new AppError(400, 'EMPTY_CHANGES', 'At least one DE/PARA block is required');
  }

  return AppDataSource.transaction(async (manager) => {
    const commRepo = manager.getRepository(Communication);
    const changeRepo = manager.getRepository(CommunicationChange);
    const dispatchRepo = manager.getRepository(CommunicationUnitDispatch);

    const communication = await commRepo.findOne({
      select: ['id', 'brandId'],
      where: { id: communicationId },
    });

    if (!communication) {
      throw new AppError(
        404,
        'COMMUNICATION_NOT_FOUND',
        `Communication ${communicationId} not found`,
      );
    }

    assertUserScope(user, null, communication.brandId);

    if (user.factoryUnitId !== null) {
      const unitDispatchCount = await dispatchRepo.count({
        where: { communicationId, factoryUnitId: user.factoryUnitId },
      });
      if (unitDispatchCount === 0) {
        throw new AppError(403, 'FORBIDDEN_UNIT_SCOPE', 'Access denied for this communication');
      }
    }

    await changeRepo.delete({ communicationId });

    const created = changes.map((item, idx) =>
      changeRepo.create({
        communicationId,
        processName: item.processName?.trim() || null,
        fromText: item.fromText.trim(),
        toText: item.toText.trim(),
        targetSkuCodes: (item.targetSkuCodes ?? []).map((s) => s.trim()).filter(Boolean),
        sortOrder: item.sortOrder ?? idx,
      }),
    );

    const savedChanges = await changeRepo.save(created);

    const updateResult = await dispatchRepo
      .createQueryBuilder()
      .update(CommunicationUnitDispatch)
      .set({ status: DispatchStatus.PENDING_PCP })
      .where('"communicationId" = :communicationId', { communicationId })
      .andWhere('status = :missingStatus', { missingStatus: DispatchStatus.MISSING_DE_PARA })
      .execute();

    return {
      communicationId,
      changes: savedChanges.map((ch) => ({
        id: ch.id,
        processName: ch.processName,
        fromText: ch.fromText,
        toText: ch.toText,
        targetSkuCodes: ch.targetSkuCodes ?? [],
        sortOrder: ch.sortOrder,
      })),
      movedDispatchesToPendingPcp: updateResult.affected ?? 0,
    };
  });
}

/**
 * Archives a dispatch (sets status = ARCHIVED).
 */
export async function archiveDispatch(
  user: AuthenticatedUser,
  dispatchId: number,
): Promise<{ id: number; status: DispatchStatus }> {
  const dispatchRepo = AppDataSource.getRepository(CommunicationUnitDispatch);
  const dispatch = await dispatchRepo
    .createQueryBuilder('d')
    .innerJoinAndSelect('d.communication', 'c')
    .where('d.id = :dispatchId', { dispatchId })
    .getOne();

  if (!dispatch) {
    throw new AppError(404, 'DISPATCH_NOT_FOUND', `Dispatch ${dispatchId} not found`);
  }

  assertUserScope(user, dispatch.factoryUnitId, dispatch.communication.brandId);

  dispatch.status = DispatchStatus.ARCHIVED;
  await dispatchRepo.save(dispatch);

  return {
    id: dispatch.id,
    status: dispatch.status,
  };
}

/**
 * Lists product models with their SKUs in batch (zero N+1) for the QR Code generator.
 */
export async function listAdminModels(
  user: AuthenticatedUser,
  query: AdminModelsQuery,
): Promise<{ items: AdminModelItemDto[]; pagination: PaginationDto }> {
  let brandFilterId = user.brandId;

  if (query.brandCode && query.brandCode.trim().toUpperCase() !== 'MASTER') {
    const brand = await AppDataSource.getRepository(Brand).findOne({
      select: ['id', 'code'],
      where: { code: query.brandCode.trim().toUpperCase() },
    });
    if (!brand) {
      throw new AppError(404, 'BRAND_NOT_FOUND', `Brand "${query.brandCode}" not found`);
    }
    if (user.brandId !== null && user.brandId !== brand.id) {
      throw new AppError(403, 'FORBIDDEN_BRAND_SCOPE', 'Access denied for this brand');
    }
    brandFilterId = brand.id;
  }

  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const offset = (page - 1) * limit;

  const modelQb = AppDataSource.getRepository(ProductModel)
    .createQueryBuilder('m')
    .innerJoinAndSelect('m.brand', 'b')
    .select([
      'm.id',
      'm.brandId',
      'm.erpDescription',
      'm.shortName',
      'm.qrSlug',
      'm.active',
      'b.id',
      'b.code',
      'b.name',
    ]);

  if (brandFilterId !== null) {
    modelQb.andWhere('m.brandId = :brandId', { brandId: brandFilterId });
  }

  if (query.onlyActive !== false) {
    modelQb.andWhere('m.active = true');
  }

  if (query.search) {
    const pattern = `%${query.search.trim()}%`;
    const skuTablePath = AppDataSource.getMetadata(ProductSku).tablePath;
    modelQb.andWhere(
      `(m.shortName ILIKE :pattern OR m.erpDescription ILIKE :pattern OR m.qrSlug ILIKE :pattern OR EXISTS (SELECT 1 FROM ${skuTablePath} ps WHERE ps."modelId" = m.id AND ps."skuCode" ILIKE :pattern))`,
      { pattern },
    );
  }

  modelQb
    .orderBy('m.shortName', 'ASC')
    .addOrderBy('m.id', 'ASC')
    .offset(offset)
    .limit(limit);

  const [models, total] = await Promise.all([modelQb.getMany(), modelQb.getCount()]);

  if (models.length === 0) {
    return {
      items: [],
      pagination: { page, limit, total, totalPages: 0 },
    };
  }

  const modelIds = models.map((m) => m.id);
  const skus = await AppDataSource.getRepository(ProductSku).find({
    select: ['id', 'modelId', 'skuCode', 'combination', 'unitMeasure', 'active'],
    where: { modelId: In(modelIds) },
    order: { skuCode: 'ASC' },
  });

  const skusByModel = new Map<number, AdminModelItemDto['skus']>();
  for (const sku of skus) {
    const list = skusByModel.get(sku.modelId) ?? [];
    list.push({
      id: sku.id,
      skuCode: sku.skuCode,
      combination: sku.combination,
      unitMeasure: sku.unitMeasure,
      active: sku.active,
    });
    skusByModel.set(sku.modelId, list);
  }

  return {
    items: models.map((m) => ({
      id: m.id,
      brandId: m.brandId,
      brand: {
        id: m.brand.id,
        code: m.brand.code,
        name: m.brand.name,
      },
      erpDescription: m.erpDescription,
      shortName: m.shortName,
      qrSlug: m.qrSlug,
      active: m.active,
      skus: skusByModel.get(m.id) ?? [],
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Updates combination / active flag for a catalog ProductSku.
 */
export async function updateProductSku(
  user: AuthenticatedUser,
  skuId: number,
  input: UpdateProductSkuInput,
): Promise<{
  id: number;
  modelId: number;
  skuCode: string;
  combination: string | null;
  unitMeasure: string | null;
  active: boolean;
}> {
  const skuRepo = AppDataSource.getRepository(ProductSku);
  const sku = await skuRepo
    .createQueryBuilder('s')
    .innerJoinAndSelect('s.model', 'm')
    .where('s.id = :skuId', { skuId })
    .getOne();

  if (!sku) {
    throw new AppError(404, 'SKU_NOT_FOUND', `Product SKU ${skuId} not found`);
  }

  assertUserScope(user, null, sku.model.brandId);

  if (input.combination !== undefined) {
    sku.combination = input.combination?.trim() || null;
  }

  if (input.active !== undefined) {
    sku.active = input.active;
  }

  const saved = await skuRepo.save(sku);

  return {
    id: saved.id,
    modelId: saved.modelId,
    skuCode: saved.skuCode,
    combination: saved.combination,
    unitMeasure: saved.unitMeasure,
    active: saved.active,
  };
}

/**
 * Lists ApprovalRules respecting user factoryUnit scope.
 */
export async function listApprovalRules(
  user: AuthenticatedUser,
  factoryUnitId?: number,
): Promise<ApprovalRuleDto[]> {
  if (
    user.factoryUnitId !== null &&
    factoryUnitId !== undefined &&
    user.factoryUnitId !== factoryUnitId
  ) {
    throw new AppError(403, 'FORBIDDEN_UNIT_SCOPE', 'Access denied for this factory unit');
  }

  const qb = AppDataSource.getRepository(ApprovalRule)
    .createQueryBuilder('r')
    .leftJoinAndSelect('r.factoryUnit', 'u')
    .orderBy('r.id', 'ASC');

  const unitScope = user.factoryUnitId ?? factoryUnitId;
  if (unitScope !== undefined && unitScope !== null) {
    qb.where('(r.factoryUnitId = :unitScope OR r.factoryUnitId IS NULL)', { unitScope });
  }

  const rules = await qb.getMany();
  return rules.map((r) => ({
    id: r.id,
    factoryUnitId: r.factoryUnitId,
    unitCode: r.factoryUnit?.code ?? null,
    ruleType: r.ruleType,
    approverIdentifier: r.approverIdentifier,
    displayName: r.displayName,
    active: r.active,
  }));
}

export async function createApprovalRule(
  user: AuthenticatedUser,
  input: CreateApprovalRuleInput,
): Promise<ApprovalRuleDto> {
  const targetUnitId = input.factoryUnitId ?? user.factoryUnitId ?? null;
  assertUserScope(user, targetUnitId, null);

  if (targetUnitId !== null) {
    const unitExists = await AppDataSource.getRepository(FactoryUnit).findOne({
      select: ['id', 'code'],
      where: { id: targetUnitId },
    });
    if (!unitExists) {
      throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit ${targetUnitId} not found`);
    }
  }

  const repo = AppDataSource.getRepository(ApprovalRule);
  const created = repo.create({
    factoryUnitId: targetUnitId,
    ruleType: input.ruleType,
    approverIdentifier: input.approverIdentifier.trim(),
    displayName: input.displayName?.trim() || null,
    active: input.active ?? true,
  });

  const saved = await repo.save(created);
  const full = await repo.findOne({
    where: { id: saved.id },
    relations: { factoryUnit: true },
  });

  return {
    id: saved.id,
    factoryUnitId: saved.factoryUnitId,
    unitCode: full?.factoryUnit?.code ?? null,
    ruleType: saved.ruleType,
    approverIdentifier: saved.approverIdentifier,
    displayName: saved.displayName,
    active: saved.active,
  };
}

export async function updateApprovalRule(
  user: AuthenticatedUser,
  ruleId: number,
  input: UpdateApprovalRuleInput,
): Promise<ApprovalRuleDto> {
  const repo = AppDataSource.getRepository(ApprovalRule);
  const rule = await repo.findOne({
    where: { id: ruleId },
    relations: { factoryUnit: true },
  });

  if (!rule) {
    throw new AppError(404, 'APPROVAL_RULE_NOT_FOUND', `Approval rule ${ruleId} not found`);
  }

  assertUserScope(user, rule.factoryUnitId, null);

  if (input.factoryUnitId !== undefined) {
    assertUserScope(user, input.factoryUnitId, null);
    if (input.factoryUnitId !== null) {
      const unitExists = await AppDataSource.getRepository(FactoryUnit).findOne({
        select: ['id'],
        where: { id: input.factoryUnitId },
      });
      if (!unitExists) {
        throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit ${input.factoryUnitId} not found`);
      }
    }
    rule.factoryUnitId = input.factoryUnitId;
  }

  if (input.ruleType !== undefined) {
    rule.ruleType = input.ruleType;
  }

  if (input.approverIdentifier !== undefined) {
    rule.approverIdentifier = input.approverIdentifier.trim();
  }

  if (input.displayName !== undefined) {
    rule.displayName = input.displayName?.trim() || null;
  }

  if (input.active !== undefined) {
    rule.active = input.active;
  }

  const saved = await repo.save(rule);
  const full = await repo.findOne({
    where: { id: saved.id },
    relations: { factoryUnit: true },
  });

  return {
    id: saved.id,
    factoryUnitId: saved.factoryUnitId,
    unitCode: full?.factoryUnit?.code ?? null,
    ruleType: saved.ruleType,
    approverIdentifier: saved.approverIdentifier,
    displayName: saved.displayName,
    active: saved.active,
  };
}
