<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ArrowLeft, Eye, Search, X } from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { fetchPublicCommunications } from '@/api/http';
import {
  createCommunicationsSseClient,
  type CommunicationsSseClient,
  type SseConnectionState,
} from '@/api/sse';
import CommunicationModal from '@/components/CommunicationModal.vue';
import ThemeToggle from '@/components/ThemeToggle.vue';
import TvUrgentModal from '@/components/TvUrgentModal.vue';
import { formatClockDate, formatClockTime, formatDateTime } from '@/composables/useFormatters';
import { useCommunicationsStore } from '@/stores/communications.store';
import type { CommunicationCardDto } from '@/types/sic';

const route = useRoute();
const router = useRouter();
const store = useCommunicationsStore();

const unitCode = computed(() => String(route.params.unitCode || 'SEST').toUpperCase());
const brandCode = computed(() => String(route.params.brandCode || 'MASTER').toUpperCase());

const items = ref<CommunicationCardDto[]>([]);
const kpis = ref({ totalActive: 0, alerts24h: 0 });
const loading = ref(true);
const error = ref<string | null>(null);
const searchFilter = ref('');
const startDate = ref('');
const endDate = ref('');
const selectedDispatchId = ref<number | null>(null);

const now = ref(new Date());
const sseState = ref<SseConnectionState>('connecting');
const urgentQueue = ref<CommunicationCardDto[]>([]);

let clockTimer: ReturnType<typeof setInterval> | null = null;
let sseClient: CommunicationsSseClient | null = null;
let abortController: AbortController | null = null;

const currentUnitName = computed(() => {
  const fromStore = store.units.find((u) => u.code.toUpperCase() === unitCode.value);
  if (fromStore?.name) return fromStore.name.toUpperCase();
  const fromItems = items.value[0]?.unit?.name;
  if (fromItems) return fromItems.toUpperCase();
  return unitCode.value;
});

const brandTabs = computed(() => {
  const dynamic = store.brands.map((b) => ({
    code: b.code.toUpperCase(),
    name: b.name,
  }));
  return [{ code: 'MASTER', name: 'MASTER' }, ...dynamic];
});

const tvIdentifier = computed(() => {
  const key = `sic-tv-id-${unitCode.value}-${brandCode.value}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const generated = `TV-${unitCode.value}-${brandCode.value}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `TV-${unitCode.value}-${brandCode.value}`;
  }
});

const filteredItems = computed(() => {
  const q = searchFilter.value.trim().toLowerCase();
  const startTs = startDate.value ? new Date(`${startDate.value}T00:00:00`).getTime() : null;
  const endTs = endDate.value ? new Date(`${endDate.value}T23:59:59.999`).getTime() : null;

  return items.value.filter((card) => {
    if (q) {
      const model = `${card.model?.shortName ?? ''} ${card.rawModelName ?? ''} ${card.subject} ${card.operation ?? ''} ${card.projectCode ?? ''}`.toLowerCase();
      const skus = card.skus.map((s) => `${s.skuCode} ${s.combinationLabel ?? ''}`).join(' ').toLowerCase();
      if (!model.includes(q) && !skus.includes(q)) return false;
    }

    if (startTs !== null || endTs !== null) {
      const rawDate = card.approvedAt || card.createdAt;
      const cardTs = rawDate ? new Date(rawDate).getTime() : NaN;
      if (Number.isNaN(cardTs)) return false;
      if (startTs !== null && cardTs < startTs) return false;
      if (endTs !== null && cardTs > endTs) return false;
    }

    return true;
  });
});

function handleUnitChange(event: Event) {
  const nextUnit = (event.target as HTMLSelectElement).value;
  void router.push({
    name: 'tv-mode',
    params: {
      unitCode: nextUnit,
      brandCode: brandCode.value,
    },
  });
}

function selectBrand(nextBrand: string) {
  void router.push({
    name: 'tv-mode',
    params: {
      unitCode: unitCode.value,
      brandCode: nextBrand,
    },
  });
}

function clearFilters() {
  searchFilter.value = '';
  startDate.value = '';
  endDate.value = '';
}

async function loadInitial() {
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;

  try {
    const res = await fetchPublicCommunications(
      {
        unitCode: unitCode.value,
        brandCode: brandCode.value === 'MASTER' ? undefined : brandCode.value,
        limit: 50,
      },
      abortController.signal,
    );
    items.value = res.items;
    kpis.value = res.kpis;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Falha ao carregar comunicados da TV.';
  } finally {
    loading.value = false;
  }
}

function connectSse() {
  sseClient?.close();
  sseClient = createCommunicationsSseClient({
    unitCode: unitCode.value,
    brandCode: brandCode.value,
    onStateChange: (state) => {
      sseState.value = state;
    },
    onNewCommunication: (card) => {
      // Injeta direto no estado reativo (zero refetch)
      if (!items.value.some((i) => i.dispatchId === card.dispatchId)) {
        items.value = [card, ...items.value];
        kpis.value = {
          totalActive: kpis.value.totalActive + 1,
          alerts24h: kpis.value.alerts24h + 1,
        };
      }
      if (!urgentQueue.value.some((q) => q.dispatchId === card.dispatchId)) {
        urgentQueue.value = [...urgentQueue.value, card];
      }
    },
  });
}

