<script setup lang="ts">
import { CheckCircle2, Clock3 } from 'lucide-vue-next';
import { formatDateTime } from '@/composables/useFormatters';

defineProps<{
  senderName: string;
  senderEmail?: string | null;
  approverName: string | null;
  approvedAt: string | null;
  compact?: boolean;
}>();
</script>

<template>
  <div
    :class="[
      'flex flex-wrap items-center border-t border-slate-200/80 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-400',
      compact ? 'gap-x-3 gap-y-1' : 'justify-between gap-x-4 gap-y-1.5',
    ]"
  >
    <div class="inline-flex items-center gap-1.5 min-w-0">
      <span class="text-slate-500 dark:text-slate-400">Enviado por:</span>
      <span class="font-medium text-slate-800 dark:text-slate-200 truncate" :title="senderEmail ?? senderName">
        {{ senderName }}
      </span>
    </div>

    <div
      v-if="approverName"
      class="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0"
    >
      <CheckCircle2 class="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
      <span class="text-slate-500 dark:text-slate-400">Liberado por (PCP):</span>
      <span class="font-semibold text-slate-900 dark:text-slate-100 truncate">{{ approverName }}</span>
      <span
        v-if="approvedAt"
        class="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0"
      >
        ({{ formatDateTime(approvedAt) }})
      </span>
    </div>

    <div
      v-else
      class="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400"
    >
      <Clock3 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span class="font-medium">Aguardando liberação PCP</span>
    </div>
  </div>
</template>
