<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  MessageSquareWarning,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-vue-next';
import {
  approveAdminDispatch,
  archiveAdminDispatch,
  createIdempotencyKey,
  fetchAdminDispatches,
  replaceCommunicationChanges,
} from '@/api/http';
import AuthorshipBar from '@/components/AuthorshipBar.vue';
import DeParaCard from '@/components/DeParaCard.vue';
import SkuBadgeList from '@/components/SkuBadgeList.vue';
import {
  brandBadgeClasses,
  dispatchStatusClasses,
  dispatchStatusLabel,
  formatDateTime,
} from '@/composables/useFormatters';
import { useAuthStore } from '@/stores/auth.store';
import { useCommunicationsStore } from '@/stores/communications.store';
import {
  DispatchStatus,
  type ChangeBlockInput,
  type CommunicationCardDto,
} from '@/types/sic';

type HubTab =
  | DispatchStatus.PENDING_PCP
  | DispatchStatus.NEEDS_REVIEW
  | DispatchStatus.MISSING_DE_PARA
  | DispatchStatus.ACTIVE;

const PAGE_LIMIT = 10;

const authStore = useAuthStore();
const commStore = useCommunicationsStore();

const activeTab = ref<HubTab>(DispatchStatus.PENDING_PCP);
const unitFilter = ref<string>('');
const brandFilter = ref<string>('MASTER');
const searchInput = ref('');
const committedSearch = ref('');
const page = ref(1);
const expandedIds = ref<Set<number>>(new Set());

const loading = ref(false);
const error = ref<string | null>(null);
const actionSuccess = ref<string | null>(null);
const busyDispatchId = ref<number | null>(null);

const items = ref<CommunicationCardDto[]>([]);
const countsByStatus = ref<Record<DispatchStatus, number>>({
  [DispatchStatus.PENDING_PCP]: 0,
  [DispatchStatus.NEEDS_REVIEW]: 0,
  [DispatchStatus.MISSING_DE_PARA]: 0,
  [DispatchStatus.ACTIVE]: 0,
  [DispatchStatus.ARCHIVED]: 0,
});
const totalItems = ref(0);
const totalPages = ref(0);

// Modal Aprovar PCP
const approveTarget = ref<CommunicationCardDto | null>(null);
const approveOrdersInput = ref('');
const approveScheduleInput = ref('');
const approveSaving = ref(false);
const approveIdempotencyKey = ref('');

// Modal Editar DE/PARA (batch local)
const editChangesTarget = ref<CommunicationCardDto | null>(null);
const draftChanges = ref<Array<ChangeBlockInput & { skuText: string }>>([]);
const changesSaving = ref(false);
const changesIdempotencyKey = ref('');

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let abortController: AbortController | null = null;

const queueTabs = computed(() => [
  {
    key: DispatchStatus.PENDING_PCP as HubTab,
    label: 'Pendentes PCP',
    count: countsByStatus.value[DispatchStatus.PENDING_PCP],
  },
  {
    key: DispatchStatus.NEEDS_REVIEW as HubTab,
    label: 'Conferir Resposta',
    count: countsByStatus.value[DispatchStatus.NEEDS_REVIEW],
  },
  {
    key: DispatchStatus.MISSING_DE_PARA as HubTab,
    label: 'Sem DE/PARA',
    count: countsByStatus.value[DispatchStatus.MISSING_DE_PARA],
  },
  {
    key: DispatchStatus.ACTIVE as HubTab,
    label: 'Ativos',
    count: countsByStatus.value[DispatchStatus.ACTIVE],
  },
]);

const pageStart = computed(() => (totalItems.value === 0 ? 0 : (page.value - 1) * PAGE_LIMIT + 1));
const pageEnd = computed(() => Math.min(page.value * PAGE_LIMIT, totalItems.value));

function toggleExpanded(dispatchId: number) {
  const next = new Set(expandedIds.value);
  if (next.has(dispatchId)) {
    next.delete(dispatchId);
  } else {
    next.add(dispatchId);
  }
  expandedIds.value = next;
}

