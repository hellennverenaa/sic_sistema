<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { BellRing, CheckCircle2, Loader2 } from 'lucide-vue-next';
import AuthorshipBar from '@/components/AuthorshipBar.vue';
import DeParaCard from '@/components/DeParaCard.vue';
import SkuBadgeList from '@/components/SkuBadgeList.vue';
import { createIdempotencyKey, postTvConfirm } from '@/api/http';
import { brandBadgeClasses } from '@/composables/useFormatters';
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
      class="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/95 backdrop-blur-md p-4 sm:p-8"
    >
      <div class="w-full max-w-5xl max-h-[94vh] overflow-y-auto rounded-3xl border-4 border-rose-500 bg-white dark:bg-slate-950 p-6 sm:p-8 shadow-2xl space-y-6">
        <header class="flex flex-wrap items-center justify-between gap-4 border-b border-rose-500/30 pb-4">
          <div class="flex items-center gap-3">
            <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-600 text-white animate-pulse">
              <BellRing class="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-widest text-rose-600 dark:text-rose-400">
                NOVO COMUNICADO DE ALTERAÇÃO • CHÃO DE FÁBRICA
              </div>
              <h2 id="tv-urgent-title" class="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {{ currentAlert.model?.shortName || currentAlert.rawModelName || currentAlert.subject }}
              </h2>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <span
              v-if="currentAlert.brand"
              :class="[
                'rounded-lg border px-3 py-1 text-sm font-bold uppercase',
                brandBadgeClasses(currentAlert.brand.code),
              ]"
            >
              {{ currentAlert.brand.code }}
            </span>
            <span
              v-if="queue.length > 1"
              class="rounded-lg bg-rose-600 px-3 py-1 text-sm font-bold text-white tabular-nums"
            >
              1 de {{ queue.length }} pendentes
            </span>
          </div>
        </header>

        <DeParaCard :changes="currentAlert.changes" large />

        <div class="space-y-2">
          <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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

        <div v-if="errorMessage" class="rounded-xl border border-rose-500 bg-rose-500/15 p-3 text-sm text-rose-700 dark:text-rose-300 font-medium">
          {{ errorMessage }}
        </div>

        <footer class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div class="flex-1">
            <label for="tv-confirmed-by" class="sr-only">Nome ou matrícula do responsável (opcional)</label>
            <input
              id="tv-confirmed-by"
              v-model="confirmedByUser"
              type="text"
              placeholder="Nome ou matrícula do responsável na linha (opcional)"
              class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <button
            type="button"
            :disabled="submitting"
            @click="handleConfirm"
            class="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-8 py-4 text-lg font-extrabold text-white shadow-lg shadow-emerald-600/30 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400"
          >
            <Loader2 v-if="submitting" class="h-6 w-6 animate-spin" aria-hidden="true" />
            <CheckCircle2 v-else class="h-6 w-6" aria-hidden="true" />
            <span>{{ submitting ? 'Registrando...' : 'Confirmar Recebimento' }}</span>
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>