function handleConfirmedAlert(dispatchId: number) {
  urgentQueue.value = urgentQueue.value.filter((item) => item.dispatchId !== dispatchId);
}

watch([unitCode, brandCode], () => {
  void loadInitial();
  connectSse();
});

onMounted(() => {
  clockTimer = setInterval(() => {
    now.value = new Date();
  }, 1000);
  void store.ensureMetadata().catch(() => undefined);
  void loadInitial();
  connectSse();
});

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer);
  abortController?.abort();
  sseClient?.close();
});
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
    <!-- Cabeçalho padrão S.I.C. full-width -->
    <header class="sticky top-0 z-30 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shadow-sm">
      <div class="w-full px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <!-- Esquerda: Voltar + Logo + Título + Pavilhão -->
        <div class="flex flex-wrap items-center gap-4 min-w-0">
          <RouterLink
            :to="{ name: 'home-portal', params: { unitCode, brandCode: brandCode === 'MASTER' ? undefined : brandCode } }"
            class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-[transform,background-color] duration-150 ease-out active:scale-95 shrink-0"
            title="Voltar ao Portal"
            aria-label="Voltar ao Portal"
          >
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          </RouterLink>

          <div class="flex items-center gap-3 shrink-0">
            <img
              src="https://i.postimg.cc/g2FBDT1t/Captura-de-tela-2026-04-28-110229-removebg-preview.png"
              alt="Logo S.I.C."
              class="w-11 h-11 object-contain shrink-0"
            />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h1 class="text-3xl font-black italic tracking-tighter text-slate-900 dark:text-white leading-none">
                  S.I.C.
                </h1>
                <span class="rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  GRUPO DASS
                </span>
              </div>
              <p class="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                SISTEMA INFORMATIVO DE COMUNICADOS | U. {{ currentUnitName }}
              </p>
            </div>
          </div>

          <div class="hidden md:block h-9 w-px bg-slate-200 dark:bg-slate-800 shrink-0" aria-hidden="true" />

          <div class="text-lg font-black uppercase tracking-wider text-slate-700 dark:text-blue-400">
            PAVILHÃO: {{ brandCode }}
          </div>
        </div>

        <!-- Direita: Relógio + Contadores soltos + SSE + Tema -->
        <div class="flex flex-wrap items-center gap-4 md:gap-5 shrink-0">
          <div class="bg-slate-100 dark:bg-slate-900 rounded-xl px-5 py-2 border border-slate-200 dark:border-slate-700 text-right leading-tight">
            <div class="text-2xl font-black tabular-nums text-slate-900 dark:text-white leading-none">
              {{ formatClockTime(now) }}
            </div>
            <div class="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 tabular-nums">
              {{ formatClockDate(now) }}
            </div>
          </div>

          <div class="flex items-center gap-5">
            <div class="text-center leading-tight">
              <div class="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                ATIVOS
              </div>
              <div class="text-2xl font-black text-blue-600 dark:text-blue-400 tabular-nums leading-none mt-0.5">
                {{ kpis.totalActive }}
              </div>
            </div>

            <div class="text-center leading-tight">
              <div class="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                HOJE
              </div>
              <div class="text-2xl font-black text-orange-500 dark:text-orange-400 tabular-nums leading-none mt-0.5">
                {{ kpis.alerts24h }}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <span
              class="inline-flex h-8 items-center gap-1.5 px-2 text-xs font-semibold text-slate-500 dark:text-slate-400"
              :title="`Terminal ${tvIdentifier} • ${sseState === 'connected' ? 'SSE Ao vivo' : 'Reconectando...'}`"
            >
              <span
                :class="[
                  'h-2 w-2 rounded-full shrink-0',
                  sseState === 'connected' ? 'bg-emerald-500' : 'bg-amber-500',
                ]"
                aria-hidden="true"
              />
              <span class="hidden lg:inline text-[11px] font-bold uppercase tracking-wider">
                {{ sseState === 'connected' ? 'Ao vivo' : 'Reconectando' }}
              </span>
            </span>

            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>

    <!-- Seletor de Unidade e Abas de Marca (alinhado à esquerda, full-width) -->
    <div class="w-full bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
      <div class="w-full px-4 md:px-6 py-2.5 flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-2 shrink-0">
          <label for="tv-unit-select" class="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Unidade:
          </label>
          <select
            id="tv-unit-select"
            :value="unitCode"
            @change="handleUnitChange"
            class="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option v-for="u in store.units" :key="u.code" :value="u.code">
              {{ u.code }} — {{ u.name }}
            </option>
          </select>
        </div>

        <div class="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" aria-hidden="true" />

        <nav aria-label="Filtro por marca" class="flex items-center gap-1.5 overflow-x-auto py-0.5">
          <button
            v-for="brand in brandTabs"
            :key="brand.code"
            type="button"
            @click="selectBrand(brand.code)"
            :class="[
              'rounded-lg px-3.5 py-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
              brandCode === brand.code
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200',
            ]"
          >
            {{ brand.code }}
          </button>
        </nav>
      </div>
    </div>

    <!-- Conteúdo principal full-width -->
    <main class="w-full flex-1 px-4 md:px-6 py-4 space-y-4">
      <!-- Barra de Pesquisa -->
      <section class="w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col lg:flex-row lg:items-end gap-4">
        <div class="flex-1 min-w-0">
          <label
            for="tv-search-comm"
            class="block mb-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            PESQUISAR COMUNICADO
          </label>
          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              id="tv-search-comm"
              v-model="searchFilter"
              type="search"
              placeholder="Filtrar na tela por modelo, SKU, operação ou assunto..."
              class="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>
        </div>

        <div class="flex flex-wrap items-end gap-3 shrink-0">
          <div>
            <label
              for="tv-start-date"
              class="block mb-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              INÍCIO
            </label>
            <input
              id="tv-start-date"
              v-model="startDate"
              type="date"
              class="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              for="tv-end-date"
              class="block mb-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              FIM
            </label>
            <input
              id="tv-end-date"
              v-model="endDate"
              type="date"
              class="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <button
            v-if="searchFilter || startDate || endDate"
            type="button"
            @click="clearFilters"
            class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
            Limpar
          </button>
        </div>
      </section>

      <!-- Erro -->
      <div
        v-if="error"
        class="rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-red-600 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs font-semibold text-red-800 dark:text-red-300"
      >
        {{ error }}
      </div>

      <!-- Lista de Comunicados em Linhas-Card -->
      <section
        aria-label="Comunicados do painel TV"
        class="w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
      >
        <!-- Cabeçalho 12 colunas -->
        <div class="hidden md:grid md:grid-cols-12 items-center gap-3 px-6 py-3 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
          <div class="col-span-2">DATA</div>
          <div class="col-span-2">OPERAÇÃO</div>
          <div class="col-span-4">MODELO</div>
          <div class="col-span-3">ASSUNTO</div>
          <div class="col-span-1 text-right">AÇÃO</div>
        </div>

        <!-- Loading Skeleton -->
        <div v-if="loading" class="pt-2.5">
          <div
            v-for="n in 6"
            :key="n"
            class="h-16 mx-2 mb-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
          />
        </div>

        <!-- Empty State -->
        <div
          v-else-if="filteredItems.length === 0"
          class="p-12 text-center text-sm font-semibold text-slate-500 dark:text-slate-400"
        >
          Nenhum comunicado ativo para exibição neste painel.
        </div>

        <!-- Linhas-Card -->
        <div v-else class="pt-2.5">
          <article
            v-for="card in filteredItems"
            :key="card.dispatchId"
            @click="selectedDispatchId = card.dispatchId"
            class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-3 p-4 mx-2 mb-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 hover:border-blue-400 dark:hover:border-blue-500 transition-colors duration-150 bg-white dark:bg-slate-800 cursor-pointer"
          >
            <!-- DATA -->
            <div class="md:col-span-2 text-xs md:text-sm font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              {{ formatDateTime(card.approvedAt || card.createdAt) }}
            </div>

            <!-- OPERAÇÃO -->
            <div class="md:col-span-2 min-w-0">
              <span class="inline-flex items-center bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/80 rounded-lg px-3 py-1 text-xs font-black uppercase max-w-full truncate">
                {{ card.operation || 'GERAL' }}
              </span>
            </div>

            <!-- MODELO -->
            <div class="md:col-span-4 min-w-0">
              <div class="text-base md:text-lg font-black text-slate-800 dark:text-white uppercase truncate">
                <span
                  v-if="brandCode === 'MASTER' && card.brand?.code"
                  class="text-blue-600 dark:text-blue-400 mr-1.5"
                >
                  [{{ card.brand.code }}]
                </span>
                <span>{{ card.model?.shortName || card.rawModelName || card.subject }}</span>
              </div>
            </div>

            <!-- ASSUNTO -->
            <div class="md:col-span-3 min-w-0">
              <p class="text-xs text-slate-400 truncate" :title="card.subject">
                {{ card.subject }}
              </p>
            </div>

            <!-- AÇÃO -->
            <div class="md:col-span-1 flex items-center justify-end">
              <button
                type="button"
                @click.stop="selectedDispatchId = card.dispatchId"
                aria-label="Ver detalhes do comunicado"
                title="Ver detalhes completos, DE / PARA, SKUs e anexos"
                class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:border-blue-500 dark:hover:bg-blue-950/60 dark:hover:text-blue-400 transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Eye class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>
      </section>
    </main>

    <TvUrgentModal
      :queue="urgentQueue"
      :unit-code="unitCode"
      :tv-identifier="tvIdentifier"
      @confirmed="handleConfirmedAlert"
    />

    <CommunicationModal
      :dispatch-id="selectedDispatchId"
      @close="selectedDispatchId = null"
    />
  </div>
</template>