async function loadDispatches(targetPage = 1) {
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;
  page.value = targetPage;
  expandedIds.value = new Set();

  try {
    const res = await fetchAdminDispatches(
      {
        unitCode: unitFilter.value || undefined,
        brandCode: brandFilter.value === 'MASTER' ? undefined : brandFilter.value,
        status: activeTab.value,
        search: committedSearch.value || undefined,
        page: targetPage,
        limit: PAGE_LIMIT,
      },
      abortController.signal,
    );
    items.value = res.items;
    countsByStatus.value = res.countsByStatus;
    totalItems.value = res.pagination.total;
    totalPages.value = res.pagination.totalPages;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Erro ao carregar fila de gestão.';
  } finally {
    loading.value = false;
  }
}

function openApproveModal(card: CommunicationCardDto) {
  approveTarget.value = card;
  approveOrdersInput.value = card.adjustedOrders.join(', ');
  approveScheduleInput.value = card.effectiveSchedule ?? '';
  approveIdempotencyKey.value = createIdempotencyKey();
}

async function confirmApprove() {
  if (!approveTarget.value || approveSaving.value) return;
  approveSaving.value = true;
  error.value = null;

  try {
    const adjustedOrders = approveOrdersInput.value
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    await approveAdminDispatch(
      approveTarget.value.dispatchId,
      {
        adjustedOrders,
        effectiveSchedule: approveScheduleInput.value.trim() || null,
      },
      approveIdempotencyKey.value,
    );

    actionSuccess.value = `Comunicado #${approveTarget.value.dispatchId} liberado com sucesso para o chão de fábrica.`;
    approveTarget.value = null;
    await loadDispatches(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Falha ao aprovar comunicado.';
  } finally {
    approveSaving.value = false;
  }
}

function openEditChangesModal(card: CommunicationCardDto) {
  editChangesTarget.value = card;
  changesIdempotencyKey.value = createIdempotencyKey();
  if (card.changes.length > 0) {
    draftChanges.value = card.changes.map((c, idx) => ({
      processName: c.processName ?? '',
      fromText: c.fromText,
      toText: c.toText,
      targetSkuCodes: c.targetSkuCodes ?? [],
      skuText: (c.targetSkuCodes ?? []).join(', '),
      sortOrder: idx,
    }));
  } else {
    draftChanges.value = [
      {
        processName: '',
        fromText: '',
        toText: '',
        targetSkuCodes: [],
        skuText: '',
        sortOrder: 0,
      },
    ];
  }
}

function addDraftBlock() {
  draftChanges.value.push({
    processName: '',
    fromText: '',
    toText: '',
    targetSkuCodes: [],
    skuText: '',
    sortOrder: draftChanges.value.length,
  });
}

function removeDraftBlock(index: number) {
  if (draftChanges.value.length <= 1) return;
  draftChanges.value.splice(index, 1);
}

async function saveDraftChanges() {
  if (!editChangesTarget.value || changesSaving.value) return;

  const normalized: ChangeBlockInput[] = draftChanges.value.map((block, idx) => ({
    processName: block.processName?.trim() || null,
    fromText: block.fromText.trim(),
    toText: block.toText.trim(),
    targetSkuCodes: block.skuText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    sortOrder: idx,
  }));

  if (normalized.some((b) => !b.fromText || !b.toText)) {
    error.value = 'Preencha os campos DE e PARA em todos os blocos.';
    return;
  }

  changesSaving.value = true;
  error.value = null;

  try {
    await replaceCommunicationChanges(
      editChangesTarget.value.communicationId,
      normalized,
      changesIdempotencyKey.value,
    );
    actionSuccess.value = 'Blocos DE/PARA atualizados com sucesso.';
    editChangesTarget.value = null;
    await loadDispatches(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Falha ao salvar blocos DE/PARA.';
  } finally {
    changesSaving.value = false;
  }
}

async function handleArchive(card: CommunicationCardDto) {
  if (busyDispatchId.value !== null) return;
  busyDispatchId.value = card.dispatchId;
  error.value = null;

  try {
    await archiveAdminDispatch(card.dispatchId, createIdempotencyKey());
    actionSuccess.value = `Comunicado #${card.dispatchId} arquivado.`;
    await loadDispatches(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao arquivar comunicado.';
  } finally {
    busyDispatchId.value = null;
  }
}

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer);
  const trimmed = val.trim();

  if (trimmed.length === 0 && committedSearch.value !== '') {
    searchTimer = setTimeout(() => {
      committedSearch.value = '';
      void loadDispatches(1);
    }, 400);
    return;
  }

  if (trimmed.length >= 3) {
    searchTimer = setTimeout(() => {
      committedSearch.value = trimmed;
      void loadDispatches(1);
    }, 400);
  }
});

