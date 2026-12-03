<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ArrowLeft, Loader2, QrCode } from 'lucide-vue-next';
import { RouterLink, useRoute } from 'vue-router';
import { fetchPublicQr } from '@/api/http';
import CommunicationCard from '@/components/CommunicationCard.vue';
import CommunicationModal from '@/components/CommunicationModal.vue';
import ThemeToggle from '@/components/ThemeToggle.vue';
import { brandBadgeClasses } from '@/composables/useFormatters';
import type { PublicQrResponseDto } from '@/types/sic';

const route = useRoute();
const unitCode = computed(() => String(route.params.unitCode || 'SEST').toUpperCase());
const brandCode = computed(() => String(route.params.brandCode || 'FILA').toUpperCase());
const slug = computed(() => String(route.params.slug || ''));

const data = ref<PublicQrResponseDto | null>(null);
const selectedSku = ref<string>('');
const loading = ref(true);
const error = ref<string | null>(null);
const selectedDispatchId = ref<number | null>(null);

let abortController: AbortController | null = null;

async function loadQr() {
  if (!slug.value) return;
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;

  try {
    data.value = await fetchPublicQr(
      unitCode.value,
      brandCode.value,
      slug.value,
      selectedSku.value || undefined,
      abortController.signal,
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Modelo não encontrado para este QR Code.';
  } finally {
    loading.value = false;
  }
}

watch([unitCode, brandCode, slug, selectedSku], () => {
  void loadQr();
});

onMounted(() => {
  void loadQr();
});

onUnmounted(() => {
  abortController?.abort();
});
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
    <header class="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div class="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <RouterLink
            :to="{ name: 'home-portal', params: { unitCode, brandCode } }"
            class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 shrink-0"
            aria-label="Voltar ao portal"
          >
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          </RouterLink>
          <QrCode class="h-4 w-4 text-slate-600 dark:text-slate-400 shrink-0" aria-hidden="true" />
          <div class="min-w-0">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono">
              Pé-Confirmado • {{ unitCode }}
            </div>
            <h1 class="text-sm font-bold text-slate-900 dark:text-white truncate">
              {{ data?.model.shortName || slug }}
            </h1>
          </div>
        </div>

        <ThemeToggle />
      </div>
    </header>

    <main class="mx-auto w-full max-w-4xl flex-1 p-4 space-y-4">
      <div v-if="loading && !data" class="flex items-center justify-center py-16 text-slate-500 gap-2 text-xs">
        <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Consultando ficha do modelo...</span>
      </div>

      <div
        v-else-if="error"
        class="rounded-md border border-slate-200 dark:border-slate-800 border-l-2 border-l-red-600 bg-red-50 dark:bg-red-950/30 p-4 text-xs font-medium text-red-800 dark:text-red-300"
      >
        {{ error }}
      </div>

      <template v-else-if="data">
        <!-- Cabeçalho do Modelo -->
        <section class="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 shadow-xs">
          <div class="flex flex-wrap items-center gap-1.5">
            <span
              :class="[
                'rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                brandBadgeClasses(data.model.brand.code),
              ]"
            >
              {{ data.model.brand.code }}
            </span>
            <span class="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Unidade {{ unitCode }}
            </span>
          </div>
          <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {{ data.model.shortName }}
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            {{ data.model.erpDescription }}
          </p>
        </section>

        <!-- Filtro por Combinação / SKU -->
        <section v-if="data.availableCombinations.length > 0" class="space-y-2">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Filtrar por SKU / Combinação
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button
              type="button"
              @click="selectedSku = ''"
              :class="[
                'h-8 rounded-md px-3 text-xs font-semibold transition-colors duration-150',
                selectedSku === ''
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
              ]"
            >
              Todas (<span class="font-mono tabular-nums">{{ data.availableCombinations.length }}</span>)
            </button>

            <button
              v-for="comb in data.availableCombinations"
              :key="comb.id"
              type="button"
              @click="selectedSku = comb.skuCode"
              :class="[
                'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs transition-colors duration-150',
                selectedSku === comb.skuCode
                  ? 'bg-blue-700 text-white font-semibold'
                  : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
              ]"
            >
              <span class="font-mono tabular-nums font-semibold">{{ comb.skuCode }}</span>
              <span v-if="comb.combination" class="opacity-80">• {{ comb.combination }}</span>
            </button>
          </div>
        </section>

        <!-- Comunicados -->
        <section class="space-y-3">
          <div v-if="loading" class="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
            Atualizando comunicados...
          </div>

          <div
            v-if="data.items.length === 0"
            class="rounded-lg border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-8 text-center text-xs text-slate-500 dark:text-slate-400"
          >
            Nenhum comunicado ativo para este modelo/combinação na unidade {{ unitCode }}.
          </div>

          <CommunicationCard
            v-for="card in data.items"
            :key="card.dispatchId"
            :card="card"
            @open-detail="(id) => (selectedDispatchId = id)"
          />
        </section>
      </template>
    </main>

    <CommunicationModal
      :dispatch-id="selectedDispatchId"
      @close="selectedDispatchId = null"
    />
  </div>
</template>
