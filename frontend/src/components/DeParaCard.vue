<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next';
import type { CommunicationChangeDto } from '@/types/sic';

defineProps<{
  changes: CommunicationChangeDto[];
  large?: boolean;
}>();
</script>

<template>
  <div
    v-if="changes.length === 0"
    class="rounded-xl border border-red-200/80 dark:border-red-900/60 border-l-2 border-l-red-600 dark:border-l-red-500 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-300 flex items-center gap-2"
  >
    <AlertTriangle class="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
    <span class="font-medium">Sem bloco DE/PARA cadastrado — retenção obrigatória até preenchimento.</span>
  </div>

  <div v-else class="space-y-2">
    <div
      v-for="(change, index) in changes"
      :key="change.id || index"
      class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3 py-1.5">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          {{ change.processName || `Alteração #${index + 1}` }}
        </span>
        <div v-if="change.targetSkuCodes?.length" class="flex flex-wrap gap-1">
          <span
            v-for="sku in change.targetSkuCodes"
            :key="sku"
            class="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 font-mono tabular-nums text-[10px] font-medium text-slate-700 dark:text-slate-300"
          >
            {{ sku }}
          </span>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
        <div class="border-l-2 border-l-red-600 dark:border-l-red-500 bg-red-50/60 dark:bg-red-950/25 px-3 py-2.5">
          <div class="mb-1 text-[10px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
            DE (Anterior)
          </div>
          <p
            :class="[
              'whitespace-pre-wrap break-words text-slate-900 dark:text-slate-100 leading-snug',
              large ? 'text-base font-medium' : 'text-sm',
            ]"
          >
            {{ change.fromText }}
          </p>
        </div>

        <div class="border-l-2 border-l-emerald-600 dark:border-l-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2.5">
          <div class="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            PARA (Novo)
          </div>
          <p
            :class="[
              'whitespace-pre-wrap break-words text-slate-900 dark:text-slate-100 leading-snug font-medium',
              large ? 'text-base font-semibold' : 'text-sm',
            ]"
          >
            {{ change.toText }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