watch(activeTab, () => {
  actionSuccess.value = null;
  void loadDispatches(1);
});

watch([unitFilter, brandFilter], () => {
  void loadDispatches(1);
});

onMounted(async () => {
  await commStore.ensureMetadata();
  await loadDispatches(1);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
  abortController?.abort();
});
</script>

<template>
  <div class="w-full">
    <main class="mx-auto w-full max-w-7xl space-y-5">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Hub de Gestão e Liberação PCP
        </h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Auditoria de respostas, correção de DE/PARA e liberação para TVs e QR Codes.
        </p>
      </div>

      <!-- Barra de Abas em Segmented Control / Pills -->
      <div class="overflow-x-auto">
        <nav
          aria-label="Filas de comunicados"
          class="inline-flex items-center gap-1 p-1.5 bg-slate-200/70 dark:bg-slate-800 rounded-xl"
        >
          <button
            v-for="tab in queueTabs"
            :key="tab.key"
            type="button"
            @click="activeTab = tab.key"
            :class="[
              'inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap rounded-lg transition-all duration-150',
              activeTab === tab.key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium',
            ]"
          >
            <span>{{ tab.label }}</span>
            <span
              :class="[
                'rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors',
                activeTab === tab.key
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                  : 'bg-slate-300/60 text-slate-700 dark:bg-slate-700/80 dark:text-slate-300',
              ]"
            >
              {{ tab.count }}
            </span>
          </button>
        </nav>
      </div>

      <!-- Mensagens -->
      <div
        v-if="actionSuccess"
        class="flex items-center justify-between rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 border-l-4 border-l-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-300 shadow-sm"
      >
        <span>{{ actionSuccess }}</span>
        <button type="button" @click="actionSuccess = null" aria-label="Fechar aviso" class="rounded-lg p-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        v-if="error"
        class="rounded-xl border border-red-200/80 dark:border-red-900/60 border-l-4 border-l-red-600 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-red-800 dark:text-red-300 shadow-sm"
      >
        {{ error }}
      </div>

      <!-- Conteúdo Fila de Dispatches -->
      <section class="space-y-4">
        <div class="flex flex-wrap lg:flex-nowrap items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
          <div class="relative flex-1 min-w-[220px]">
            <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              v-model="searchInput"
              type="search"
              @keydown.enter="committedSearch = searchInput.trim(); loadDispatches(1)"
              placeholder="Buscar modelo, SKU ou assunto..."
              class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
            />
          </div>

          <select
            v-model="unitFilter"
            class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
          >
            <option value="">Todas Unidades</option>
            <option v-for="u in commStore.units" :key="u.code" :value="u.code">
              {{ u.code }}
            </option>
          </select>

          <select
            v-model="brandFilter"
            class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
          >
            <option value="MASTER">Todas Marcas</option>
            <option v-for="b in commStore.brands" :key="b.code" :value="b.code">
              {{ b.code }}
            </option>
          </select>
        </div>

        <div v-if="loading" class="flex items-center justify-center py-12 text-slate-500 gap-2 text-xs sm:text-sm">
          <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
          Carregando comunicados...
        </div>

        <div
          v-else-if="items.length === 0"
          class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-12 text-center text-sm text-slate-500"
        >
          Nenhum comunicado na fila "{{ dispatchStatusLabel(activeTab) }}".
        </div>

        <div v-else class="space-y-3">
          <article
            v-for="card in items"
            :key="card.dispatchId"
            class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden transition-all duration-150 hover:border-slate-300 dark:hover:border-slate-700"
          >
            <div
              role="button"
              tabindex="0"
              :aria-expanded="expandedIds.has(card.dispatchId)"
              @click="toggleExpanded(card.dispatchId)"
              @keydown.enter.self.prevent="toggleExpanded(card.dispatchId)"
              @keydown.space.self.prevent="toggleExpanded(card.dispatchId)"
              class="cursor-pointer px-4 sm:px-5 py-4 flex flex-wrap lg:flex-nowrap items-center justify-between gap-4 select-none"
            >
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    :class="[
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                      dispatchStatusClasses(card.status),
                    ]"
                  >
                    {{ dispatchStatusLabel(card.status) }}
                  </span>
                  <span
                    v-if="card.brand"
                    :class="[
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                      brandBadgeClasses(card.brand.code),
                    ]"
                  >
                    {{ card.brand.code }}
                  </span>
                  <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {{ card.unit.code }}
                  </span>

                  <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {{ card.changes.length }} {{ card.changes.length === 1 ? 'alteração' : 'alterações' }} • {{ card.skus.length }} {{ card.skus.length === 1 ? 'SKU' : 'SKUs' }}
                  </span>
                  <span class="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                    {{ formatDateTime(card.createdAt) }}
                  </span>
                </div>

                <div class="flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5 min-w-0">
                  <h3 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    {{ card.model?.shortName || card.rawModelName || card.subject }}
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 truncate">
                    {{ card.operation ? `${card.operation} — ${card.subject}` : card.subject }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2 shrink-0" @click.stop>
                <button
                  v-if="card.status !== DispatchStatus.ACTIVE && card.changes.length > 0"
                  type="button"
                  @click="openApproveModal(card)"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] px-3.5 text-xs font-semibold text-white shadow-sm transition-all duration-150"
                >
                  <CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
                  Liberar PCP
                </button>

                <button
                  type="button"
                  @click="openEditChangesModal(card)"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-150"
                >
                  <Edit3 class="h-3.5 w-3.5" aria-hidden="true" />
                  Editar DE/PARA
                </button>

                <button
                  v-if="authStore.canManageCatalog && card.status !== DispatchStatus.ARCHIVED"
                  type="button"
                  :disabled="busyDispatchId === card.dispatchId"
                  @click="handleArchive(card)"
                  class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 transition-all duration-150"
                >
                  <Archive class="h-3.5 w-3.5" aria-hidden="true" />
                  Arquivar
                </button>

                <button
                  type="button"
                  :aria-expanded="expandedIds.has(card.dispatchId)"
                  aria-label="Expandir detalhes do comunicado"
                  @click="toggleExpanded(card.dispatchId)"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
                >
                  <ChevronDown
                    :class="[
                      'h-4 w-4 transition-transform duration-200',
                      expandedIds.has(card.dispatchId) ? 'rotate-180 text-[#4d46e0]' : '',
                    ]"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div
              v-if="expandedIds.has(card.dispatchId)"
              class="border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 px-4 sm:px-5 py-4 space-y-3.5"
            >
              <div
                v-if="card.lastReplySnippet"
                class="rounded-xl border border-slate-200/80 dark:border-slate-800 border-l-4 border-l-blue-700 bg-white dark:bg-slate-950 p-3.5 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2.5"
              >
                <MessageSquareWarning class="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400 mt-0.5" aria-hidden="true" />
                <div>
                  <div class="font-semibold uppercase text-[10px] tracking-wider text-blue-700 dark:text-blue-400">
                    Última resposta capturada na thread
                  </div>
                  <p class="mt-0.5 whitespace-pre-wrap">{{ card.lastReplySnippet }}</p>
                </div>
              </div>

              <DeParaCard :changes="card.changes" />
              <SkuBadgeList :skus="card.skus" :combination-scope="card.combinationScope" />
              <AuthorshipBar
                :sender-name="card.senderName"
                :sender-email="card.senderEmail"
                :approver-name="card.approverName"
                :approved-at="card.approvedAt"
              />
            </div>
          </article>
        </div>

        <!-- Barra de Paginação -->
        <div
          v-if="!loading && totalItems > 0"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-3 shadow-sm"
        >
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Mostrando
            <span class="font-semibold text-slate-900 dark:text-white tabular-nums">{{ pageStart }}–{{ pageEnd }}</span>
            de
            <span class="font-semibold text-slate-900 dark:text-white tabular-nums">{{ totalItems }}</span>
          </p>

          <div class="flex items-center gap-2">
            <button
              type="button"
              :disabled="page <= 1"
              @click="loadDispatches(page - 1)"
              class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-all duration-150"
            >
              <ChevronLeft class="h-4 w-4" aria-hidden="true" />
              Anterior
            </button>

            <span class="px-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              Página {{ page }} de {{ Math.max(totalPages, 1) }}
            </span>

            <button
              type="button"
              :disabled="page >= totalPages"
              @click="loadDispatches(page + 1)"
              class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-all duration-150"
            >
              Próxima
              <ChevronRight class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </main>

    <!-- Modal Liberar PCP -->
    <Teleport to="body">
      <div
        v-if="approveTarget"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="approveTarget = null"
      >
        <div class="w-full max-w-lg rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-lg">
          <div>
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              Liberar Comunicado (<span class="font-mono">{{ approveTarget.unit.code }}</span>)
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {{ approveTarget.model?.shortName || approveTarget.subject }}
            </p>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                OPs Ajustadas (opcional, separadas por vírgula)
              </label>
              <input
                v-model="approveOrdersInput"
                type="text"
                placeholder="Ex: 12345, 12346"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Programação Efetiva (opcional)
              </label>
              <input
                v-model="approveScheduleInput"
                type="text"
                placeholder="Ex: A partir da OP 12345 / Semana 49"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              @click="approveTarget = null"
              class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="approveSaving"
              @click="confirmApprove"
              class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
            >
              <Loader2 v-if="approveSaving" class="h-3.5 w-3.5 animate-spin" />
              Confirmar Liberação
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Modal Editar DE/PARA (Batch Local) -->
    <Teleport to="body">
      <div
        v-if="editChangesTarget"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="editChangesTarget = null"
      >
        <div class="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-lg">
          <div class="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              Editar Blocos DE / PARA
            </h2>
            <button
              type="button"
              @click="editChangesTarget = null"
              class="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors duration-150"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-3">
            <div
              v-for="(block, idx) in draftChanges"
              :key="idx"
              class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-3"
            >
              <div class="flex items-center justify-between gap-2">
                <input
                  v-model="block.processName"
                  type="text"
                  placeholder="Processo / Setor (ex: Costura, Corte, Montagem)"
                  class="h-10 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                />
                <button
                  v-if="draftChanges.length > 1"
                  type="button"
                  @click="removeDraftBlock(idx)"
                  class="rounded-xl p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors duration-150"
                  title="Remover bloco"
                >
                  <Trash2 class="h-4 w-4" />
                </button>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400 mb-1.5">
                    DE (Anterior)
                  </label>
                  <textarea
                    v-model="block.fromText"
                    rows="3"
                    required
                    class="w-full rounded-xl border border-slate-300 dark:border-slate-700 border-l-4 border-l-red-600 bg-white dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                    PARA (Novo)
                  </label>
                  <textarea
                    v-model="block.toText"
                    rows="3"
                    required
                    class="w-full rounded-xl border border-slate-300 dark:border-slate-700 border-l-4 border-l-emerald-600 bg-white dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                  />
                </div>
              </div>

              <div>
                <label class="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  SKUs específicos (opcional, separados por vírgula)
                </label>
                <input
                  v-model="block.skuText"
                  type="text"
                  placeholder="Ex: 1455228, 1455229"
                  class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                />
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              @click="addDraftBlock"
              class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
            >
              <Plus class="h-4 w-4" />
              Adicionar Bloco
            </button>

            <div class="flex gap-2">
              <button
                type="button"
                @click="editChangesTarget = null"
                class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
              >
                Cancelar
              </button>
              <button
                type="button"
                :disabled="changesSaving"
                @click="saveDraftChanges"
                class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
              >
                <Loader2 v-if="changesSaving" class="h-4 w-4 animate-spin" />
                Salvar Blocos DE/PARA
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
