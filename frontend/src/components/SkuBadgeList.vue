<script setup lang="ts">
import { Layers, Tag } from 'lucide-vue-next';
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
      class="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-xs font-medium text-sky-700 dark:text-sky-300"
    >
      <Layers class="h-3.5 w-3.5" aria-hidden="true" />
      Todas as Combinações
    </span>

    <template v-if="skus.length > 0">
      <div
        v-for="sku in skus"
        :key="sku.id || sku.skuCode"
        class="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 px-2 py-1 text-xs shadow-sm"
      >
        <Tag class="h-3 w-3 text-slate-400 shrink-0" aria-hidden="true" />
        <span class="font-mono font-semibold text-slate-900 dark:text-slate-100">
          {{ sku.skuCode }}
        </span>
        <span
          v-if="sku.combinationLabel"
          class="border-l border-slate-200 dark:border-slate-700 pl-1.5 text-slate-600 dark:text-slate-300"
        >
          {{ sku.combinationLabel }}
        </span>
      </div>
    </template>

    <span
      v-else-if="combinationScope !== CombinationScope.ALL_COMBINATIONS"
      class="text-xs text-slate-500 dark:text-slate-400 italic"
    >
      Nenhum SKU específico vinculado
    </span>
  </div>
</template>
