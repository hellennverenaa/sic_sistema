import { In } from 'typeorm';
import { z } from 'zod';
import { AppDataSource } from '../config/data-source';
import {
  ApprovalRule,
  Brand,
  Communication,
  CommunicationAttachment,
  CommunicationChange,
  CommunicationSku,
  CommunicationUnitDispatch,
  DispatchStatus,
  FactoryUnit,
  ProductSku,
} from '../entities';
import { AppError } from '../middlewares/errorHandler.middleware';
import {
  computeAllUnitsResolved,
  evaluateUnitDispatch,
} from './approvalEngine.service';
import { getDispatchCardById } from './communicationQuery.service';
import {
  parseEmail,
  ParserFactoryUnit,
  ParserProductSku,
} from './emailParser.service';
import { sseHub } from './sseHub.service';
import {
  deleteStoredFiles,
  saveBase64Attachment,
  StoredAttachmentResult,
} from './storage.service';

export const gmailReplySchema = z
  .object({
    senderName: z.string().min(1).max(180),
    senderEmail: z.string().email().max(255),
    body: z.string().min(1),
    receivedAt: z.string().datetime({ offset: true }).optional().or(z.string().optional()),
  })
  .strict();

export const gmailAttachmentSchema = z
  .object({
    fileName: z.string().min(1).max(255),
    mimeType: z.string().min(1).max(120),
    contentBase64: z.string().min(1),
    isInline: z.boolean().optional().default(false),
  })
  .strict();

export const gmailWebhookPayloadSchema = z
  .object({
    gmailThreadId: z.string().min(1).max(120),
    subject: z.string().min(1).max(500),
    body: z.string().min(1),
    senderName: z.string().min(1).max(180).optional(),
    senderEmail: z.string().email().max(255).optional(),
    from: z.string().min(1).max(300).optional(),
    replies: z.array(gmailReplySchema).optional().default([]),
    attachments: z.array(gmailAttachmentSchema).optional().default([]),
  })
  .strict();

export type GmailWebhookPayload = z.infer<typeof gmailWebhookPayloadSchema>;

export interface DispatchSummaryDto {
  id: number;
  factoryUnitId: number;
  unitCode: string;
  status: DispatchStatus;
  effectiveSchedule: string | null;
  approverName: string | null;
  approverEmail: string | null;
  approvalType: string | null;
  adjustedOrders: string[];
  approvedAt: string | null;
}

export interface GmailWebhookResponseDto {
  communicationId: number;
  dispatches: DispatchSummaryDto[];
  allUnitsResolved: boolean;
}

function toDispatchDto(
  dispatch: CommunicationUnitDispatch,
  unitCodeById: Map<number, string>,
): DispatchSummaryDto {
  return {
    id: dispatch.id,
    factoryUnitId: dispatch.factoryUnitId,
    unitCode: unitCodeById.get(dispatch.factoryUnitId) ?? String(dispatch.factoryUnitId),
    status: dispatch.status,
    effectiveSchedule: dispatch.effectiveSchedule,
    approverName: dispatch.approverName,
    approverEmail: dispatch.approverEmail,
    approvalType: dispatch.approvalType,
    adjustedOrders: dispatch.adjustedOrders ?? [],
    approvedAt: dispatch.approvedAt ? dispatch.approvedAt.toISOString() : null,
  };
}

/**
 * Processes an incoming Gmail thread webhook idempotently inside a database transaction.
 */
