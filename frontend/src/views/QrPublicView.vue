<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ArrowLeft, Loader2, QrCode, Tag } from 'lucide-vue-next';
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
    <header class="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div class="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <RouterLink
            :to="{ name: 'home-portal', params: { unitCode, brandCode } }"
            class="rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Voltar ao portal"
          >
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          </RouterLink>
          <QrCode class="h-5 w-5 text-sky-500 shrink-0" aria-hidden="true" />
          <div class="min-w-0">
            <div class="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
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

    <main class="mx-auto w-full max-w-3xl flex-1 p-4 space-y-4">
      <div v-if="loading && !data" class="flex items-center justify-center py-16 text-slate-500 gap-2">
        <Loader2 class="h-5 w-5 animate-spin" aria-hidden="true" />
        <span>Consultando ficha do modelo...</span>
      </div>

      <div v-else-if="error" class="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300">
        {{ error }}
      </div>

      <template v-else-if="data">
        <!-- Cabeçalho do Modelo -->
        <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span
              :class="[
                'rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase',
                brandBadgeClasses(data.model.brand.code),
              ]"
            >
              {{ data.model.brand.code }}
            </span>
            <span class="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Unidade {{ unitCode }}
            </span>
          </div>
          <h2 class="text-lg font-extrabold text-slate-900 dark:text-white">
            {{ data.model.shortName }}
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            {{ data.model.erpDescription }}
          </p>
        </section>

        <!-- Filtro por Combinação / SKU -->
        <section v-if="data.availableCombinations.length > 0" class="space-y-2">
          <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Filtrar por SKU / Combinação
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              @click="selectedSku = ''"
              :class="[
                'rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors',
                selectedSku === ''
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300',
              ]"
            >
              Todas ({{ data.availableCombinations.length }})
            </button>

            <button
              v-for="comb in data.availableCombinations"
              :key="comb.id"
              type="button"
              @click="selectedSku = comb.skuCode"
              :class="[
                'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition-colors',
                selectedSku === comb.skuCode
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300',
              ]"
            >
              <Tag class="h-3 w-3 shrink-0" aria-hidden="true" />
              <span class="font-mono">{{ comb.skuCode }}</span>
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
            class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400"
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
