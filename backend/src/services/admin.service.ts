import { In } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import {
  ApprovalRule,
  ApprovalRuleType,
  AuditAction,
  Brand,
  Communication,
  CommunicationChange,
  CommunicationUnitDispatch,
  DispatchStatus,
  FactoryUnit,
  ProductModel,
  ProductSku,
  UserAccessScope,
  UserRole,
} from '../entities';
import { AuthenticatedUser } from '../middlewares/auth.middleware';
import { AppError } from '../middlewares/errorHandler.middleware';
import { logAudit } from './audit.service';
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

  void logAudit({
    action: AuditAction.DISPATCH_APPROVED,
    entityType: 'CommunicationUnitDispatch',
    entityId: dispatchId,
    actorName: user.displayName,
    actorEmail: user.email,
    factoryUnitCode: card.unit.code,
    summary: `Comunicado #${dispatchId} (${card.model?.shortName ?? card.subject}) liberado para ${card.unit.code}`,
  });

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

    void logAudit({
      action: AuditAction.DE_PARA_UPDATED,
      entityType: 'Communication',
      entityId: communicationId,
      actorName: user.displayName,
      actorEmail: user.email,
      summary: `DE/PARA atualizado no comunicado #${communicationId} (${savedChanges.length} ${savedChanges.length === 1 ? 'bloco' : 'blocos'})`,
    });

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
    .leftJoinAndSelect('d.factoryUnit', 'u')
    .where('d.id = :dispatchId', { dispatchId })
    .getOne();

  if (!dispatch) {
    throw new AppError(404, 'DISPATCH_NOT_FOUND', `Dispatch ${dispatchId} not found`);
  }

  assertUserScope(user, dispatch.factoryUnitId, dispatch.communication.brandId);

  dispatch.status = DispatchStatus.ARCHIVED;
  await dispatchRepo.save(dispatch);

  void logAudit({
    action: AuditAction.DISPATCH_ARCHIVED,
    entityType: 'CommunicationUnitDispatch',
    entityId: dispatch.id,
    actorName: user.displayName,
    actorEmail: user.email,
    factoryUnitCode: dispatch.factoryUnit?.code ?? null,
    summary: `Comunicado #${dispatch.id} (${dispatch.communication.subject}) arquivado`,
  });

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

  const unitCode = full?.factoryUnit?.code ?? null;

  void logAudit({
    action: AuditAction.RULE_CREATED,
    entityType: 'ApprovalRule',
    entityId: saved.id,
    actorName: user.displayName,
    actorEmail: user.email,
    factoryUnitCode: unitCode,
    summary: `Regra ${saved.ruleType} criada para ${saved.approverIdentifier} (${unitCode ?? 'GLOBAL'})`,
  });

  return {
    id: saved.id,
    factoryUnitId: saved.factoryUnitId,
    unitCode,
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

  const unitCode = full?.factoryUnit?.code ?? null;
  const statusWord =
    input.active !== undefined ? (saved.active ? 'ativada' : 'desativada') : 'atualizada';

  void logAudit({
    action: AuditAction.RULE_TOGGLED,
    entityType: 'ApprovalRule',
    entityId: saved.id,
    actorName: user.displayName,
    actorEmail: user.email,
    factoryUnitCode: unitCode,
    summary: `Regra ${saved.approverIdentifier} (${unitCode ?? 'GLOBAL'}) ${statusWord}`,
  });

  return {
    id: saved.id,
    factoryUnitId: saved.factoryUnitId,
    unitCode,
    ruleType: saved.ruleType,
    approverIdentifier: saved.approverIdentifier,
    displayName: saved.displayName,
    active: saved.active,
  };
}


export interface AdminUsersQuery {
  search?: string;
  role?: UserRole;
  active?: boolean;
  page: number;
  limit: number;
}

export interface AdminUserDto {
  id: number;
  authUserId: string;
  email: string;
  displayName: string;
  role: UserRole;
  factoryUnitId: number | null;
  unitCode: string | null;
  unitName: string | null;
  brandId: number | null;
  brandCode: string | null;
  brandName: string | null;
  active: boolean;
}

