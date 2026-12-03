import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ApprovalRuleType, DispatchStatus } from '../entities';
import {
  approveDispatch,
  archiveDispatch,
  createApprovalRule,
  listAdminDispatches,
  listAdminModels,
  listApprovalRules,
  replaceCommunicationChanges,
  updateApprovalRule,
  updateProductSku,
} from '../services/admin.service';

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
