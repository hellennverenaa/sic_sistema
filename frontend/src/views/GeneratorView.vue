<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import QRCode from 'qrcode';
import { Check, Loader2, Printer, QrCode, Search } from 'lucide-vue-next';
import {
  createIdempotencyKey,
  fetchAdminModels,
  updateAdminSku,
} from '@/api/http';
import { brandBadgeClasses } from '@/composables/useFormatters';
import { useCommunicationsStore } from '@/stores/communications.store';
import type { AdminModelItemDto } from '@/types/sic';

const commStore = useCommunicationsStore();

const unitCode = ref('SEST');
const brandFilter = ref('MASTER');
const searchInput = ref('');
const committedSearch = ref('');

const models = ref<AdminModelItemDto[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

const selectedIds = ref<Set<number>>(new Set());
const qrDataUrls = ref<Record<number, string>>({});
const editingSkuId = ref<number | null>(null);
const editingCombination = ref('');
const savingSku = ref(false);

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let abortController: AbortController | null = null;

const selectedModels = computed(() =>
  models.value.filter((m) => selectedIds.value.has(m.id)),
);

async function loadModels() {
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;

  try {
    const res = await fetchAdminModels(
      {
        brandCode: brandFilter.value === 'MASTER' ? undefined : brandFilter.value,
        search: committedSearch.value || undefined,
        onlyActive: true,
        page: 1,
        limit: 40,
      },
      abortController.signal,
    );
    models.value = res.items;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Erro ao carregar modelos.';
  } finally {
    loading.value = false;
  }
}

async function generateQrForModel(model: AdminModelItemDto) {
  const origin = window.location.origin;
  const targetUrl = `${origin}/qr/${unitCode.value}/${model.brand.code}/${model.qrSlug}`;
  qrDataUrls.value[model.id] = await QRCode.toDataURL(targetUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

async function toggleModelSelection(model: AdminModelItemDto) {
  const next = new Set(selectedIds.value);
  if (next.has(model.id)) {
    next.delete(model.id);
  } else {
    next.add(model.id);
    if (!qrDataUrls.value[model.id]) {
      await generateQrForModel(model);
    }
  }
  selectedIds.value = next;
}

function startEditSku(skuId: number, currentCombination: string | null) {
  editingSkuId.value = skuId;
  editingCombination.value = currentCombination ?? '';
}

async function saveSkuCombination(model: AdminModelItemDto, skuId: number) {
  if (savingSku.value) return;
  savingSku.value = true;
  try {
    const updated = await updateAdminSku(
      skuId,
      { combination: editingCombination.value.trim() || null },
      createIdempotencyKey(),
    );
    const targetSku = model.skus.find((s) => s.id === skuId);
    if (targetSku) targetSku.combination = updated.combination;
    editingSkuId.value = null;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao atualizar combinação.';
  } finally {
    savingSku.value = false;
  }
}

function handlePrint() {
  window.print();
}

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer);
  const trimmed = val.trim();

  if (trimmed.length === 0 && committedSearch.value !== '') {
    searchTimer = setTimeout(() => {
      committedSearch.value = '';
      void loadModels();
    }, 400);
    return;
  }

  if (trimmed.length >= 3) {
    searchTimer = setTimeout(() => {
      committedSearch.value = trimmed;
      void loadModels();
    }, 400);
  }
});

watch(brandFilter, () => {
  void loadModels();
});

watch(unitCode, async () => {
  for (const model of selectedModels.value) {
    await generateQrForModel(model);
  }
});

onMounted(async () => {
  await commStore.ensureMetadata();
  await loadModels();
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
  abortController?.abort();
});
</script>

