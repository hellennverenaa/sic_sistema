<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AlertOctagon, CheckCircle2, Loader2 } from 'lucide-vue-next';
import AuthorshipBar from '@/components/AuthorshipBar.vue';
import DeParaCard from '@/components/DeParaCard.vue';
import SkuBadgeList from '@/components/SkuBadgeList.vue';
import { createIdempotencyKey, postTvConfirm } from '@/api/http';
import type { CommunicationCardDto } from '@/types/sic';

const props = defineProps<{
  queue: CommunicationCardDto[];
  unitCode: string;
  tvIdentifier: string;
}>();

const emit = defineEmits<{
  (e: 'confirmed', dispatchId: number): void;
}>();

const currentAlert = computed(() => props.queue[0] ?? null);
const confirmedByUser = ref('');
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const currentIdempotencyKey = ref<string>(createIdempotencyKey());

watch(
  () => currentAlert.value?.dispatchId,
  () => {
    currentIdempotencyKey.value = createIdempotencyKey();
    errorMessage.value = null;
  },
);

async function handleConfirm() {
  if (!currentAlert.value || submitting.value) return;

  submitting.value = true;
  errorMessage.value = null;

  try {
    await postTvConfirm(
      {
        dispatchId: currentAlert.value.dispatchId,
        unitCode: props.unitCode,
        tvIdentifier: props.tvIdentifier,
        confirmedByUser: confirmedByUser.value.trim() || undefined,
      },
      currentIdempotencyKey.value,
    );

    const confirmedId = currentAlert.value.dispatchId;
    confirmedByUser.value = '';
    emit('confirmed', confirmedId);
  } catch (err) {
    errorMessage.value =
      err instanceof Error ? err.message : 'Erro ao registrar confirmação da TV. Tente novamente.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="currentAlert"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="tv-urgent-title"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 sm:p-8"
    >
      <div class="w-full max-w-5xl max-h-[94vh] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-red-600 bg-white dark:bg-[#0f172a] shadow-2xl flex flex-col">
        <header class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] px-6 py-4">
          <div class="flex flex-wrap items-center gap-2.5 min-w-0">
            <span class="inline-flex items-center gap-1.5 rounded-full border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
              <AlertOctagon class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              NOVO COMUNICADO DE ALTERAÇÃO
            </span>
            <span class="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
              UNIDADE {{ unitCode }}
            </span>
            <span
              v-if="currentAlert.brand"
              class="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {{ currentAlert.brand.code }}
            </span>
          </div>

          <div
            v-if="queue.length > 1"
            class="rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-1 font-mono tabular-nums text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300 shrink-0"
          >
            1 / {{ queue.length }} PENDENTES
          </div>
        </header>

        <div class="overflow-y-auto p-6 space-y-6">
          <div>
            <h2 id="tv-urgent-title" class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {{ currentAlert.model?.shortName || currentAlert.rawModelName || currentAlert.subject }}
            </h2>
            <p
              v-if="currentAlert.model?.shortName || currentAlert.rawModelName"
              class="mt-1.5 text-sm text-slate-600 dark:text-slate-400"
            >
              {{ currentAlert.subject }}
            </p>
          </div>

          <DeParaCard :changes="currentAlert.changes" large />

          <div class="space-y-2">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              SKUs / Combinações Afetadas
            </div>
            <SkuBadgeList
              :skus="currentAlert.skus"
              :combination-scope="currentAlert.combinationScope"
            />
          </div>

          <AuthorshipBar
            :sender-name="currentAlert.senderName"
            :sender-email="currentAlert.senderEmail"
            :approver-name="currentAlert.approverName"
            :approved-at="currentAlert.approvedAt"
          />

          <div
            v-if="errorMessage"
            class="rounded-md border border-slate-200 dark:border-slate-800 border-l-2 border-l-red-600 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-800 dark:text-red-300 font-medium"
          >
            {{ errorMessage }}
          </div>
        </div>

        <footer class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-6 py-4">
          <div class="flex-1">
            <label for="tv-confirmed-by" class="sr-only">Nome ou matrícula do responsável (opcional)</label>
            <input
              id="tv-confirmed-by"
              v-model="confirmedByUser"
              type="text"
              placeholder="Nome ou matrícula do responsável na linha (opcional)"
              class="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#1e40af] focus:outline-none focus:ring-1 focus:ring-[#1e40af]"
            />
          </div>

          <button
            type="button"
            :disabled="submitting"
            @click="handleConfirm"
            class="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-[#0f172a] via-[#1e3a8a] to-[#1e40af] hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed px-6 py-2.5 text-sm font-bold uppercase tracking-wider text-white shadow-md shadow-blue-900/20 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e40af] focus-visible:ring-offset-2"
          >
            <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" aria-hidden="true" />
            <CheckCircle2 v-else class="h-4 w-4" aria-hidden="true" />
            <span>{{ submitting ? 'Registrando...' : 'Confirmar Recebimento' }}</span>
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>
