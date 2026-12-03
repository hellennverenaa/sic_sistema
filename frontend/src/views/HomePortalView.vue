<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Activity,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Lock,
  Radio,
  Search,
  Tv,
  X,
} from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { createCommunicationsSseClient, type CommunicationsSseClient, type SseConnectionState } from '@/api/sse';
import CommunicationCard from '@/components/CommunicationCard.vue';
import CommunicationModal from '@/components/CommunicationModal.vue';
import ThemeToggle from '@/components/ThemeToggle.vue';
import { useCommunicationsStore } from '@/stores/communications.store';

const route = useRoute();
const router = useRouter();
const store = useCommunicationsStore();

const unitCode = computed(() => String(route.params.unitCode || 'SEST').toUpperCase());
const activeBrand = computed(() => String(route.params.brandCode || 'MASTER').toUpperCase());

const searchInput = ref('');
const committedSearch = ref('');
const startDate = ref('');
const endDate = ref('');
const currentPage = ref(1);
const selectedDispatchId = ref<number | null>(null);
const sseState = ref<SseConnectionState>('connecting');

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let activeAbortController: AbortController | null = null;
let sseClient: CommunicationsSseClient | null = null;

const brandTabs = computed(() => {
  const dynamic = store.brands.map((b) => ({
    code: b.code.toUpperCase(),
    name: b.name,
  }));
  return [{ code: 'MASTER', name: 'MASTER (Todas)' }, ...dynamic];
});

async function fetchFeed(page = 1) {
  activeAbortController?.abort();
  activeAbortController = new AbortController();
  currentPage.value = page;

  await store.loadPublicFeed(
    {
      unitCode: unitCode.value,
      brandCode: activeBrand.value === 'MASTER' ? undefined : activeBrand.value,
      search: committedSearch.value || undefined,
      startDate: startDate.value ? `${startDate.value}T00:00:00.000Z` : undefined,
      endDate: endDate.value ? `${endDate.value}T23:59:59.999Z` : undefined,
      page,
      limit: 20,
    },
    activeAbortController.signal,
  );
}

function connectSse() {
  sseClient?.close();
  sseClient = createCommunicationsSseClient({
    unitCode: unitCode.value,
    brandCode: activeBrand.value,
    onStateChange: (state) => {
      sseState.value = state;
    },
    onNewCommunication: (card) => {
      store.injectLiveCard(card, activeBrand.value);
    },
  });
}

function handleUnitChange(event: Event) {
  const nextUnit = (event.target as HTMLSelectElement).value;
  void router.push({
    name: 'home-portal',
    params: {
      unitCode: nextUnit,
      brandCode: activeBrand.value === 'MASTER' ? undefined : activeBrand.value,
    },
  });
}

function selectBrand(brandCode: string) {
  void router.push({
    name: 'home-portal',
    params: {
      unitCode: unitCode.value,
      brandCode: brandCode === 'MASTER' ? undefined : brandCode,
    },
  });
}

function triggerImmediateSearch() {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  committedSearch.value = searchInput.value.trim();
  void fetchFeed(1);
}

function clearFilters() {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  searchInput.value = '';
  committedSearch.value = '';
  startDate.value = '';
  endDate.value = '';
  void fetchFeed(1);
}

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer);
  const trimmed = val.trim();

  if (trimmed.length === 0 && committedSearch.value !== '') {
    searchTimer = setTimeout(() => {
      committedSearch.value = '';
      void fetchFeed(1);
    }, 400);
    return;
  }

  if (trimmed.length >= 3) {
    searchTimer = setTimeout(() => {
      committedSearch.value = trimmed;
      void fetchFeed(1);
    }, 400);
  }
});

watch([startDate, endDate], () => {
  void fetchFeed(1);
});

watch([unitCode, activeBrand], () => {
  void fetchFeed(1);
  connectSse();
});