<template>
  <div class="w-full">
    <main class="mx-auto w-full max-w-7xl space-y-5">
      <div class="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Gerador de Placas QR Code (54×86mm • A4)
          </h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Selecione os modelos do catálogo ERP para gerar placas Pé-Confirmado prontas para impressão.
          </p>
        </div>

        <button
          type="button"
          :disabled="selectedModels.length === 0"
          @click="handlePrint"
          class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-40 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
        >
          <Printer class="h-4 w-4" aria-hidden="true" />
          Imprimir <span class="font-mono tabular-nums">{{ selectedModels.length }}</span> Placa(s)
        </button>
      </div>

      <!-- Filtros -->
      <section class="no-print flex flex-wrap lg:flex-nowrap items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div class="relative flex-1 min-w-[220px]">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            v-model="searchInput"
            type="search"
            @keydown.enter="committedSearch = searchInput.trim(); loadModels()"
            placeholder="Buscar modelo, descrição ERP ou SKU..."
            class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
          />
        </div>

        <select
          v-model="unitCode"
          class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
        >
          <option v-for="u in commStore.units" :key="u.code" :value="u.code">
            Unidade {{ u.code }}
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
      </section>

      <div
        v-if="error"
        class="no-print rounded-xl border border-red-200/80 dark:border-red-900/60 border-l-4 border-l-red-600 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-red-800 dark:text-red-300 shadow-sm"
      >
        {{ error }}
      </div>

      <!-- Pré-visualização de Impressão A4 (54x86mm) -->
      <section v-if="selectedModels.length > 0" class="space-y-3">
        <h2 class="no-print text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Pré-visualização das Placas (54×86mm)
        </h2>

        <div class="print-plate-grid grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div
            v-for="model in selectedModels"
            :key="`plate-${model.id}`"
            class="print-plate rounded-md border border-slate-300 bg-white text-slate-900 p-3 flex flex-col items-center justify-between text-center shadow-xs"
            style="width: 54mm; height: 86mm;"
          >
            <div class="w-full space-y-1">
              <div class="flex items-center justify-between text-[9px] font-black uppercase tracking-wider border-b border-slate-200 pb-1">
                <span>{{ model.brand.code }}</span>
                <span>{{ unitCode }}</span>
              </div>
              <div class="text-xs font-extrabold leading-tight line-clamp-2 pt-1">
                {{ model.shortName }}
              </div>
            </div>

            <img
              v-if="qrDataUrls[model.id]"
              :src="qrDataUrls[model.id]"
              :alt="`QR Code ${model.shortName}`"
              class="w-32 h-32 object-contain"
            />

            <div class="w-full border-t border-slate-200 pt-1.5 space-y-0.5">
              <div class="text-[9px] font-bold uppercase text-blue-800">
                S.I.C. • Pé-Confirmado
              </div>
              <div class="text-[8px] font-mono text-slate-500 truncate">
                {{ model.qrSlug }}
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Lista de Modelos -->
      <section class="no-print space-y-3">
        <div v-if="loading" class="flex items-center justify-center py-12 text-slate-500 gap-2 text-xs">
          <Loader2 class="h-4 w-4 animate-spin" />
          Carregando catálogo...
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="model in models"
            :key="model.id"
            :class="[
              'rounded-2xl border p-5 shadow-sm space-y-3.5 transition-all duration-150',
              selectedIds.has(model.id)
                ? 'border-[#4d46e0] bg-indigo-50/30 dark:border-indigo-500 dark:bg-indigo-950/20'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700',
            ]"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <span
                  :class="[
                    'inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider mb-1.5',
                    brandBadgeClasses(model.brand.code),
                  ]"
                >
                  {{ model.brand.code }}
                </span>
                <h3 class="text-sm font-bold text-slate-900 dark:text-white">
                  {{ model.shortName }}
                </h3>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {{ model.erpDescription }}
                </p>
              </div>

              <button
                type="button"
                @click="toggleModelSelection(model)"
                :class="[
                  'inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold shrink-0 transition-all duration-150',
                  selectedIds.has(model.id)
                    ? 'bg-[#1e40af] text-white shadow-sm'
                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800',
                ]"
              >
                <QrCode class="h-3.5 w-3.5" />
                {{ selectedIds.has(model.id) ? 'Selecionado' : 'Selecionar' }}
              </button>
            </div>

            <!-- SKUs do Modelo -->
            <div class="space-y-1.5 border-t border-slate-200/80 dark:border-slate-800 pt-3">
              <div
                v-for="sku in model.skus"
                :key="sku.id"
                class="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div class="flex items-center gap-2">
                  <span class="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                    {{ sku.skuCode }}
                  </span>
                  <span v-if="editingSkuId !== sku.id" class="text-slate-500 dark:text-slate-400">
                    {{ sku.combination || 'Sem combinação' }}
                  </span>
                </div>

                <div v-if="editingSkuId === sku.id" class="flex items-center gap-1.5">
                  <input
                    v-model="editingCombination"
                    type="text"
                    placeholder="Ex: BLACK/WHITE"
                    class="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                  />
                  <button
                    type="button"
                    :disabled="savingSku"
                    @click="saveSkuCombination(model, sku.id)"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#1e40af] hover:bg-[#1e3a8a] text-white transition-all duration-150"
                  >
                    <Check class="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  v-else
                  type="button"
                  @click="startEditSku(sku.id, sku.combination)"
                  class="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Editar cor
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>
