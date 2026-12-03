<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
} from 'lucide-vue-next';
import { fetchAdminHistory } from '@/api/http';
import {
  auditActionClasses,
  auditActionLabel,
  formatDateTime,
} from '@/composables/useFormatters';
import { useCommunicationsStore } from '@/stores/communications.store';
import { AuditAction, type AuditLogItemDto } from '@/types/sic';

const PAGE_LIMIT = 15;

const commStore = useCommunicationsStore();

const items = ref<AuditLogItemDto[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

const searchInput = ref('');
const committedSearch = ref('');
const actionFilter = ref('');
const unitFilter = ref('');
const startDate = ref('');
const endDate = ref('');
const page = ref(1);
const totalItems = ref(0);
const totalPages = ref(0);

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let abortController: AbortController | null = null;

const actionOptions = Object.values(AuditAction).map((value) => ({
  value,
  label: auditActionLabel(value),
}));

const hasFilters = computed(
  () =>
    Boolean(
      committedSearch.value ||
        actionFilter.value ||
        unitFilter.value ||
        startDate.value ||
        endDate.value,
    ),
);

const pageStart = computed(() => (totalItems.value === 0 ? 0 : (page.value - 1) * PAGE_LIMIT + 1));
const pageEnd = computed(() => Math.min(page.value * PAGE_LIMIT, totalItems.value));

async function loadHistory(targetPage = 1) {
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;
  page.value = targetPage;

  try {
    const res = await fetchAdminHistory(
      {
        action: actionFilter.value || undefined,
        unitCode: unitFilter.value || undefined,
        search: committedSearch.value || undefined,
        startDate: startDate.value || undefined,
        endDate: endDate.value || undefined,
        page: targetPage,
        limit: PAGE_LIMIT,
      },
      abortController.signal,
    );
    items.value = res.items;
    totalItems.value = res.pagination.total;
    totalPages.value = res.pagination.totalPages;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Erro ao carregar histórico de auditoria.';
  } finally {
    loading.value = false;
  }
}

function clearFilters() {
  searchInput.value = '';
  committedSearch.value = '';
  actionFilter.value = '';
  unitFilter.value = '';
  startDate.value = '';
  endDate.value = '';
  void loadHistory(1);
}

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer);
  const trimmed = val.trim();

  if (trimmed.length === 0 && committedSearch.value !== '') {
    searchTimer = setTimeout(() => {
      committedSearch.value = '';
      void loadHistory(1);
    }, 350);
    return;
  }

  if (trimmed.length >= 2) {
    searchTimer = setTimeout(() => {
      committedSearch.value = trimmed;
      void loadHistory(1);
    }, 350);
  }
});

watch([actionFilter, unitFilter, startDate, endDate], () => {
  void loadHistory(1);
});

onMounted(async () => {
  await commStore.ensureMetadata();
  await loadHistory(1);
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
          Histórico de Auditoria
        </h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Registro cronológico de liberações PCP, edições de DE/PARA, confirmações TV e alterações administrativas.
        </p>
      </div>

      <!-- Barra de Filtros -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm items-center">
        <div class="relative lg:col-span-4">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="search"
            @keydown.enter="committedSearch = searchInput.trim(); loadHistory(1)"
            placeholder="Buscar resumo ou autor..."
            class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
          />
        </div>

        <select
          v-model="actionFilter"
          class="lg:col-span-3 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
        >
          <option value="">Todas Ações</option>
          <option v-for="opt in actionOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>

        <select
          v-model="unitFilter"
          class="lg:col-span-2 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
        >
          <option value="">Todas Unidades</option>
          <option v-for="u in commStore.units" :key="u.code" :value="u.code">
            {{ u.code }}
          </option>
        </select>

        <div class="lg:col-span-3 flex items-center gap-2">
          <input
            v-model="startDate"
            type="date"
            aria-label="Data inicial"
            class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
          />
          <input
            v-model="endDate"
            type="date"
            aria-label="Data final"
            class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
          />
          <button
            v-if="hasFilters"
            type="button"
            @click="clearFilters"
            title="Limpar filtros"
            aria-label="Limpar filtros"
            class="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
          >
            <RotateCcw class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        v-if="error"
        class="rounded-xl border border-red-200/80 dark:border-red-900/60 border-l-4 border-l-red-600 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-red-800 dark:text-red-300 shadow-sm"
      >
        {{ error }}
      </div>

      <!-- Tabela / Timeline -->
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div v-if="loading" class="flex items-center justify-center gap-2 py-12 text-xs sm:text-sm text-slate-500">
          <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
          Carregando histórico...
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm">
            <thead class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th class="px-5 py-3.5">Data / Hora</th>
                <th class="px-5 py-3.5">Ação</th>
                <th class="px-5 py-3.5">Resumo</th>
                <th class="px-5 py-3.5">Unidade</th>
                <th class="px-5 py-3.5">Autor</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800">
              <tr v-if="items.length === 0">
                <td colspan="5" class="px-5 py-12 text-center text-slate-500">
                  Nenhum evento encontrado para os filtros aplicados.
                </td>
              </tr>
              <tr v-for="entry in items" :key="entry.id" class="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors">
                <td class="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {{ formatDateTime(entry.createdAt) }}
                </td>
                <td class="px-5 py-3.5 whitespace-nowrap">
                  <span
                    :class="[
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                      auditActionClasses(entry.action),
                    ]"
                  >
                    {{ auditActionLabel(entry.action) }}
                  </span>
                </td>
                <td class="px-5 py-3.5 text-slate-800 dark:text-slate-200 max-w-md">
                  {{ entry.summary }}
                </td>
                <td class="px-5 py-3.5 whitespace-nowrap">
                  <span
                    v-if="entry.factoryUnitCode"
                    class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {{ entry.factoryUnitCode }}
                  </span>
                  <span v-else class="text-xs text-slate-400">—</span>
                </td>
                <td class="px-5 py-3.5">
                  <div class="font-medium text-slate-900 dark:text-white">
                    {{ entry.actorName }}
                  </div>
                  <div v-if="entry.actorEmail" class="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    {{ entry.actorEmail }}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Paginação -->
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
            @click="loadHistory(page - 1)"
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
            @click="loadHistory(page + 1)"
            class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-all duration-150"
          >
            Próxima
            <ChevronRight class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  </div>
</template>
