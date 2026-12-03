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
    class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-slate-300/90 dark:hover:border-slate-700 transition-all duration-150 flex flex-col gap-3.5"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            v-if="card.brand"
            :class="[
              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
              brandBadgeClasses(card.brand.code),
            ]"
          >
            {{ card.brand.code }}
          </span>
          <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {{ card.unit.code }}
          </span>
          <span v-if="card.projectCode" class="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            Proj. {{ card.projectCode }}
          </span>
          <span v-if="card.operation" class="text-xs text-slate-500 dark:text-slate-400">
            / {{ card.operation }}
          </span>
        </div>

        <h3
          :class="[
            'font-bold text-slate-900 dark:text-slate-50 leading-snug',
            large ? 'text-lg sm:text-xl' : 'text-sm sm:text-base',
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
          class="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300"
          title="Anexos disponíveis"
        >
          <Paperclip class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {{ card.attachmentCount }}
        </span>

        <button
          v-if="!hideDetailButton"
          type="button"
          @click="emit('open-detail', card.dispatchId)"
          aria-label="Ver detalhes do comunicado"
          title="Ver detalhes completos, matriz e anexos"
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
        >
          <Eye class="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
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
        class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1 text-slate-700 dark:text-slate-300 font-medium"
      >
        <Calendar class="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        Programação: <span class="font-mono tabular-nums">{{ card.effectiveSchedule }}</span>
      </span>
      <span
        v-if="card.adjustedOrders.length > 0"
        class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1 text-slate-700 dark:text-slate-300 font-mono tabular-nums"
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
