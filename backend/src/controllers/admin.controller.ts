import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ApprovalRuleType, DispatchStatus, UserRole } from '../entities';
import {
  approveDispatch,
  archiveDispatch,
  createAdminUser,
  createApprovalRule,
  getAdminSettings,
  listAdminDispatches,
  listAdminModels,
  listAdminUsers,
  listApprovalRules,
  replaceCommunicationChanges,
  updateAdminUser,
  updateApprovalRule,
  updateBrand,
  updateFactoryUnit,
  updateProductSku,
} from '../services/admin.service';
import { listAuditHistory } from '../services/audit.service';

function getRouteParam(req: Request, key: string): string {
  const raw = req.params[key];
  return Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
}

const positiveIntParamSchema = z.coerce.number().int().positive();

const adminDispatchesQuerySchema = z
  .object({
    unitCode: z.string().trim().min(1).max(20).optional(),
    brandCode: z.string().trim().min(1).max(30).optional(),
    status: z.nativeEnum(DispatchStatus).optional(),
    search: z.string().trim().max(150).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const approveDispatchBodySchema = z
  .object({
    adjustedOrders: z.array(z.string().trim().min(1).max(60)).max(200).optional(),
    effectiveSchedule: z.string().trim().max(255).nullable().optional(),
  })
  .strict()
  .default({});

const changeBlockSchema = z
  .object({
    processName: z.string().trim().max(150).nullable().optional(),
    fromText: z.string().trim().min(1),
    toText: z.string().trim().min(1),
    targetSkuCodes: z.array(z.string().trim().min(1).max(60)).optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

const replaceChangesBodySchema = z
  .object({
    changes: z.array(changeBlockSchema).min(1),
  })
  .strict();

const adminModelsQuerySchema = z
  .object({
    brandCode: z.string().trim().min(1).max(30).optional(),
    search: z.string().trim().max(150).optional(),
    onlyActive: z
      .enum(['true', 'false', '1', '0'])
      .optional()
      .transform((v) => (v === undefined ? true : v === 'true' || v === '1')),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

const updateSkuBodySchema = z
  .object({
    combination: z.string().trim().max(255).nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.combination !== undefined || data.active !== undefined, {
    message: 'At least one field (combination or active) must be provided',
  });

const listApprovalRulesQuerySchema = z
  .object({
    factoryUnitId: z.coerce.number().int().positive().optional(),
  })
  .strict();

const createApprovalRuleBodySchema = z
  .object({
    factoryUnitId: z.number().int().positive().nullable().optional(),
    ruleType: z.nativeEnum(ApprovalRuleType),
    approverIdentifier: z.string().trim().min(1).max(150),
    displayName: z.string().trim().max(150).nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

const updateApprovalRuleBodySchema = z
  .object({
    factoryUnitId: z.number().int().positive().nullable().optional(),
    ruleType: z.nativeEnum(ApprovalRuleType).optional(),
    approverIdentifier: z.string().trim().min(1).max(150).optional(),
    displayName: z.string().trim().max(150).nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const adminUsersQuerySchema = z
  .object({
    search: z.string().trim().max(150).optional(),
    role: z.nativeEnum(UserRole).optional(),
    active: z
      .enum(['true', 'false', '1', '0'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true' || v === '1')),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict();

export const createAdminUserBodySchema = z
  .object({
    authUserId: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().email().max(255),
    displayName: z.string().trim().min(2).max(150),
    role: z.nativeEnum(UserRole),
    factoryUnitId: z.number().int().positive().nullable().optional(),
    brandId: z.number().int().positive().nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateAdminUserBodySchema = z
  .object({
    email: z.string().trim().email().max(255).optional(),
    displayName: z.string().trim().min(2).max(150).optional(),
    role: z.nativeEnum(UserRole).optional(),
    factoryUnitId: z.number().int().positive().nullable().optional(),
    brandId: z.number().int().positive().nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateFactoryUnitBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    aliases: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    active: z.boolean().optional(),
    enableRequisitions: z.boolean().optional(),
  })
  .strict();

export const updateBrandBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const adminHistoryQuerySchema = z
  .object({
    action: z.string().trim().min(1).max(60).optional(),
    unitCode: z.string().trim().min(1).max(20).optional(),
    search: z.string().trim().max(150).optional(),
    startDate: z.string().datetime({ offset: true }).optional().or(z.string().date().optional()),
    endDate: z.string().datetime({ offset: true }).optional().or(z.string().date().optional()),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(15),
  })
  .strict();

export async function handleListAdminDispatches(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = adminDispatchesQuerySchema.parse(req.query);
    const result = await listAdminDispatches(req.user!, query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleApproveDispatch(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const dispatchId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = approveDispatchBodySchema.parse(req.body ?? {});
    const result = await approveDispatch(req.user!, dispatchId, body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleReplaceCommunicationChanges(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const communicationId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = replaceChangesBodySchema.parse(req.body);
    const result = await replaceCommunicationChanges(
      req.user!,
      communicationId,
      body.changes,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleArchiveDispatch(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const dispatchId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const result = await archiveDispatch(req.user!, dispatchId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleListAdminModels(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = adminModelsQuerySchema.parse(req.query);
    const result = await listAdminModels(req.user!, query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateProductSku(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const skuId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = updateSkuBodySchema.parse(req.body);
    const result = await updateProductSku(req.user!, skuId, body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleListApprovalRules(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = listApprovalRulesQuerySchema.parse(req.query);
    const rules = await listApprovalRules(req.user!, query.factoryUnitId);
    res.status(200).json({ items: rules });
  } catch (error) {
    next(error);
  }
}

export async function handleCreateApprovalRule(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = createApprovalRuleBodySchema.parse(req.body);
    const created = await createApprovalRule(req.user!, body);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateApprovalRule(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const ruleId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = updateApprovalRuleBodySchema.parse(req.body);
    const updated = await updateApprovalRule(req.user!, ruleId, body);
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}


export async function handleListAdminUsers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = adminUsersQuerySchema.parse(req.query);
    const result = await listAdminUsers(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleCreateAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = createAdminUserBodySchema.parse(req.body);
    const created = await createAdminUser(req.user!, body);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = updateAdminUserBodySchema.parse(req.body);
    const updated = await updateAdminUser(req.user!, userId, body);
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

export async function handleGetAdminSettings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const settings = await getAdminSettings(req.user!);
    res.status(200).json(settings);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateFactoryUnit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const unitId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = updateFactoryUnitBodySchema.parse(req.body);
    const updated = await updateFactoryUnit(req.user!, unitId, body);
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateBrand(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const brandId = positiveIntParamSchema.parse(getRouteParam(req, 'id'));
    const body = updateBrandBodySchema.parse(req.body);
    const updated = await updateBrand(req.user!, brandId, body);
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

export async function handleListAdminHistory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = adminHistoryQuerySchema.parse(req.query);
    const result = await listAuditHistory(req.user!, query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
