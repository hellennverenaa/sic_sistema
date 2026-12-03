<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Archive,
  CheckCircle2,
  Edit3,
  Loader2,
  MessageSquareWarning,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-vue-next';
import {
  approveAdminDispatch,
  archiveAdminDispatch,
  createApprovalRule,
  createIdempotencyKey,
  fetchAdminDispatches,
  fetchApprovalRules,
  replaceCommunicationChanges,
  updateApprovalRule,
} from '@/api/http';
import AdminNavBar from '@/components/AdminNavBar.vue';
import AuthorshipBar from '@/components/AuthorshipBar.vue';
import DeParaCard from '@/components/DeParaCard.vue';
import SkuBadgeList from '@/components/SkuBadgeList.vue';
import {
  brandBadgeClasses,
  dispatchStatusClasses,
  dispatchStatusLabel,
} from '@/composables/useFormatters';
import { useAuthStore } from '@/stores/auth.store';
import { useCommunicationsStore } from '@/stores/communications.store';
import {
  ApprovalRuleType,
  DispatchStatus,
  type ApprovalRuleDto,
  type ChangeBlockInput,
  type CommunicationCardDto,
} from '@/types/sic';

type HubTab =
  | DispatchStatus.PENDING_PCP
  | DispatchStatus.NEEDS_REVIEW
  | DispatchStatus.MISSING_DE_PARA
  | DispatchStatus.ACTIVE
  | 'CONFIG';

const authStore = useAuthStore();
const commStore = useCommunicationsStore();

const activeTab = ref<HubTab>(DispatchStatus.PENDING_PCP);
const unitFilter = ref<string>('');
const brandFilter = ref<string>('MASTER');
const searchInput = ref('');
const committedSearch = ref('');
const page = ref(1);

const loading = ref(false);
const error = ref<string | null>(null);
const actionSuccess = ref<string | null>(null);
const busyDispatchId = ref<number | null>(null);

const items = ref<CommunicationCardDto[]>([]);
const countsByStatus = ref<Record<DispatchStatus, number>>({
  [DispatchStatus.PENDING_PCP]: 0,
  [DispatchStatus.NEEDS_REVIEW]: 0,
  [DispatchStatus.MISSING_DE_PARA]: 0,
  [DispatchStatus.ACTIVE]: 0,
  [DispatchStatus.ARCHIVED]: 0,
});
const totalPages = ref(0);

// Modal Aprovar PCP
const approveTarget = ref<CommunicationCardDto | null>(null);
const approveOrdersInput = ref('');
const approveScheduleInput = ref('');
const approveSaving = ref(false);
const approveIdempotencyKey = ref('');

// Modal Editar DE/PARA (batch local)
const editChangesTarget = ref<CommunicationCardDto | null>(null);
const draftChanges = ref<Array<ChangeBlockInput & { skuText: string }>>([]);
const changesSaving = ref(false);
const changesIdempotencyKey = ref('');

// Configurações (ApprovalRules)
const rules = ref<ApprovalRuleDto[]>([]);
const rulesLoading = ref(false);
const newRuleForm = ref<{
  factoryUnitId: number | null;
  ruleType: ApprovalRuleType;
  approverIdentifier: string;
  displayName: string;
}>({
  factoryUnitId: null,
  ruleType: ApprovalRuleType.PCP_LOCAL,
  approverIdentifier: '',
  displayName: '',
});
const ruleSaving = ref(false);

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let abortController: AbortController | null = null;

const tabs = computed(() => [
  {
    key: DispatchStatus.PENDING_PCP as HubTab,
    label: 'Pendentes PCP',
    count: countsByStatus.value[DispatchStatus.PENDING_PCP],
  },
  {
    key: DispatchStatus.NEEDS_REVIEW as HubTab,
    label: 'Conferir Resposta',
    count: countsByStatus.value[DispatchStatus.NEEDS_REVIEW],
  },
  {
    key: DispatchStatus.MISSING_DE_PARA as HubTab,
    label: 'Sem DE/PARA',
    count: countsByStatus.value[DispatchStatus.MISSING_DE_PARA],
  },
  {
    key: DispatchStatus.ACTIVE as HubTab,
    label: 'Ativos',
    count: countsByStatus.value[DispatchStatus.ACTIVE],
  },
  {
    key: 'CONFIG' as HubTab,
    label: 'Regras PCP',
    count: null as number | null,
  },
]);

