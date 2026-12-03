<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ArrowLeft, Monitor, Radio, Search } from 'lucide-vue-next';
import { RouterLink, useRoute } from 'vue-router';
import { fetchPublicCommunications } from '@/api/http';
import {
  createCommunicationsSseClient,
  type CommunicationsSseClient,
  type SseConnectionState,
} from '@/api/sse';
import CommunicationCard from '@/components/CommunicationCard.vue';
import CommunicationModal from '@/components/CommunicationModal.vue';
import ThemeToggle from '@/components/ThemeToggle.vue';
import TvUrgentModal from '@/components/TvUrgentModal.vue';
import { formatClockDate, formatClockTime } from '@/composables/useFormatters';
import type { CommunicationCardDto } from '@/types/sic';

const route = useRoute();
const unitCode = computed(() => String(route.params.unitCode || 'SEST').toUpperCase());
const brandCode = computed(() => String(route.params.brandCode || 'MASTER').toUpperCase());

const items = ref<CommunicationCardDto[]>([]);
const kpis = ref({ totalActive: 0, alerts24h: 0 });
const loading = ref(true);
const error = ref<string | null>(null);
const searchFilter = ref('');
const selectedDispatchId = ref<number | null>(null);

const now = ref(new Date());
const sseState = ref<SseConnectionState>('connecting');
const urgentQueue = ref<CommunicationCardDto[]>([]);

let clockTimer: ReturnType<typeof setInterval> | null = null;
let sseClient: CommunicationsSseClient | null = null;
let abortController: AbortController | null = null;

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
  if (!q) return items.value;
  return items.value.filter((card) => {
    const model = `${card.model?.shortName ?? ''} ${card.rawModelName ?? ''} ${card.subject} ${card.projectCode ?? ''}`.toLowerCase();
    const skus = card.skus.map((s) => `${s.skuCode} ${s.combinationLabel ?? ''}`).join(' ').toLowerCase();
    return model.includes(q) || skus.includes(q);
  });
});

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
  <div class="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950">
    <header class="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div class="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <div class="flex items-center gap-3">
          <RouterLink
            :to="{ name: 'home-portal', params: { unitCode } }"
            class="rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Voltar ao Portal"
          >
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          </RouterLink>

          <div class="flex items-center gap-2.5">
            <Monitor class="h-6 w-6 text-sky-500" aria-hidden="true" />
            <div>
              <div class="flex items-center gap-2">
                <span class="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  TV CHÃO DE FÁBRICA
                </span>
                <span class="rounded-md bg-sky-600 px-2 py-0.5 text-xs font-bold text-white">
                  {{ unitCode }} • {{ brandCode }}
                </span>
              </div>
              <p class="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Terminal: {{ tvIdentifier }}
              </p>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3 sm:gap-5">
          <!-- Contadores -->
          <div class="flex items-center gap-2">
            <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-1.5 text-center">
              <div class="text-[10px] font-bold uppercase text-slate-500">Ativos</div>
              <div class="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                {{ kpis.totalActive }}
              </div>
            </div>
            <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-center">
              <div class="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Hoje (24h)</div>
              <div class="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                {{ kpis.alerts24h }}
              </div>
            </div>
          </div>

          <!-- Status SSE -->
          <span
            :class="[
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold',
              sseState === 'connected'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
            ]"
          >
            <Radio class="h-3.5 w-3.5" :class="sseState === 'connected' ? 'animate-pulse' : ''" aria-hidden="true" />
            {{ sseState === 'connected' ? 'SSE Ao vivo' : 'Reconectando...' }}
          </span>

          <!-- Relógio -->
          <div class="text-right leading-tight">
            <div class="text-2xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
              {{ formatClockTime(now) }}
            </div>
            <div class="text-[11px] uppercase text-slate-500 dark:text-slate-400">
              {{ formatClockDate(now) }}
            </div>
          </div>

          <ThemeToggle />
        </div>
      </div>
    </header>

    <main class="mx-auto w-full max-w-[1600px] flex-1 p-5 space-y-4">
      <div class="relative max-w-md">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          v-model="searchFilter"
          type="search"
          placeholder="Filtrar na tela por modelo ou SKU..."
          class="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
        />
      </div>

      <div v-if="error" class="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
        {{ error }}
      </div>

      <div v-else-if="loading" class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          v-for="n in 4"
          :key="n"
          class="h-48 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
        />
      </div>

      <div
        v-else-if="filteredItems.length === 0"
        class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-16 text-center text-slate-500 dark:text-slate-400"
      >
        Nenhum comunicado ativo para exibição neste painel.
      </div>

      <div v-else class="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <CommunicationCard
          v-for="card in filteredItems"
          :key="card.dispatchId"
          :card="card"
          large
          @open-detail="(id) => (selectedDispatchId = id)"
        />
      </div>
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
