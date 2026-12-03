<script setup lang="ts">
import { Calendar, Eye, Paperclip } from 'lucide-vue-next';
import AuthorshipBar from '@/components/AuthorshipBar.vue';
import DeParaCard from '@/components/DeParaCard.vue';
import SkuBadgeList from '@/components/SkuBadgeList.vue';
import { brandBadgeClasses } from '@/composables/useFormatters';
import type { CommunicationCardDto } from '@/types/sic';

defineProps<{
  card: CommunicationCardDto;
  hideDetailButton?: boolean;
  large?: boolean;
}>();

const emit = defineEmits<{
  (e: 'open-detail', dispatchId: number): void;
}>();
</script>

<template>
  <article
    class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col gap-3.5"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span
            v-if="card.brand"
            :class="[
              'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider',
              brandBadgeClasses(card.brand.code),
            ]"
          >
            {{ card.brand.code }}
          </span>
          <span class="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            {{ card.unit.code }}
          </span>
          <span v-if="card.projectCode" class="font-mono text-xs text-slate-500 dark:text-slate-400">
            Proj. {{ card.projectCode }}
          </span>
          <span v-if="card.operation" class="text-xs text-slate-500 dark:text-slate-400">
            • {{ card.operation }}
          </span>
        </div>

        <h3
          :class="[
            'font-bold text-slate-900 dark:text-slate-50 leading-snug',
            large ? 'text-xl' : 'text-base sm:text-lg',
          ]"
        >
          {{ card.model?.shortName || card.rawModelName || card.subject }}
        </h3>

        <p
          v-if="card.model?.shortName || card.rawModelName"
          class="text-xs text-slate-500 dark:text-slate-400 line-clamp-1"
          :title="card.subject"
        >
          {{ card.subject }}
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <span
          v-if="card.attachmentCount > 0"
          class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2 py-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums"
          title="Anexos disponíveis"
        >
          <Paperclip class="h-3.5 w-3.5" aria-hidden="true" />
          {{ card.attachmentCount }}
        </span>

        <button
          v-if="!hideDetailButton"
          type="button"
          @click="emit('open-detail', card.dispatchId)"
          aria-label="Ver detalhes do comunicado"
          title="Ver detalhes completos, matriz e anexos"
          class="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <Eye class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Detalhes</span>
        </button>
      </div>
    </header>

    <div
      v-if="card.effectiveSchedule || card.adjustedOrders.length > 0"
      class="flex flex-wrap items-center gap-2 text-xs"
    >
      <span
        v-if="card.effectiveSchedule"
        class="inline-flex items-center gap-1.5 rounded-md bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-1 text-indigo-700 dark:text-indigo-300 font-medium"
      >
        <Calendar class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Programação: {{ card.effectiveSchedule }}
      </span>
      <span
        v-if="card.adjustedOrders.length > 0"
        class="inline-flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-300 font-mono"
      >
        OPs: {{ card.adjustedOrders.join(', ') }}
      </span>
    </div>

    <DeParaCard :changes="card.changes" :large="large" />

    <SkuBadgeList :skus="card.skus" :combination-scope="card.combinationScope" />

    <AuthorshipBar
      :sender-name="card.senderName"
      :sender-email="card.senderEmail"
      :approver-name="card.approverName"
      :approved-at="card.approvedAt"
    />
  </article>
</template>