async function loadDispatches(targetPage = 1) {
  if (activeTab.value === 'CONFIG') return;

  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;
  page.value = targetPage;

  try {
    const res = await fetchAdminDispatches(
      {
        unitCode: unitFilter.value || undefined,
        brandCode: brandFilter.value === 'MASTER' ? undefined : brandFilter.value,
        status: activeTab.value,
        search: committedSearch.value || undefined,
        page: targetPage,
        limit: 20,
      },
      abortController.signal,
    );
    items.value = res.items;
    countsByStatus.value = res.countsByStatus;
    totalPages.value = res.pagination.totalPages;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Erro ao carregar fila de gestão.';
  } finally {
    loading.value = false;
  }
}

async function loadRules() {
  rulesLoading.value = true;
  error.value = null;
  try {
    const res = await fetchApprovalRules();
    rules.value = res.items;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao carregar regras PCP.';
  } finally {
    rulesLoading.value = false;
  }
}

function openApproveModal(card: CommunicationCardDto) {
  approveTarget.value = card;
  approveOrdersInput.value = card.adjustedOrders.join(', ');
  approveScheduleInput.value = card.effectiveSchedule ?? '';
  approveIdempotencyKey.value = createIdempotencyKey();
}

async function confirmApprove() {
  if (!approveTarget.value || approveSaving.value) return;
  approveSaving.value = true;
  error.value = null;

  try {
    const adjustedOrders = approveOrdersInput.value
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    await approveAdminDispatch(
      approveTarget.value.dispatchId,
      {
        adjustedOrders,
        effectiveSchedule: approveScheduleInput.value.trim() || null,
      },
      approveIdempotencyKey.value,
    );

    actionSuccess.value = `Comunicado #${approveTarget.value.dispatchId} liberado com sucesso para o chão de fábrica.`;
    approveTarget.value = null;
    await loadDispatches(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Falha ao aprovar comunicado.';
  } finally {
    approveSaving.value = false;
  }
}

function openEditChangesModal(card: CommunicationCardDto) {
  editChangesTarget.value = card;
  changesIdempotencyKey.value = createIdempotencyKey();
  if (card.changes.length > 0) {
    draftChanges.value = card.changes.map((c, idx) => ({
      processName: c.processName ?? '',
      fromText: c.fromText,
      toText: c.toText,
      targetSkuCodes: c.targetSkuCodes ?? [],
      skuText: (c.targetSkuCodes ?? []).join(', '),
      sortOrder: idx,
    }));
  } else {
    draftChanges.value = [
      {
        processName: '',
        fromText: '',
        toText: '',
        targetSkuCodes: [],
        skuText: '',
        sortOrder: 0,
      },
    ];
  }
}

function addDraftBlock() {
  draftChanges.value.push({
    processName: '',
    fromText: '',
    toText: '',
    targetSkuCodes: [],
    skuText: '',
    sortOrder: draftChanges.value.length,
  });
}

function removeDraftBlock(index: number) {
  if (draftChanges.value.length <= 1) return;
  draftChanges.value.splice(index, 1);
}

async function saveDraftChanges() {
  if (!editChangesTarget.value || changesSaving.value) return;

  const normalized: ChangeBlockInput[] = draftChanges.value.map((block, idx) => ({
    processName: block.processName?.trim() || null,
    fromText: block.fromText.trim(),
    toText: block.toText.trim(),
    targetSkuCodes: block.skuText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    sortOrder: idx,
  }));

  if (normalized.some((b) => !b.fromText || !b.toText)) {
    error.value = 'Preencha os campos DE e PARA em todos os blocos.';
    return;
  }

  changesSaving.value = true;
  error.value = null;

  try {
    await replaceCommunicationChanges(
      editChangesTarget.value.communicationId,
      normalized,
      changesIdempotencyKey.value,
    );
    actionSuccess.value = 'Blocos DE/PARA atualizados com sucesso.';
    editChangesTarget.value = null;
    await loadDispatches(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Falha ao salvar blocos DE/PARA.';
  } finally {
    changesSaving.value = false;
  }
}

async function handleArchive(card: CommunicationCardDto) {
  if (busyDispatchId.value !== null) return;
  busyDispatchId.value = card.dispatchId;
  error.value = null;

  try {
    await archiveAdminDispatch(card.dispatchId, createIdempotencyKey());
    actionSuccess.value = `Comunicado #${card.dispatchId} arquivado.`;
    await loadDispatches(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao arquivar comunicado.';
  } finally {
    busyDispatchId.value = null;
  }
}

async function handleCreateRule() {
  if (!newRuleForm.value.approverIdentifier.trim() || ruleSaving.value) return;
  ruleSaving.value = true;
  error.value = null;

  try {
    const created = await createApprovalRule(
      {
        factoryUnitId: newRuleForm.value.factoryUnitId,
        ruleType: newRuleForm.value.ruleType,
        approverIdentifier: newRuleForm.value.approverIdentifier.trim(),
        displayName: newRuleForm.value.displayName.trim() || null,
        active: true,
      },
      createIdempotencyKey(),
    );
    rules.value.push(created);
    newRuleForm.value.approverIdentifier = '';
    newRuleForm.value.displayName = '';
    actionSuccess.value = 'Regra de aprovação criada.';
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao criar regra PCP.';
  } finally {
    ruleSaving.value = false;
  }
}

async function toggleRuleActive(rule: ApprovalRuleDto) {
  try {
    const updated = await updateApprovalRule(
      rule.id,
      { active: !rule.active },
      createIdempotencyKey(),
    );
    const idx = rules.value.findIndex((r) => r.id === rule.id);
    if (idx >= 0) rules.value[idx] = updated;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao atualizar regra.';
  }
}

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer);
  const trimmed = val.trim();

  if (trimmed.length === 0 && committedSearch.value !== '') {
    searchTimer = setTimeout(() => {
      committedSearch.value = '';
      void loadDispatches(1);
    }, 400);
    return;
  }

  if (trimmed.length >= 3) {
    searchTimer = setTimeout(() => {
      committedSearch.value = trimmed;
      void loadDispatches(1);
    }, 400);
  }
});