export interface CreateAdminUserInput {
  authUserId?: string;
  email: string;
  displayName: string;
  role: UserRole;
  factoryUnitId?: number | null;
  brandId?: number | null;
  active?: boolean;
}

export interface UpdateAdminUserInput {
  email?: string;
  displayName?: string;
  role?: UserRole;
  factoryUnitId?: number | null;
  brandId?: number | null;
  active?: boolean;
}

export interface FactoryUnitAdminDto {
  id: number;
  code: string;
  name: string;
  active: boolean;
  enableRequisitions: boolean;
  aliases: string[];
}

export interface BrandAdminDto {
  id: number;
  code: string;
  name: string;
  active: boolean;
}

export interface AdminSettingsDto {
  units: FactoryUnitAdminDto[];
  brands: BrandAdminDto[];
  approvalRules: ApprovalRuleDto[];
}

export interface UpdateFactoryUnitInput {
  name?: string;
  aliases?: string[];
  active?: boolean;
  enableRequisitions?: boolean;
}

export interface UpdateBrandInput {
  name?: string;
  active?: boolean;
}

function mapAdminUserDto(row: UserAccessScope): AdminUserDto {
  return {
    id: row.id,
    authUserId: row.authUserId,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    factoryUnitId: row.factoryUnitId,
    unitCode: row.factoryUnit?.code ?? null,
    unitName: row.factoryUnit?.name ?? null,
    brandId: row.brandId,
    brandCode: row.brand?.code ?? null,
    brandName: row.brand?.name ?? null,
    active: row.active,
  };
}

/**
 * Lists UserAccessScope records with lean projection and pagination.
 */