export async function ingestGmailThread(
  payload: GmailWebhookPayload,
): Promise<GmailWebhookResponseDto> {
  const [factoryUnits, brands, approvalRules, existingComm] = await Promise.all([
    AppDataSource.getRepository(FactoryUnit).find({ where: { active: true } }),
    AppDataSource.getRepository(Brand).find({ where: { active: true } }),
    AppDataSource.getRepository(ApprovalRule).find({ where: { active: true } }),
    AppDataSource.getRepository(Communication).findOne({
      where: { gmailThreadId: payload.gmailThreadId },
      relations: { changes: true, dispatches: true },
    }),
  ]);

  const unitById = new Map<number, ParserFactoryUnit>(
    factoryUnits.map((u) => [
      u.id,
      { id: u.id, code: u.code, name: u.name, aliases: u.aliases ?? [] },
    ]),
  );
  const unitCodeById = new Map<number, string>(factoryUnits.map((u) => [u.id, u.code]));

  // Idempotent update path for already-ingested threads
  if (existingComm) {
    const { dispatches: updatedDispatches, newlyActiveIds } =
      await AppDataSource.transaction(async (manager) => {
        const dispatchRepo = manager.getRepository(CommunicationUnitDispatch);
        const hasDePara = (existingComm.changes?.length ?? 0) > 0;
        const allUnitsInThread = existingComm.dispatches
          .map((d) => unitById.get(d.factoryUnitId))
          .filter((u): u is ParserFactoryUnit => Boolean(u));

        const toSave: CommunicationUnitDispatch[] = [];
        const activatedIds: number[] = [];

        for (const dispatch of existingComm.dispatches) {
          if (
            dispatch.status === DispatchStatus.ACTIVE ||
            dispatch.status === DispatchStatus.ARCHIVED
          ) {
            continue;
          }

          const unit = unitById.get(dispatch.factoryUnitId);
          if (!unit) continue;

          const evaluated = evaluateUnitDispatch({
            unit,
            allUnitsInThread,
            hasDePara,
            replies: payload.replies,
            rules: approvalRules,
          });

          dispatch.status = evaluated.status;
          dispatch.approverName = evaluated.approverName;
          dispatch.approverEmail = evaluated.approverEmail;
          dispatch.approvalType = evaluated.approvalType;
          dispatch.lastReplySnippet = evaluated.lastReplySnippet;
          dispatch.adjustedOrders = evaluated.adjustedOrders;
          dispatch.approvedAt = evaluated.approvedAt;
          toSave.push(dispatch);

          if (evaluated.status === DispatchStatus.ACTIVE) {
            activatedIds.push(dispatch.id);
          }
        }

        if (toSave.length > 0) {
          await dispatchRepo.save(toSave);
        }

        return {
          dispatches: existingComm.dispatches,
          newlyActiveIds: activatedIds,
        };
      });

    if (newlyActiveIds.length > 0) {
      await broadcastActivatedDispatches(newlyActiveIds);
    }

    const dtos = updatedDispatches.map((d) => toDispatchDto(d, unitCodeById));
    return {
      communicationId: existingComm.id,
      dispatches: dtos,
      allUnitsResolved: computeAllUnitsResolved(updatedDispatches),
    };
  }

  // First pass parse without catalog map to discover SKU codes for batch lookup
  const initialParse = parseEmail(
    {
      subject: payload.subject,
      body: payload.body,
      senderName: payload.senderName,
      senderEmail: payload.senderEmail,
      from: payload.from,
    },
    { factoryUnits, brands },
  );

  if (initialParse.units.length === 0) {
    throw new AppError(
      422,
      'NO_TARGET_UNITS',
      'Could not identify any active factory unit in subject or body',
    );
  }

  const skuCodes = initialParse.skus.map((s) => s.skuCode);
  const productSkusByCode = new Map<string, ParserProductSku>();
  const catalogEntitiesByCode = new Map<string, ProductSku>();

  if (skuCodes.length > 0) {
    const catalogSkus = await AppDataSource.getRepository(ProductSku).find({
      where: { skuCode: In(skuCodes) },
      relations: { model: true },
    });

    for (const sku of catalogSkus) {
      catalogEntitiesByCode.set(sku.skuCode, sku);
      productSkusByCode.set(sku.skuCode, {
        id: sku.id,
        skuCode: sku.skuCode,
        combination: sku.combination,
        modelId: sku.modelId,
        brandId: sku.model.brandId,
        modelName: sku.model.shortName || sku.model.erpDescription,
      });
    }
  }

  const parsed = parseEmail(
    {
      subject: payload.subject,
      body: payload.body,
      senderName: payload.senderName,
      senderEmail: payload.senderEmail,
      from: payload.from,
    },
    { factoryUnits, brands, productSkusByCode },
  );

  // Persist attachments to disk before opening DB transaction; clean up on rollback
  const storedAttachments: StoredAttachmentResult[] = [];
  try {
    for (const att of payload.attachments) {
      const saved = await saveBase64Attachment(att);
      storedAttachments.push(saved);
    }

    const result = await AppDataSource.transaction(async (manager) => {
      const commRepo = manager.getRepository(Communication);
      const changeRepo = manager.getRepository(CommunicationChange);
      const skuRepo = manager.getRepository(CommunicationSku);
      const productSkuRepo = manager.getRepository(ProductSku);
      const attachmentRepo = manager.getRepository(CommunicationAttachment);
      const dispatchRepo = manager.getRepository(CommunicationUnitDispatch);

      const communication = await commRepo.save(
        commRepo.create({
          gmailThreadId: payload.gmailThreadId,
          brandId: parsed.brandId,
          modelId: parsed.modelId,
          rawModelName: parsed.rawModelName,
          projectCode: parsed.projectCode,
          operation: parsed.operation,
          subject: payload.subject,
          rawBody: payload.body,
          combinationScope: parsed.combinationScope,
          senderName: parsed.senderName,
          senderEmail: parsed.senderEmail,
          evaluationMatrix: parsed.evaluationMatrix,
        }),
      );

      if (parsed.changes.length > 0) {
        await changeRepo.save(
          parsed.changes.map((change) =>
            changeRepo.create({
              communicationId: communication.id,
              processName: change.processName,
              fromText: change.fromText,
              toText: change.toText,
              targetSkuCodes: change.targetSkuCodes,
              sortOrder: change.sortOrder,
            }),
          ),
        );
      }

      if (parsed.skus.length > 0) {
        await skuRepo.save(
          parsed.skus.map((sku) =>
            skuRepo.create({
              communicationId: communication.id,
              productSkuId: sku.productSkuId,
              skuCode: sku.skuCode,
              combinationLabel: sku.combinationLabel,
            }),
          ),
        );

        const skusToEnrich: ProductSku[] = [];
        for (const sku of parsed.skus) {
          if (sku.needsCombinationEnrichment && sku.combinationLabel) {
            const catalogEntity = catalogEntitiesByCode.get(sku.skuCode);
            if (catalogEntity && !catalogEntity.combination) {
              catalogEntity.combination = sku.combinationLabel;
              skusToEnrich.push(catalogEntity);
            }
          }
        }
        if (skusToEnrich.length > 0) {
          await productSkuRepo.save(skusToEnrich);
        }
      }

      if (storedAttachments.length > 0) {
        await attachmentRepo.save(
          storedAttachments.map((att) =>
            attachmentRepo.create({
              communicationId: communication.id,
              originalName: att.originalName,
              storedName: att.storedName,
              mimeType: att.mimeType,
              sizeBytes: att.sizeBytes,
              storagePath: att.storagePath,
              isInline: att.isInline,
            }),
          ),
        );
      }

      const allUnitsInThread = parsed.units
        .map((u) => unitById.get(u.factoryUnitId))
        .filter((u): u is ParserFactoryUnit => Boolean(u));

      const dispatchesToInsert = parsed.units.map((targetUnit) => {
        const unit = unitById.get(targetUnit.factoryUnitId)!;
        const evaluated = evaluateUnitDispatch({
          unit,
          allUnitsInThread,
          hasDePara: parsed.hasDePara,
          replies: payload.replies,
          rules: approvalRules,
        });

        return dispatchRepo.create({
          communicationId: communication.id,
          factoryUnitId: targetUnit.factoryUnitId,
          status: evaluated.status,
          effectiveSchedule: targetUnit.effectiveSchedule,
          approverName: evaluated.approverName,
          approverEmail: evaluated.approverEmail,
          approvalType: evaluated.approvalType,
          lastReplySnippet: evaluated.lastReplySnippet,
          adjustedOrders: evaluated.adjustedOrders,
          approvedAt: evaluated.approvedAt,
        });
      });

      const savedDispatches = await dispatchRepo.save(dispatchesToInsert);

      return {
        communicationId: communication.id,
        dispatches: savedDispatches,
      };
    });

    const newlyActiveIds = result.dispatches
      .filter((d) => d.status === DispatchStatus.ACTIVE)
      .map((d) => d.id);

    if (newlyActiveIds.length > 0) {
      await broadcastActivatedDispatches(newlyActiveIds);
    }

    return {
      communicationId: result.communicationId,
      dispatches: result.dispatches.map((d) => toDispatchDto(d, unitCodeById)),
      allUnitsResolved: computeAllUnitsResolved(result.dispatches),
    };
  } catch (error) {
    await deleteStoredFiles(storedAttachments.map((a) => a.storagePath));
    throw error;
  }
}

async function broadcastActivatedDispatches(dispatchIds: number[]): Promise<void> {
  await Promise.all(
    dispatchIds.map(async (dispatchId) => {
      try {
        const card = await getDispatchCardById(dispatchId);
        if (card) {
          sseHub.broadcastNewCommunication(card.unit.code, card.brand?.code ?? null, card);
        }
      } catch (error) {
        console.warn(`SSE broadcast failed for dispatch ${dispatchId}:`, error);
      }
    }),
  );
}
