<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { Download, FileText, Loader2, X } from 'lucide-vue-next';
import AuthorshipBar from '@/components/AuthorshipBar.vue';
import DeParaCard from '@/components/DeParaCard.vue';
import SkuBadgeList from '@/components/SkuBadgeList.vue';
import { brandBadgeClasses, formatBytes } from '@/composables/useFormatters';
import { useCommunicationsStore } from '@/stores/communications.store';
import type { CommunicationDetailDto } from '@/types/sic';

const props = defineProps<{
  dispatchId: number | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const store = useCommunicationsStore();
const detail = ref<CommunicationDetailDto | null>(null);

watch(
  () => props.dispatchId,
  async (id) => {
    if (!id) {
      detail.value = null;
      return;
    }
    detail.value = await store.loadDetail(id);
  },
  { immediate: true },
);

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.dispatchId !== null) {
    emit('close');
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="dispatchId !== null"
      role="dialog"
      aria-modal="true"
      aria-labelledby="comm-modal-title"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6"
      @click.self="emit('close')"
    >
      <div class="relative w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col">
        <header class="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-5 py-3.5">
          <div class="min-w-0">
            <div v-if="detail" class="flex flex-wrap items-center gap-1.5 mb-1">
              <span
                v-if="detail.brand"
                :class="[
                  'inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                  brandBadgeClasses(detail.brand.code),
                ]"
              >
                {{ detail.brand.code }}
              </span>
              <span class="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {{ detail.unit.code }}
              </span>
              <span v-if="detail.projectCode" class="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                Proj. {{ detail.projectCode }}
              </span>
            </div>
            <h2 id="comm-modal-title" class="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
              {{ detail?.model?.shortName || detail?.rawModelName || detail?.subject || 'Detalhes do Comunicado' }}
            </h2>
            <p v-if="detail" class="text-xs text-slate-500 dark:text-slate-400">
              {{ detail.subject }}
            </p>
          </div>

          <button
            type="button"
            @click="emit('close')"
            aria-label="Fechar modal"
            class="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e40af]"
          >
            <X class="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div class="overflow-y-auto p-5 space-y-4">
          <div v-if="store.detailLoading" class="flex items-center justify-center py-12 text-slate-500 dark:text-slate-400 gap-2 text-sm">
            <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Carregando conteúdo completo...</span>
          </div>

          <div
            v-else-if="store.detailError"
            class="rounded-md border border-slate-200 dark:border-slate-800 border-l-2 border-l-red-600 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-300"
          >
            {{ store.detailError }}
          </div>

          <template v-else-if="detail">
            <DeParaCard :changes="detail.changes" />

            <div>
              <h4 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                SKUs / Combinações
              </h4>
              <SkuBadgeList :skus="detail.skus" :combination-scope="detail.combinationScope" />
            </div>

            <AuthorshipBar
              :sender-name="detail.senderName"
              :sender-email="detail.senderEmail"
              :approver-name="detail.approverName"
              :approved-at="detail.approvedAt"
            />

            <div v-if="detail.attachments.length > 0" class="space-y-2">
              <h4 class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Anexos (<span class="font-mono tabular-nums">{{ detail.attachments.length }}</span>)
              </h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  v-for="att in detail.attachments"
                  :key="att.id"
                  class="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-col gap-2"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <FileText class="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <span class="text-xs font-medium text-slate-800 dark:text-slate-200 truncate" :title="att.originalName">
                        {{ att.originalName }}
                      </span>
                    </div>
                    <a
                      :href="att.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono tabular-nums text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 shrink-0"
                    >
                      <Download class="h-3 w-3" aria-hidden="true" />
                      {{ formatBytes(att.sizeBytes) }}
                    </a>
                  </div>

                  <img
                    v-if="att.mimeType.startsWith('image/')"
                    :src="att.url"
                    :alt="att.originalName"
                    loading="lazy"
                    class="max-h-60 w-full rounded object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>
            </div>

            <div v-if="detail.evaluationMatrix" class="space-y-1.5">
              <h4 class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Matriz / Metadados de Avaliação
              </h4>
              <pre class="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-700 dark:text-slate-300">{{ JSON.stringify(detail.evaluationMatrix, null, 2) }}</pre>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Corpo Original do E-mail
              </h4>
              <pre class="whitespace-pre-wrap break-words rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-sans leading-relaxed text-slate-700 dark:text-slate-300">{{ detail.rawBody }}</pre>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
