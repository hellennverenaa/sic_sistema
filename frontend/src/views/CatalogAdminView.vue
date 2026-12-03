<script setup lang="ts">
import { ref } from 'vue';
import { CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-vue-next';
import { createIdempotencyKey, importCatalogXlsx } from '@/api/http';
import type { ErpImportSummaryDto } from '@/types/sic';

const selectedFile = ref<File | null>(null);
const dragging = ref(false);
const uploading = ref(false);
const error = ref<string | null>(null);
const summary = ref<ErpImportSummaryDto | null>(null);
const idempotencyKey = ref<string>(createIdempotencyKey());

function handleSelectFile(file: File | null) {
  error.value = null;
  summary.value = null;
  if (!file) {
    selectedFile.value = null;
    return;
  }

  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
    error.value = 'Formato inválido. Selecione uma planilha .xlsx ou .xls do ERP.';
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    error.value = 'Arquivo excede o limite de 15 MB.';
    return;
  }

  selectedFile.value = file;
  idempotencyKey.value = createIdempotencyKey();
}

function onInputChange(event: Event) {
  const input = event.target as HTMLInputElement;
  handleSelectFile(input.files?.[0] ?? null);
}

function onDrop(event: DragEvent) {
  dragging.value = false;
  handleSelectFile(event.dataTransfer?.files?.[0] ?? null);
}

async function handleUpload() {
  if (!selectedFile.value || uploading.value) return;

  uploading.value = true;
  error.value = null;

  try {
    summary.value = await importCatalogXlsx(selectedFile.value, idempotencyKey.value);
    idempotencyKey.value = createIdempotencyKey();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Falha ao importar planilha ERP.';
  } finally {
    uploading.value = false;
  }
}
</script>

<template>
  <div class="w-full">
    <main class="mx-auto w-full max-w-3xl space-y-5">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Importação de Catálogo ERP (.xlsx)
        </h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          O importador ignora as 3 primeiras linhas de cabeçalho, deduplica por (Marca, Descrição, Produto) e atualiza modelos e SKUs em lote.
        </p>
      </div>

      <section
        @dragover.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent="onDrop"
        :class="[
          'rounded-2xl border-2 border-dashed p-10 text-center shadow-sm transition-all duration-150 space-y-4',
          dragging
            ? 'border-[#4d46e0] bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
            : 'border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-900',
        ]"
      >
        <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
          <UploadCloud class="h-7 w-7" aria-hidden="true" />
        </div>

        <div class="space-y-1">
          <p class="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Arraste a planilha do ERP aqui ou selecione do computador
          </p>
          <p class="text-xs text-slate-500">
            Formatos aceitos: <code class="font-mono">.xlsx</code>, <code class="font-mono">.xls</code> (máx. 15 MB)
          </p>
        </div>

        <div>
          <label class="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all duration-150">
            <FileSpreadsheet class="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Escolher Arquivo</span>
            <input type="file" accept=".xlsx,.xls" class="sr-only" @change="onInputChange" />
          </label>
        </div>

        <div v-if="selectedFile" class="pt-2 space-y-3">
          <div class="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-1.5 text-xs font-mono font-medium text-slate-800 dark:text-slate-200">
            <FileSpreadsheet class="h-3.5 w-3.5 text-slate-500" />
            <span>{{ selectedFile.name }}</span>
          </div>

          <div>
            <button
              type="button"
              :disabled="uploading"
              @click="handleUpload"
              class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
            >
              <Loader2 v-if="uploading" class="h-4 w-4 animate-spin" />
              {{ uploading ? 'Processando planilha...' : 'Importar Catálogo Agora' }}
            </button>
          </div>
        </div>
      </section>

      <div
        v-if="error"
        class="rounded-xl border border-red-200/80 dark:border-red-900/60 border-l-4 border-l-red-600 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-red-800 dark:text-red-300 shadow-sm"
      >
        {{ error }}
      </div>

      <section
        v-if="summary"
        class="rounded-2xl border border-slate-200/80 dark:border-slate-800 border-l-4 border-l-emerald-600 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
      >
        <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 class="h-4 w-4" aria-hidden="true" />
          Importação concluída com sucesso
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Linhas Lidas</div>
            <div class="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{{ summary.totalRowsRead }}</div>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Deduplicadas</div>
            <div class="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{{ summary.deduplicatedRows }}</div>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Ignoradas</div>
            <div class="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{{ summary.skippedRows }}</div>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Marcas</div>
            <div class="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{{ summary.brandsProcessed }}</div>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Modelos Upsert</div>
            <div class="mt-0.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {{ summary.modelsUpserted }}
            </div>
          </div>
          <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">SKUs Upsert</div>
            <div class="mt-0.5 font-mono text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums">
              {{ summary.skusUpserted }}
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>
