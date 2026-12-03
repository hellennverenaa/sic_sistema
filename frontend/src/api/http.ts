import type {
  AdminDispatchesResponseDto,
  AdminHistoryResponseDto,
  AdminModelItemDto,
  AdminSettingsDto,
  AdminUserDto,
  AdminUsersResponseDto,
  ApprovalRuleDto,
  ApprovalRuleType,
  AuthenticatedUser,
  BrandSummary,
  ChangeBlockInput,
  CommunicationCardDto,
  CommunicationChangeDto,
  CommunicationDetailDto,
  DispatchStatus,
  ErpImportSummaryDto,
  FactoryUnitAdminDto,
  PaginationDto,
  PublicCommunicationsResponseDto,
  PublicMetadataDto,
  PublicQrResponseDto,
  TvConfirmationDto,
  UserRole,
} from '@/types/sic';

const TOKEN_STORAGE_KEY = 'sic-auth-token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token && token.trim()) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token.trim());
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignora falhas de storage em navegadores restritos
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
  headers?: Record<string, string>;
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function apiFetch<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };

  const token = getStoredAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  let bodyPayload: BodyInit | undefined;
  if (options.body instanceof FormData) {
    bodyPayload = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyPayload = JSON.stringify(options.body);
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: bodyPayload,
    signal: options.signal,
    credentials: 'include',
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
    const code = String(errObj.code ?? errObj.error ?? `HTTP_${response.status}`);
    const message = String(errObj.message ?? errObj.error ?? `Erro HTTP ${response.status}`);
    throw new ApiError(response.status, code, message);
  }

  return parsed as T;
}

export interface FetchPublicCommunicationsParams {
  unitCode: string;
  brandCode?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
  includeMetadata?: boolean;
}

export function fetchPublicCommunications(
  params: FetchPublicCommunicationsParams,
  signal?: AbortSignal,
): Promise<PublicCommunicationsResponseDto> {
  const qs = buildQuery({
    unitCode: params.unitCode,
    brandCode: params.brandCode,
    search: params.search,
    startDate: params.startDate,
    endDate: params.endDate,
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    includeMetadata: params.includeMetadata ? 'true' : undefined,
  });
  return apiFetch<PublicCommunicationsResponseDto>(`/api/public/communications${qs}`, { signal });
}

export function fetchPublicMetadata(signal?: AbortSignal): Promise<PublicMetadataDto> {
  return apiFetch<PublicMetadataDto>('/api/public/metadata', { signal });
}

export function fetchPublicCommunicationDetail(
  dispatchId: number,
  signal?: AbortSignal,
): Promise<CommunicationDetailDto> {
  return apiFetch<CommunicationDetailDto>(`/api/public/communications/${dispatchId}`, { signal });
}

export function fetchPublicQr(
  unitCode: string,
  brandCode: string,
  slug: string,
  skuCode?: string,
  signal?: AbortSignal,
): Promise<PublicQrResponseDto> {
  const qs = buildQuery({ skuCode });
  return apiFetch<PublicQrResponseDto>(
    `/api/public/qr/${encodeURIComponent(unitCode)}/${encodeURIComponent(brandCode)}/${encodeURIComponent(slug)}${qs}`,
    { signal },
  );
}

