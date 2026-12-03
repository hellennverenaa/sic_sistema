<script setup lang="ts">
import { Layers } from 'lucide-vue-next';
import { CombinationScope, type CommunicationSkuDto } from '@/types/sic';

defineProps<{
  skus: CommunicationSkuDto[];
  combinationScope?: CombinationScope;
}>();
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5">
    <span
      v-if="combinationScope === CombinationScope.ALL_COMBINATIONS"
      class="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200"
    >
      <Layers class="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      Todas as Combinações
    </span>

    <template v-if="skus.length > 0">
      <div
        v-for="sku in skus"
        :key="sku.id || sku.skuCode"
        class="inline-flex items-center rounded-full border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs overflow-hidden"
      >
        <span class="pl-2.5 pr-2 py-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          {{ sku.skuCode }}
        </span>
        <span
          v-if="sku.combinationLabel"
          class="border-l border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
        >
          {{ sku.combinationLabel }}
        </span>
      </div>
    </template>

    <span
      v-else-if="combinationScope !== CombinationScope.ALL_COMBINATIONS"
      class="text-xs text-slate-500 dark:text-slate-400"
    >
      Nenhum SKU específico vinculado
    </span>
  </div>
</template>