export async function listAdminUsers(
  query: AdminUsersQuery,
): Promise<{ items: AdminUserDto[]; pagination: PaginationDto }> {
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const offset = (page - 1) * limit;

  const qb = AppDataSource.getRepository(UserAccessScope)
    .createQueryBuilder('u')
    .leftJoin('u.factoryUnit', 'fu')
    .leftJoin('u.brand', 'b')
    .select([
      'u.id',
      'u.authUserId',
      'u.email',
      'u.displayName',
      'u.role',
      'u.factoryUnitId',
      'u.brandId',
      'u.active',
      'fu.id',
      'fu.code',
      'fu.name',
      'b.id',
      'b.code',
      'b.name',
    ]);

  if (query.role) {
    qb.andWhere('u.role = :role', { role: query.role });
  }

  if (query.active !== undefined) {
    qb.andWhere('u.active = :active', { active: query.active });
  }

  if (query.search?.trim()) {
    const pattern = `%${query.search.trim()}%`;
    qb.andWhere(
      '(u.displayName ILIKE :pattern OR u.email ILIKE :pattern OR u.authUserId ILIKE :pattern)',
      { pattern },
    );
  }

  qb.orderBy('u.displayName', 'ASC').addOrderBy('u.id', 'ASC').offset(offset).limit(limit);

  const [rows, total] = await Promise.all([qb.getMany(), qb.getCount()]);

  return {
    items: rows.map(mapAdminUserDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Creates a new UserAccessScope and logs the action.
 */
export async function createAdminUser(
  actor: AuthenticatedUser,
  input: CreateAdminUserInput,
): Promise<AdminUserDto> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedAuthId = (input.authUserId?.trim() || normalizedEmail).toLowerCase();
  const factoryUnitId = input.factoryUnitId ?? null;
  const brandId = input.brandId ?? null;

  const userRepo = AppDataSource.getRepository(UserAccessScope);

  const [existingAuth, existingEmail, unit, brand] = await Promise.all([
    userRepo.findOne({ select: ['id'], where: { authUserId: normalizedAuthId } }),
    userRepo.findOne({ select: ['id'], where: { email: normalizedEmail } }),
    factoryUnitId !== null
      ? AppDataSource.getRepository(FactoryUnit).findOne({
          select: ['id', 'code'],
          where: { id: factoryUnitId },
        })
      : Promise.resolve(null),
    brandId !== null
      ? AppDataSource.getRepository(Brand).findOne({
          select: ['id', 'code'],
          where: { id: brandId },
        })
      : Promise.resolve(null),
  ]);

  if (existingAuth || existingEmail) {
    throw new AppError(409, 'USER_ALREADY_EXISTS', 'User with this email or authUserId already exists');
  }

  if (factoryUnitId !== null && !unit) {
    throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit ${factoryUnitId} not found`);
  }

  if (brandId !== null && !brand) {
    throw new AppError(404, 'BRAND_NOT_FOUND', `Brand ${brandId} not found`);
  }

  const created = userRepo.create({
    authUserId: normalizedAuthId,
    email: normalizedEmail,
    displayName: input.displayName.trim(),
    role: input.role,
    factoryUnitId,
    brandId,
    active: input.active ?? true,
  });

  const saved = await userRepo.save(created);
  const full = await userRepo.findOne({
    where: { id: saved.id },
    relations: { factoryUnit: true, brand: true },
  });

  void logAudit({
    action: AuditAction.USER_CREATED,
    entityType: 'UserAccessScope',
    entityId: saved.id,
    actorName: actor.displayName,
    actorEmail: actor.email,
    factoryUnitCode: unit?.code ?? null,
    summary: `Usuário ${saved.displayName} (${saved.email}) cadastrado como ${saved.role}`,
  });

  return mapAdminUserDto(full ?? saved);
}

/**
 * Updates a UserAccessScope (role, unit/brand scope, active) with self-lockout protection.
 */
export async function updateAdminUser(
  actor: AuthenticatedUser,
  userId: number,
  input: UpdateAdminUserInput,
): Promise<AdminUserDto> {
  const userRepo = AppDataSource.getRepository(UserAccessScope);
  const existing = await userRepo.findOne({
    where: { id: userId },
    relations: { factoryUnit: true, brand: true },
  });

  if (!existing) {
    throw new AppError(404, 'USER_NOT_FOUND', `User ${userId} not found`);
  }

  if (
    existing.authUserId === actor.authUserId &&
    (input.active === false || (input.role !== undefined && input.role !== UserRole.MASTER))
  ) {
    throw new AppError(
      400,
      'CANNOT_LOCKOUT_SELF',
      'You cannot deactivate or downgrade your own MASTER account',
    );
  }

  if (input.email !== undefined) {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (normalizedEmail !== existing.email) {
      const dup = await userRepo.findOne({ select: ['id'], where: { email: normalizedEmail } });
      if (dup && dup.id !== existing.id) {
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'Another user already uses this email');
      }
      existing.email = normalizedEmail;
    }
  }

  if (input.displayName !== undefined) {
    existing.displayName = input.displayName.trim();
  }

  if (input.role !== undefined) {
    existing.role = input.role;
  }

  if (input.factoryUnitId !== undefined) {
    if (input.factoryUnitId !== null) {
      const unitExists = await AppDataSource.getRepository(FactoryUnit).findOne({
        select: ['id'],
        where: { id: input.factoryUnitId },
      });
      if (!unitExists) {
        throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit ${input.factoryUnitId} not found`);
      }
    }
    existing.factoryUnitId = input.factoryUnitId;
  }

  if (input.brandId !== undefined) {
    if (input.brandId !== null) {
      const brandExists = await AppDataSource.getRepository(Brand).findOne({
        select: ['id'],
        where: { id: input.brandId },
      });
      if (!brandExists) {
        throw new AppError(404, 'BRAND_NOT_FOUND', `Brand ${input.brandId} not found`);
      }
    }
    existing.brandId = input.brandId;
  }

  if (input.active !== undefined) {
    existing.active = input.active;
  }

  const saved = await userRepo.save(existing);
  const full = await userRepo.findOne({
    where: { id: saved.id },
    relations: { factoryUnit: true, brand: true },
  });

  const dto = mapAdminUserDto(full ?? saved);

  void logAudit({
    action: AuditAction.USER_UPDATED,
    entityType: 'UserAccessScope',
    entityId: saved.id,
    actorName: actor.displayName,
    actorEmail: actor.email,
    factoryUnitCode: dto.unitCode,
    summary: `Usuário ${dto.displayName} (${dto.role}) atualizado — ${dto.active ? 'Ativo' : 'Inativo'}`,
  });

  return dto;
}