watch(activeTab, (tab) => {
  actionSuccess.value = null;
  if (tab === 'CONFIG') {
    void loadRules();
  } else {
    void loadDispatches(1);
  }
});

watch([unitFilter, brandFilter], () => {
  if (activeTab.value !== 'CONFIG') {
    void loadDispatches(1);
  }
});

onMounted(async () => {
  await commStore.ensureMetadata();
  await loadDispatches(1);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
  abortController?.abort();
});
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <AdminNavBar />

    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-extrabold text-slate-900 dark:text-white">
            Hub de Gestão e Liberação PCP
          </h1>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Auditoria de respostas, correção de DE/PARA e liberação para TVs e QR Codes.
          </p>
        </div>
      </div>

      <!-- Abas -->
      <nav aria-label="Status dos comunicados" class="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          @click="activeTab = tab.key"
          :class="[
            'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors',
            activeTab === tab.key
              ? 'bg-sky-600 text-white'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
          ]"
        >
          <Settings v-if="tab.key === 'CONFIG'" class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.count !== null"
            :class="[
              'rounded-full px-2 py-0.5 text-[11px] tabular-nums',
              activeTab === tab.key
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
            ]"
          >
            {{ tab.count }}
          </span>
        </button>
      </nav>

      <!-- Mensagens -->
      <div v-if="actionSuccess" class="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <span>{{ actionSuccess }}</span>
        <button type="button" @click="actionSuccess = null" aria-label="Fechar aviso">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div v-if="error" class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
        {{ error }}
      </div>

      <!-- Conteúdo CONFIG -->
      <section v-if="activeTab === 'CONFIG'" class="space-y-5">
        <div v-if="authStore.canManageCatalog" class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 class="text-sm font-bold text-slate-900 dark:text-white">
            Nova Regra de Aprovador PCP
          </h2>
          <form @submit.prevent="handleCreateRule" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              v-model="newRuleForm.factoryUnitId"
              class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option :value="null">Todas as Unidades (Global)</option>
              <option v-for="u in commStore.units" :key="u.id" :value="u.id">
                {{ u.code }} — {{ u.name }}
              </option>
            </select>

            <select
              v-model="newRuleForm.ruleType"
              class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option :value="ApprovalRuleType.PCP_LOCAL">PCP Local</option>
              <option :value="ApprovalRuleType.PCP_CORPORATE">PCP Corporativo</option>
              <option :value="ApprovalRuleType.VIA_VERDE">Via Verde</option>
            </select>

            <input
              v-model="newRuleForm.approverIdentifier"
              type="text"
              required
              placeholder="E-mail ou domínio (@dass...)"
              class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />

            <input
              v-model="newRuleForm.displayName"
              type="text"
              placeholder="Nome amigável (opcional)"
              class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />

            <button
              type="submit"
              :disabled="ruleSaving"
              class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
              Adicionar Regra
            </button>
          </form>
        </div>

        <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div v-if="rulesLoading" class="p-8 text-center text-xs text-slate-500">
            Carregando regras...
          </div>
          <table v-else class="w-full text-left text-xs">
            <thead class="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 uppercase">
              <tr>
                <th class="px-4 py-3">Unidade</th>
                <th class="px-4 py-3">Tipo</th>
                <th class="px-4 py-3">Identificador</th>
                <th class="px-4 py-3">Nome</th>
                <th class="px-4 py-3">Status</th>
                <th v-if="authStore.canManageCatalog" class="px-4 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
              <tr v-for="rule in rules" :key="rule.id">
                <td class="px-4 py-3 font-semibold">{{ rule.unitCode || 'GLOBAL' }}</td>
                <td class="px-4 py-3 font-mono">{{ rule.ruleType }}</td>
                <td class="px-4 py-3 font-mono">{{ rule.approverIdentifier }}</td>
                <td class="px-4 py-3">{{ rule.displayName || '—' }}</td>
                <td class="px-4 py-3">
                  <span
                    :class="rule.active ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-400'"
                  >
                    {{ rule.active ? 'Ativa' : 'Inativa' }}
                  </span>
                </td>
                <td v-if="authStore.canManageCatalog" class="px-4 py-3 text-right">
                  <button
                    type="button"
                    @click="toggleRuleActive(rule)"
                    class="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {{ rule.active ? 'Desativar' : 'Ativar' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Conteúdo Fila de Dispatches -->
      <section v-else class="space-y-4">
        <div class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
          <div class="relative flex-1 min-w-[220px]">
            <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              v-model="searchInput"
              type="search"
              @keydown.enter="committedSearch = searchInput.trim(); loadDispatches(1)"
              placeholder="Buscar modelo, SKU ou assunto..."
              class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
            />
          </div>

          <select
            v-model="unitFilter"
            class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold"
          >
            <option value="">Todas Unidades</option>
            <option v-for="u in commStore.units" :key="u.code" :value="u.code">
              {{ u.code }}
            </option>
          </select>

          <select
            v-model="brandFilter"
            class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold"
          >
            <option value="MASTER">Todas Marcas</option>
            <option v-for="b in commStore.brands" :key="b.code" :value="b.code">
              {{ b.code }}
            </option>
          </select>
        </div>

        <div v-if="loading" class="flex items-center justify-center py-12 text-slate-500 gap-2 text-sm">
          <Loader2 class="h-5 w-5 animate-spin" aria-hidden="true" />
          Carregando comunicados...
        </div>

        <div
          v-else-if="items.length === 0"
          class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center text-sm text-slate-500"
        >
          Nenhum comunicado na fila "{{ dispatchStatusLabel(activeTab) }}".
        </div>

        <div v-else class="space-y-4">
          <article
            v-for="card in items"
            :key="card.dispatchId"
            class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5"
          >
            <header class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1 min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    :class="[
                      'rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase',
                      dispatchStatusClasses(card.status),
                    ]"
                  >
                    {{ dispatchStatusLabel(card.status) }}
                  </span>
                  <span
                    v-if="card.brand"
                    :class="[
                      'rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase',
                      brandBadgeClasses(card.brand.code),
                    ]"
                  >
                    {{ card.brand.code }}
                  </span>
                  <span class="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold">
                    {{ card.unit.code }}
                  </span>
                </div>

                <h3 class="text-base font-bold text-slate-900 dark:text-white">
                  {{ card.model?.shortName || card.rawModelName || card.subject }}
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  {{ card.subject }}
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  @click="openEditChangesModal(card)"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 class="h-3.5 w-3.5" aria-hidden="true" />
                  Editar DE/PARA
                </button>

                <button
                  v-if="card.status !== DispatchStatus.ACTIVE && card.changes.length > 0"
                  type="button"
                  @click="openApproveModal(card)"
                  class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
                  Liberar PCP
                </button>

                <button
                  v-if="authStore.canManageCatalog && card.status !== DispatchStatus.ARCHIVED"
                  type="button"
                  :disabled="busyDispatchId === card.dispatchId"
                  @click="handleArchive(card)"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <Archive class="h-3.5 w-3.5" aria-hidden="true" />
                  Arquivar
                </button>
              </div>
            </header>

            <div
              v-if="card.lastReplySnippet"
              class="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2"
            >
              <MessageSquareWarning class="h-4 w-4 shrink-0 text-sky-500 mt-0.5" aria-hidden="true" />
              <div>
                <div class="font-bold uppercase text-[10px] tracking-wider text-sky-600 dark:text-sky-400">
                  Última resposta capturada na thread
                </div>
                <p class="mt-0.5 whitespace-pre-wrap">{{ card.lastReplySnippet }}</p>
              </div>
            </div>

            <DeParaCard :changes="card.changes" />
            <SkuBadgeList :skus="card.skus" :combination-scope="card.combinationScope" />
            <AuthorshipBar
              :sender-name="card.senderName"
              :sender-email="card.senderEmail"
              :approver-name="card.approverName"
              :approved-at="card.approvedAt"
            />
          </article>
        </div>
      </section>
    </main>

    <!-- Modal Liberar PCP -->
    <Teleport to="body">
      <div
        v-if="approveTarget"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="approveTarget = null"
      >
        <div class="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">
            Liberar Comunicado ({{ approveTarget.unit.code }})
          </h2>
          <p class="text-xs text-slate-500">
            {{ approveTarget.model?.shortName || approveTarget.subject }}
          </p>

          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold mb-1">OPs Ajustadas (opcional, separadas por vírgula)</label>
              <input
                v-model="approveOrdersInput"
                type="text"
                placeholder="Ex: 12345, 12346"
                class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold mb-1">Programação Efetiva (opcional)</label>
              <input
                v-model="approveScheduleInput"
                type="text"
                placeholder="Ex: A partir da OP 12345 / Semana 49"
                class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              @click="approveTarget = null"
              class="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="approveSaving"
              @click="confirmApprove"
              class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white"
            >
              <Loader2 v-if="approveSaving" class="h-3.5 w-3.5 animate-spin" />
              Confirmar Liberação
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Modal Editar DE/PARA (Batch Local) -->
    <Teleport to="body">
      <div
        v-if="editChangesTarget"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="editChangesTarget = null"
      >
        <div class="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              Editar Blocos DE / PARA
            </h2>
            <button type="button" @click="editChangesTarget = null" class="p-1 text-slate-500 hover:text-slate-900">
              <X class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-3">
            <div
              v-for="(block, idx) in draftChanges"
              :key="idx"
              class="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div class="flex items-center justify-between gap-2">
                <input
                  v-model="block.processName"
                  type="text"
                  placeholder="Processo / Setor (ex: Costura, Corte, Montagem)"
                  class="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                />
                <button
                  v-if="draftChanges.length > 1"
                  type="button"
                  @click="removeDraftBlock(idx)"
                  class="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                  title="Remover bloco"
                >
                  <Trash2 class="h-4 w-4" />
                </button>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400 mb-1">DE (Anterior)</label>
                  <textarea
                    v-model="block.fromText"
                    rows="3"
                    required
                    class="w-full rounded-lg border border-rose-500/30 bg-rose-500/5 p-2 text-xs"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1">PARA (Novo)</label>
                  <textarea
                    v-model="block.toText"
                    rows="3"
                    required
                    class="w-full rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label class="block text-[11px] font-semibold text-slate-500 mb-1">SKUs específicos (opcional, separados por vírgula)</label>
                <input
                  v-model="block.skuText"
                  type="text"
                  placeholder="Ex: 1455228, 1455229"
                  class="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              @click="addDraftBlock"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Plus class="h-3.5 w-3.5" />
              Adicionar Bloco
            </button>

            <div class="flex gap-2">
              <button
                type="button"
                @click="editChangesTarget = null"
                class="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                :disabled="changesSaving"
                @click="saveDraftChanges"
                class="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white"
              >
                <Loader2 v-if="changesSaving" class="h-3.5 w-3.5 animate-spin" />
                Salvar Blocos DE/PARA
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
