<script setup lang="ts">
import { AlertTriangle, ArrowRight } from 'lucide-vue-next';
import type { CommunicationChangeDto } from '@/types/sic';

defineProps<{
  changes: CommunicationChangeDto[];
  large?: boolean;
}>();
</script>

<template>
  <div v-if="changes.length === 0" class="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
    <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
    <span class="font-medium">Sem bloco DE/PARA cadastrado — retenção obrigatória até preenchimento.</span>
  </div>

  <div v-else class="space-y-2.5">
    <div
      v-for="(change, index) in changes"
      :key="change.id || index"
      class="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-3"
    >
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          {{ change.processName || `Alteração #${index + 1}` }}
        </span>
        <div v-if="change.targetSkuCodes?.length" class="flex flex-wrap gap-1">
          <span
            v-for="sku in change.targetSkuCodes"
            :key="sku"
            class="rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:text-slate-300"
          >
            {{ sku }}
          </span>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-stretch gap-2">
        <div class="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5">
          <div class="mb-1 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
            DE (Anterior)
          </div>
          <p
            :class="[
              'whitespace-pre-wrap break-words text-rose-950 dark:text-rose-100 leading-snug',
              large ? 'text-base font-medium' : 'text-sm',
            ]"
          >
            {{ change.fromText }}
          </p>
        </div>

        <div class="flex items-center justify-center py-0.5 md:px-1 text-slate-400 dark:text-slate-500">
          <ArrowRight class="h-4 w-4 rotate-90 md:rotate-0" aria-hidden="true" />
        </div>

        <div class="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2.5">
          <div class="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            PARA (Novo)
          </div>
          <p
            :class="[
              'whitespace-pre-wrap break-words text-emerald-950 dark:text-emerald-100 leading-snug font-medium',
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