export function postTvConfirm(
  payload: {
    dispatchId: number;
    unitCode: string;
    tvIdentifier: string;
    confirmedByUser?: string;
  },
  idempotencyKey: string,
): Promise<TvConfirmationDto> {
  return apiFetch<TvConfirmationDto>('/api/public/tv/confirm', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function fetchAuthMe(signal?: AbortSignal): Promise<{ user: AuthenticatedUser }> {
  return apiFetch<{ user: AuthenticatedUser }>('/api/auth/me', { signal });
}

export interface FetchAdminDispatchesParams {
  unitCode?: string;
  brandCode?: string;
  status?: DispatchStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export function fetchAdminDispatches(
  params: FetchAdminDispatchesParams,
  signal?: AbortSignal,
): Promise<AdminDispatchesResponseDto> {
  const qs = buildQuery({
    unitCode: params.unitCode,
    brandCode: params.brandCode,
    status: params.status,
    search: params.search,
    page: params.page ?? 1,
    limit: params.limit ?? 20,
  });
  return apiFetch<AdminDispatchesResponseDto>(`/api/admin/dispatches${qs}`, { signal });
}

export function approveAdminDispatch(
  dispatchId: number,
  payload: { adjustedOrders?: string[]; effectiveSchedule?: string | null },
  idempotencyKey: string,
): Promise<{ dispatch: CommunicationCardDto }> {
  return apiFetch<{ dispatch: CommunicationCardDto }>(`/api/admin/dispatches/${dispatchId}/approve`, {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function replaceCommunicationChanges(
  communicationId: number,
  changes: ChangeBlockInput[],
  idempotencyKey: string,
): Promise<{
  communicationId: number;
  changes: CommunicationChangeDto[];
  movedDispatchesToPendingPcp: number;
}> {
  return apiFetch(`/api/admin/communications/${communicationId}/changes`, {
    method: 'PUT',
    body: { changes },
    idempotencyKey,
  });
}

export function archiveAdminDispatch(
  dispatchId: number,
  idempotencyKey: string,
): Promise<{ id: number; status: DispatchStatus }> {
  return apiFetch(`/api/admin/dispatches/${dispatchId}/archive`, {
    method: 'PATCH',
    idempotencyKey,
  });
}

export function fetchAdminModels(
  params: { brandCode?: string; search?: string; onlyActive?: boolean; page?: number; limit?: number },
  signal?: AbortSignal,
): Promise<{ items: AdminModelItemDto[]; pagination: PaginationDto }> {
  const qs = buildQuery({
    brandCode: params.brandCode,
    search: params.search,
    onlyActive: params.onlyActive !== undefined ? String(params.onlyActive) : undefined,
    page: params.page ?? 1,
    limit: params.limit ?? 25,
  });
  return apiFetch(`/api/admin/models${qs}`, { signal });
}

export function updateAdminSku(
  skuId: number,
  payload: { combination?: string | null; active?: boolean },
  idempotencyKey: string,
): Promise<{
  id: number;
  modelId: number;
  skuCode: string;
  combination: string | null;
  unitMeasure: string | null;
  active: boolean;
}> {
  return apiFetch(`/api/admin/skus/${skuId}`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey,
  });
}

export function fetchApprovalRules(
  factoryUnitId?: number,
  signal?: AbortSignal,
): Promise<{ items: ApprovalRuleDto[] }> {
  const qs = buildQuery({ factoryUnitId });
  return apiFetch(`/api/admin/approval-rules${qs}`, { signal });
}

export function createApprovalRule(
  payload: {
    factoryUnitId?: number | null;
    ruleType: ApprovalRuleType;
    approverIdentifier: string;
    displayName?: string | null;
    active?: boolean;
  },
  idempotencyKey: string,
): Promise<ApprovalRuleDto> {
  return apiFetch('/api/admin/approval-rules', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function updateApprovalRule(
  ruleId: number,
  payload: {
    factoryUnitId?: number | null;
    ruleType?: ApprovalRuleType;
    approverIdentifier?: string;
    displayName?: string | null;
    active?: boolean;
  },
  idempotencyKey: string,
): Promise<ApprovalRuleDto> {
  return apiFetch(`/api/admin/approval-rules/${ruleId}`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey,
  });
}

export function importCatalogXlsx(file: File, idempotencyKey: string): Promise<ErpImportSummaryDto> {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<ErpImportSummaryDto>('/api/catalog/import', {
    method: 'POST',
    body: formData,
    idempotencyKey,
  });
}

export function fetchAdminUsers(
  params: { search?: string; role?: UserRole; active?: boolean; page?: number; limit?: number },
  signal?: AbortSignal,
): Promise<AdminUsersResponseDto> {
  const qs = buildQuery({
    search: params.search,
    role: params.role,
    active: params.active !== undefined ? String(params.active) : undefined,
    page: params.page ?? 1,
    limit: params.limit ?? 10,
  });
  return apiFetch<AdminUsersResponseDto>(`/api/admin/users${qs}`, { signal });
}

export function createAdminUser(
  payload: {
    authUserId?: string;
    email: string;
    displayName: string;
    role: UserRole;
    factoryUnitId?: number | null;
    brandId?: number | null;
    active?: boolean;
  },
  idempotencyKey: string,
): Promise<AdminUserDto> {
  return apiFetch<AdminUserDto>('/api/admin/users', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function updateAdminUser(
  userId: number,
  payload: {
    email?: string;
    displayName?: string;
    role?: UserRole;
    factoryUnitId?: number | null;
    brandId?: number | null;
    active?: boolean;
  },
  idempotencyKey: string,
): Promise<AdminUserDto> {
  return apiFetch<AdminUserDto>(`/api/admin/users/${userId}`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey,
  });
}

export function fetchAdminSettings(signal?: AbortSignal): Promise<AdminSettingsDto> {
  return apiFetch<AdminSettingsDto>('/api/admin/settings', { signal });
}

export function updateAdminUnit(
  unitId: number,
  payload: {
    name?: string;
    aliases?: string[];
    active?: boolean;
    enableRequisitions?: boolean;
  },
  idempotencyKey: string,
): Promise<FactoryUnitAdminDto> {
  return apiFetch<FactoryUnitAdminDto>(`/api/admin/units/${unitId}`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey,
  });
}

export function updateAdminBrand(
  brandId: number,
  payload: { name?: string; active?: boolean },
  idempotencyKey: string,
): Promise<BrandSummary> {
  return apiFetch<BrandSummary>(`/api/admin/brands/${brandId}`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey,
  });
}

export function fetchAdminHistory(
  params: {
    action?: string;
    unitCode?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<AdminHistoryResponseDto> {
  const qs = buildQuery({
    action: params.action,
    unitCode: params.unitCode,
    search: params.search,
    startDate: params.startDate,
    endDate: params.endDate,
    page: params.page ?? 1,
    limit: params.limit ?? 15,
  });
  return apiFetch<AdminHistoryResponseDto>(`/api/admin/history${qs}`, { signal });
}
