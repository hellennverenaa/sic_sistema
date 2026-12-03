import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  fetchPublicCommunicationDetail,
  fetchPublicCommunications,
  fetchPublicMetadata,
  type FetchPublicCommunicationsParams,
} from '@/api/http';
import type {
  BrandSummary,
  CommunicationCardDto,
  CommunicationDetailDto,
  FactoryUnitSummary,
  PaginationDto,
} from '@/types/sic';

const METADATA_STALE_MS = 10 * 60 * 1000; // 10 minutos

const DEFAULT_UNITS: FactoryUnitSummary[] = [
  { id: 1, code: 'SEST', name: 'Santo Estêvão', active: true, enableRequisitions: false },
];

const DEFAULT_BRANDS: BrandSummary[] = [
  { id: 1, code: 'FILA', name: 'Fila', active: true },
  { id: 2, code: 'NIKE', name: 'Nike', active: true },
  { id: 3, code: 'OSKLEN', name: 'Osklen', active: true },
  { id: 4, code: 'UMBRO', name: 'Umbro', active: true },
];

export const useCommunicationsStore = defineStore('communications', () => {
  const units = ref<FactoryUnitSummary[]>(DEFAULT_UNITS);
  const brands = ref<BrandSummary[]>(DEFAULT_BRANDS);
  const metadataFetchedAt = ref<number>(0);

  const items = ref<CommunicationCardDto[]>([]);
  const kpis = ref<{ totalActive: number; alerts24h: number }>({
    totalActive: 0,
    alerts24h: 0,
  });
  const pagination = ref<PaginationDto>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  const loading = ref(false);
  const error = ref<string | null>(null);

  const detailCache = ref<Map<number, CommunicationDetailDto>>(new Map());
  const detailLoading = ref(false);
  const detailError = ref<string | null>(null);

  const isMetadataStale = computed(
    () => metadataFetchedAt.value === 0 || Date.now() - metadataFetchedAt.value > METADATA_STALE_MS,
  );

  async function ensureMetadata(signal?: AbortSignal): Promise<void> {
    if (!isMetadataStale.value) return;
    const meta = await fetchPublicMetadata(signal);
    if (meta.units.length > 0) units.value = meta.units;
    if (meta.brands.length > 0) brands.value = meta.brands;
    metadataFetchedAt.value = Date.now();
  }

  async function loadPublicFeed(
    params: Omit<FetchPublicCommunicationsParams, 'includeMetadata'>,
    signal?: AbortSignal,
  ): Promise<void> {
    loading.value = true;
    error.value = null;

    const shouldIncludeMeta = isMetadataStale.value;

    try {
      const response = await fetchPublicCommunications(
        {
          ...params,
          includeMetadata: shouldIncludeMeta,
        },
        signal,
      );

      items.value = response.items;
      kpis.value = response.kpis;
      pagination.value = response.pagination;

      if (response.metadata) {
        if (response.metadata.units.length > 0) units.value = response.metadata.units;
        if (response.metadata.brands.length > 0) brands.value = response.metadata.brands;
        metadataFetchedAt.value = Date.now();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      error.value = err instanceof Error ? err.message : 'Erro ao carregar comunicados';
    } finally {
      loading.value = false;
    }
  }

  /**
   * Injeta um comunicado recebido via SSE diretamente no estado reativo sem refetch.
   */
  function injectLiveCard(card: CommunicationCardDto, activeBrandFilter?: string): boolean {
    const normalizedFilter = (activeBrandFilter ?? 'MASTER').toUpperCase();
    const cardBrand = card.brand?.code?.toUpperCase() ?? '';

    if (normalizedFilter !== 'MASTER' && cardBrand !== normalizedFilter) {
      return false;
    }

    const exists = items.value.some((item) => item.dispatchId === card.dispatchId);
    if (exists) {
      return false;
    }

    items.value = [card, ...items.value];
    kpis.value = {
      totalActive: kpis.value.totalActive + 1,
      alerts24h: kpis.value.alerts24h + 1,
    };
    pagination.value = {
      ...pagination.value,
      total: pagination.value.total + 1,
    };
    return true;
  }

  async function loadDetail(dispatchId: number): Promise<CommunicationDetailDto | null> {
    const cached = detailCache.value.get(dispatchId);
    if (cached) {
      return cached;
    }

    detailLoading.value = true;
    detailError.value = null;

    try {
      const detail = await fetchPublicCommunicationDetail(dispatchId);
      detailCache.value.set(dispatchId, detail);
      return detail;
    } catch (err) {
      detailError.value = err instanceof Error ? err.message : 'Erro ao carregar detalhes';
      return null;
    } finally {
      detailLoading.value = false;
    }
  }

  return {
    units,
    brands,
    metadataFetchedAt,
    items,
    kpis,
    pagination,
    loading,
    error,
    detailCache,
    detailLoading,
    detailError,
    isMetadataStale,
    ensureMetadata,
    loadPublicFeed,
    injectLiveCard,
    loadDetail,
  };
});