/**
 * Aggregated settings endpoint returning units, brands, and approvalRules in a single request.
 */
export async function getAdminSettings(actor: AuthenticatedUser): Promise<AdminSettingsDto> {
  const [units, brands, approvalRules] = await Promise.all([
    AppDataSource.getRepository(FactoryUnit).find({
      select: ['id', 'code', 'name', 'active', 'enableRequisitions', 'aliases'],
      order: { code: 'ASC' },
    }),
    AppDataSource.getRepository(Brand).find({
      select: ['id', 'code', 'name', 'active'],
      order: { name: 'ASC' },
    }),
    listApprovalRules(actor),
  ]);

  return {
    units: units.map((u) => ({
      id: u.id,
      code: u.code,
      name: u.name,
      active: u.active,
      enableRequisitions: u.enableRequisitions,
      aliases: u.aliases ?? [],
    })),
    brands: brands.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      active: b.active,
    })),
    approvalRules,
  };
}

/**
 * Updates FactoryUnit settings (name, aliases, active, enableRequisitions).
 */
export async function updateFactoryUnit(
  actor: AuthenticatedUser,
  unitId: number,
  input: UpdateFactoryUnitInput,
): Promise<FactoryUnitAdminDto> {
  const repo = AppDataSource.getRepository(FactoryUnit);
  const unit = await repo.findOne({ where: { id: unitId } });

  if (!unit) {
    throw new AppError(404, 'UNIT_NOT_FOUND', `Factory unit ${unitId} not found`);
  }

  if (input.name !== undefined) {
    unit.name = input.name.trim();
  }

  if (input.aliases !== undefined) {
    const normalized = Array.from(
      new Set(input.aliases.map((a) => a.trim().toUpperCase()).filter(Boolean)),
    );
    unit.aliases = normalized;
  }

  if (input.active !== undefined) {
    unit.active = input.active;
  }

  if (input.enableRequisitions !== undefined) {
    unit.enableRequisitions = input.enableRequisitions;
  }

  const saved = await repo.save(unit);

  void logAudit({
    action: AuditAction.UNIT_UPDATED,
    entityType: 'FactoryUnit',
    entityId: saved.id,
    actorName: actor.displayName,
    actorEmail: actor.email,
    factoryUnitCode: saved.code,
    summary: `Unidade ${saved.code} (${saved.name}) atualizada — ${saved.active ? 'Ativa' : 'Inativa'}`,
  });

  return {
    id: saved.id,
    code: saved.code,
    name: saved.name,
    active: saved.active,
    enableRequisitions: saved.enableRequisitions,
    aliases: saved.aliases ?? [],
  };
}

/**
 * Updates Brand settings (name, active).
 */
export async function updateBrand(
  actor: AuthenticatedUser,
  brandId: number,
  input: UpdateBrandInput,
): Promise<BrandAdminDto> {
  const repo = AppDataSource.getRepository(Brand);
  const brand = await repo.findOne({ where: { id: brandId } });

  if (!brand) {
    throw new AppError(404, 'BRAND_NOT_FOUND', `Brand ${brandId} not found`);
  }

  if (input.name !== undefined) {
    brand.name = input.name.trim();
  }

  if (input.active !== undefined) {
    brand.active = input.active;
  }

  const saved = await repo.save(brand);

  void logAudit({
    action: AuditAction.BRAND_UPDATED,
    entityType: 'Brand',
    entityId: saved.id,
    actorName: actor.displayName,
    actorEmail: actor.email,
    summary: `Marca ${saved.code} (${saved.name}) atualizada — ${saved.active ? 'Ativa' : 'Inativa'}`,
  });

  return {
    id: saved.id,
    code: saved.code,
    name: saved.name,
    active: saved.active,
  };
}
