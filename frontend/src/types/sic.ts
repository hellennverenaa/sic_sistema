export enum DispatchStatus {
  MISSING_DE_PARA = 'MISSING_DE_PARA',
  PENDING_PCP = 'PENDING_PCP',
  NEEDS_REVIEW = 'NEEDS_REVIEW',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum CombinationScope {
  ALL_COMBINATIONS = 'ALL_COMBINATIONS',
  SPECIFIC_SKUS = 'SPECIFIC_SKUS',
  UNKNOWN = 'UNKNOWN',
}

export enum UserRole {
  MASTER = 'MASTER',
  ADMIN_BRAND = 'ADMIN_BRAND',
  PCP = 'PCP',
  VIEWER = 'VIEWER',
}

export enum ApprovalRuleType {
  PCP_LOCAL = 'PCP_LOCAL',
  PCP_CORPORATE = 'PCP_CORPORATE',
  VIA_VERDE = 'VIA_VERDE',
}

export interface FactoryUnitSummary {
  id: number;
  code: string;
  name: string;
  active: boolean;
  enableRequisitions: boolean;
}

export interface BrandSummary {
  id: number;
  code: string;
  name: string;
  active: boolean;
}

export interface PublicMetadataDto {
  units: FactoryUnitSummary[];
  brands: BrandSummary[];
}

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

export interface PaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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

export interface TvConfirmationDto {
  id: number;
  dispatchId: number;
  factoryUnitId: number;
  unitCode: string;
  tvIdentifier: string;
  confirmedByUser: string | null;
  confirmedAt: string;
}

export interface AuthenticatedUser {
  authUserId: string;
  email: string;
  displayName: string;
  role: UserRole;
  factoryUnitId: number | null;
  brandId: number | null;
}

export interface AdminDispatchesResponseDto {
  countsByStatus: Record<DispatchStatus, number>;
  items: CommunicationCardDto[];
  pagination: PaginationDto;
}

export interface ChangeBlockInput {
  processName?: string | null;
  fromText: string;
  toText: string;
  targetSkuCodes?: string[];
  sortOrder?: number;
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

export interface ApprovalRuleDto {
  id: number;
  factoryUnitId: number | null;
  unitCode: string | null;
  ruleType: ApprovalRuleType;
  approverIdentifier: string;
  displayName: string | null;
  active: boolean;
}

export interface ErpImportSummaryDto {
  totalRowsRead: number;
  deduplicatedRows: number;
  skippedRows: number;
  brandsProcessed: number;
  modelsUpserted: number;
  skusUpserted: number;
}


export enum AuditAction {
  DISPATCH_APPROVED = 'DISPATCH_APPROVED',
  DE_PARA_UPDATED = 'DE_PARA_UPDATED',
  DISPATCH_ARCHIVED = 'DISPATCH_ARCHIVED',
  TV_CONFIRMED = 'TV_CONFIRMED',
  RULE_CREATED = 'RULE_CREATED',
  RULE_TOGGLED = 'RULE_TOGGLED',
  USER_CREATED = 'USER_CREATED',
  USER_UPDATED = 'USER_UPDATED',
  UNIT_UPDATED = 'UNIT_UPDATED',
  BRAND_UPDATED = 'BRAND_UPDATED',
  CATALOG_IMPORTED = 'CATALOG_IMPORTED',
}

export interface FactoryUnitAdminDto {
  id: number;
  code: string;
  name: string;
  active: boolean;
  enableRequisitions: boolean;
  aliases: string[];
}

export interface AdminSettingsDto {
  units: FactoryUnitAdminDto[];
  brands: BrandSummary[];
  approvalRules: ApprovalRuleDto[];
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

export interface AdminUsersResponseDto {
  items: AdminUserDto[];
  pagination: PaginationDto;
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

export interface AdminHistoryResponseDto {
  items: AuditLogItemDto[];
  pagination: PaginationDto;
}