onMounted(() => {
  void fetchFeed(1);
  connectSse();
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
  activeAbortController?.abort();
  sseClient?.close();
});
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-2">
            <span class="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-black tracking-wider text-white">
              S.I.C.
            </span>
            <div>
              <h1 class="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Comunicados Técnicos
              </h1>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                Consulta operacional em tempo real • Chão de Fábrica
              </p>
            </div>
          </div>

          <div class="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

          <div class="flex items-center gap-1.5">
            <label for="unit-select" class="text-xs font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
              Unidade:
            </label>
            <select
              id="unit-select"
              :value="unitCode"
              @change="handleUnitChange"
              class="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              <option v-for="u in store.units" :key="u.code" :value="u.code">
                {{ u.code }} — {{ u.name }}
              </option>
            </select>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <span
            :class="[
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
              sseState === 'connected'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            ]"
          >
            <Radio class="h-3 w-3" :class="sseState === 'connected' ? 'animate-pulse' : ''" aria-hidden="true" />
            <span class="hidden sm:inline">{{ sseState === 'connected' ? 'Ao vivo' : 'Reconectando' }}</span>
          </span>

          <RouterLink
            :to="{ name: 'tv-mode', params: { unitCode, brandCode: activeBrand } }"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Abrir Modo TV para esta unidade e marca"
          >
            <Tv class="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            <span class="hidden sm:inline">Modo TV</span>
          </RouterLink>

          <ThemeToggle />

          <RouterLink
            to="/hub/gestao"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Lock class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Entrar / Gestão</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 space-y-5">
      <!-- KPI Strip -->
      <section aria-label="Indicadores operacionais" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 flex items-center justify-between">
          <div>
            <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Comunicados Ativos ({{ activeBrand }})
            </div>
            <div class="mt-1 text-3xl font-black text-slate-900 dark:text-white tabular-nums">
              {{ store.kpis.totalActive }}
            </div>
          </div>
          <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <Activity class="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 flex items-center justify-between">
          <div>
            <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Alertas Últimas 24h
            </div>
            <div class="mt-1 text-3xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {{ store.kpis.alerts24h }}
            </div>
          </div>
          <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Bell class="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
      </section>

      <!-- Abas por Marca -->
      <nav aria-label="Filtro por marca" class="flex flex-wrap items-center gap-2">
        <button
          v-for="brand in brandTabs"
          :key="brand.code"
          type="button"
          @click="selectBrand(brand.code)"
          :class="[
            'rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
            activeBrand === brand.code
              ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/30'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
          ]"
        >
          {{ brand.name }}
        </button>
      </nav>

      <!-- Barra de Busca e Datas -->
      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div class="relative flex-1">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="search"
            @keydown.enter="triggerImmediateSearch"
            placeholder="Buscar por modelo, SKU, projeto ou assunto (mín. 3 letras ou Enter)..."
            aria-label="Buscar comunicados"
            class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs">
            <Calendar class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <label for="start-date" class="text-slate-500">De:</label>
            <input
              id="start-date"
              v-model="startDate"
              type="date"
              class="bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>

          <div class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs">
            <Calendar class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <label for="end-date" class="text-slate-500">Até:</label>
            <input
              id="end-date"
              v-model="endDate"
              type="date"
              class="bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>

          <button
            v-if="searchInput || startDate || endDate"
            type="button"
            @click="clearFilters"
            class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
            Limpar
          </button>
        </div>
      </section>

      <!-- Erro -->
      <div
        v-if="store.error"
        class="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
      >
        {{ store.error }}
      </div>

      <!-- Loading Skeleton -->
      <div v-if="store.loading && store.items.length === 0" class="space-y-4">
        <div
          v-for="n in 3"
          :key="n"
          class="h-44 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
        />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="!store.loading && store.items.length === 0"
        class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center space-y-2"
      >
        <p class="text-base font-semibold text-slate-700 dark:text-slate-200">
          Nenhum comunicado ativo encontrado para {{ unitCode }} / {{ activeBrand }}.
        </p>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Ajuste os filtros de busca ou selecione outra marca acima.
        </p>
      </div>

      <!-- Feed de Comunicados -->
      <section v-else aria-label="Lista de comunicados" class="space-y-4">
        <CommunicationCard
          v-for="card in store.items"
          :key="card.dispatchId"
          :card="card"
          @open-detail="(id) => (selectedDispatchId = id)"
        />
      </section>

      <!-- Paginação -->
      <nav
        v-if="store.pagination.totalPages > 1"
        aria-label="Paginação"
        class="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-600 dark:text-slate-400"
      >
        <span class="tabular-nums">
          Página {{ store.pagination.page }} de {{ store.pagination.totalPages }} ({{ store.pagination.total }} registros)
        </span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="currentPage <= 1 || store.loading"
            @click="fetchFeed(currentPage - 1)"
            class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft class="h-3.5 w-3.5" aria-hidden="true" />
            Anterior
          </button>
          <button
            type="button"
            :disabled="currentPage >= store.pagination.totalPages || store.loading"
            @click="fetchFeed(currentPage + 1)"
            class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Próxima
            <ChevronRight class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </nav>
    </main>

    <CommunicationModal
      :dispatch-id="selectedDispatchId"
      @close="selectedDispatchId = null"
    />
  </div>
</template>
