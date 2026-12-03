<script setup lang="ts">
import { CheckCircle2, Clock3, Send } from 'lucide-vue-next';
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
      'flex flex-wrap items-center gap-2 border-t border-slate-200/80 dark:border-slate-800/80 pt-3 text-xs',
      compact ? 'gap-y-1.5' : 'justify-between gap-3',
    ]"
  >
    <div class="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
      <Send class="h-3.5 w-3.5 shrink-0 text-sky-500" aria-hidden="true" />
      <span class="text-slate-500 dark:text-slate-400">Enviado por:</span>
      <span class="font-semibold text-slate-900 dark:text-slate-100 truncate" :title="senderEmail ?? senderName">
        {{ senderName }}
      </span>
    </div>

    <div
      v-if="approverName"
      class="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2 py-1 text-emerald-700 dark:text-emerald-300 min-w-0"
    >
      <CheckCircle2 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Liberado por (PCP):</span>
      <span class="font-semibold truncate">{{ approverName }}</span>
      <span v-if="approvedAt" class="text-emerald-600/80 dark:text-emerald-300/80 tabular-nums shrink-0">
        • {{ formatDateTime(approvedAt) }}
      </span>
    </div>

    <div
      v-else
      class="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/25 px-2 py-1 text-amber-700 dark:text-amber-300"
    >
      <Clock3 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Aguardando liberação PCP</span>
    </div>
  </div>
</template>
