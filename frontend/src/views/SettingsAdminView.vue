<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  Building2,
  Edit3,
  Loader2,
  Plus,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-vue-next';
import {
  createApprovalRule,
  createIdempotencyKey,
  fetchAdminSettings,
  updateAdminBrand,
  updateAdminUnit,
  updateApprovalRule,
} from '@/api/http';
import {
  approvalRuleTypeClasses,
  approvalRuleTypeLabel,
} from '@/composables/useFormatters';
import { useCommunicationsStore } from '@/stores/communications.store';
import {
  ApprovalRuleType,
  type ApprovalRuleDto,
  type BrandSummary,
  type FactoryUnitAdminDto,
} from '@/types/sic';

type SettingsTab = 'RULES' | 'UNITS' | 'BRANDS';

const commStore = useCommunicationsStore();

const activeTab = ref<SettingsTab>('RULES');
const loading = ref(false);
const error = ref<string | null>(null);
const actionSuccess = ref<string | null>(null);

const units = ref<FactoryUnitAdminDto[]>([]);
const brands = ref<BrandSummary[]>([]);
const rules = ref<ApprovalRuleDto[]>([]);

// Nova regra PCP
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

// Modal Editar Unidade
const editUnitTarget = ref<FactoryUnitAdminDto | null>(null);
const unitNameInput = ref('');
const unitAliasesInput = ref('');
const unitEnableRequisitions = ref(false);
const unitActive = ref(true);
const unitSaving = ref(false);

// Modal Editar Marca
const editBrandTarget = ref<BrandSummary | null>(null);
const brandNameInput = ref('');
const brandActive = ref(true);
const brandSaving = ref(false);

let abortController: AbortController | null = null;

const segmentedTabs = computed(() => [
  { key: 'RULES' as SettingsTab, label: 'Regras PCP', count: rules.value.length, icon: ShieldCheck },
  { key: 'UNITS' as SettingsTab, label: 'Unidades Fabris', count: units.value.length, icon: Building2 },
  { key: 'BRANDS' as SettingsTab, label: 'Marcas', count: brands.value.length, icon: Tag },
]);

async function loadSettings() {
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;

  try {
    const res = await fetchAdminSettings(abortController.signal);
    units.value = res.units;
    brands.value = res.brands;
    rules.value = res.approvalRules;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Erro ao carregar configurações.';
  } finally {
    loading.value = false;
  }
}

async function handleCreateRule() {
  if (!newRuleForm.value.approverIdentifier.trim() || ruleSaving.value) return;
  ruleSaving.value = true;
  error.value = null;
  actionSuccess.value = null;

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
    actionSuccess.value = 'Regra de aprovação criada com sucesso.';
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao criar regra PCP.';
  } finally {
    ruleSaving.value = false;
  }
}

async function toggleRuleActive(rule: ApprovalRuleDto) {
  error.value = null;
  actionSuccess.value = null;
  try {
    const updated = await updateApprovalRule(
      rule.id,
      { active: !rule.active },
      createIdempotencyKey(),
    );
    const idx = rules.value.findIndex((r) => r.id === rule.id);
    if (idx >= 0) rules.value[idx] = updated;
    actionSuccess.value = `Regra ${updated.approverIdentifier} ${updated.active ? 'ativada' : 'desativada'}.`;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao atualizar regra.';
  }
}

function openEditUnitModal(unit: FactoryUnitAdminDto) {
  editUnitTarget.value = unit;
  unitNameInput.value = unit.name;
  unitAliasesInput.value = unit.aliases.join(', ');
  unitEnableRequisitions.value = unit.enableRequisitions;
  unitActive.value = unit.active;
}

async function saveUnitEdit() {
  if (!editUnitTarget.value || unitSaving.value || !unitNameInput.value.trim()) return;
  unitSaving.value = true;
  error.value = null;
  actionSuccess.value = null;

  try {
    const aliases = unitAliasesInput.value
      .split(/[,;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const updated = await updateAdminUnit(
      editUnitTarget.value.id,
      {
        name: unitNameInput.value.trim(),
        aliases,
        enableRequisitions: unitEnableRequisitions.value,
        active: unitActive.value,
      },
      createIdempotencyKey(),
    );

    const idx = units.value.findIndex((u) => u.id === updated.id);
    if (idx >= 0) units.value[idx] = updated;
    editUnitTarget.value = null;
    actionSuccess.value = `Unidade ${updated.code} atualizada com sucesso.`;
    await commStore.refreshMetadata();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao atualizar unidade.';
  } finally {
    unitSaving.value = false;
  }
}

async function toggleUnitActive(unit: FactoryUnitAdminDto) {
  error.value = null;
  actionSuccess.value = null;
  try {
    const updated = await updateAdminUnit(
      unit.id,
      { active: !unit.active },
      createIdempotencyKey(),
    );
    const idx = units.value.findIndex((u) => u.id === updated.id);
    if (idx >= 0) units.value[idx] = updated;
    actionSuccess.value = `Unidade ${updated.code} ${updated.active ? 'ativada' : 'desativada'}.`;
    await commStore.refreshMetadata();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao alterar status da unidade.';
  }
}

function openEditBrandModal(brand: BrandSummary) {
  editBrandTarget.value = brand;
  brandNameInput.value = brand.name;
  brandActive.value = brand.active;
}

async function saveBrandEdit() {
  if (!editBrandTarget.value || brandSaving.value || !brandNameInput.value.trim()) return;
  brandSaving.value = true;
  error.value = null;
  actionSuccess.value = null;

  try {
    const updated = await updateAdminBrand(
      editBrandTarget.value.id,
      {
        name: brandNameInput.value.trim(),
        active: brandActive.value,
      },
      createIdempotencyKey(),
    );
    const idx = brands.value.findIndex((b) => b.id === updated.id);
    if (idx >= 0) brands.value[idx] = updated;
    editBrandTarget.value = null;
    actionSuccess.value = `Marca ${updated.code} atualizada com sucesso.`;
    await commStore.refreshMetadata();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao atualizar marca.';
  } finally {
    brandSaving.value = false;
  }
}

async function toggleBrandActive(brand: BrandSummary) {
  error.value = null;
  actionSuccess.value = null;
  try {
    const updated = await updateAdminBrand(
      brand.id,
      { active: !brand.active },
      createIdempotencyKey(),
    );
    const idx = brands.value.findIndex((b) => b.id === updated.id);
    if (idx >= 0) brands.value[idx] = updated;
    actionSuccess.value = `Marca ${updated.code} ${updated.active ? 'ativada' : 'desativada'}.`;
    await commStore.refreshMetadata();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao alterar status da marca.';
  }
}

onMounted(() => {
  void loadSettings();
});

onUnmounted(() => {
  abortController?.abort();
});
</script>

<template>
  <div class="w-full">
    <main class="mx-auto w-full max-w-7xl space-y-5">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Configurações do Sistema
        </h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Gerencie regras de aprovação PCP, aliases de unidades fabris e marcas ativas.
        </p>
      </div>

      <!-- Segmented Control -->
      <div class="overflow-x-auto">
        <nav
          aria-label="Seções de configurações"
          class="inline-flex items-center gap-1 p-1.5 bg-slate-200/70 dark:bg-slate-800 rounded-xl"
        >
          <button
            v-for="tab in segmentedTabs"
            :key="tab.key"
            type="button"
            @click="activeTab = tab.key"
            :class="[
              'inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap rounded-lg transition-all duration-150',
              activeTab === tab.key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium',
            ]"
          >
            <component :is="tab.icon" class="h-4 w-4" aria-hidden="true" />
            <span>{{ tab.label }}</span>
            <span
              :class="[
                'rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors',
                activeTab === tab.key
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                  : 'bg-slate-300/60 text-slate-700 dark:bg-slate-700/80 dark:text-slate-300',
              ]"
            >
              {{ tab.count }}
            </span>
          </button>
        </nav>
      </div>

      <!-- Mensagens -->
      <div
        v-if="actionSuccess"
        class="flex items-center justify-between rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 border-l-4 border-l-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-300 shadow-sm"
      >
        <span>{{ actionSuccess }}</span>
        <button
          type="button"
          @click="actionSuccess = null"
          aria-label="Fechar aviso"
          class="rounded-lg p-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        v-if="error"
        class="rounded-xl border border-red-200/80 dark:border-red-900/60 border-l-4 border-l-red-600 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-red-800 dark:text-red-300 shadow-sm"
      >
        {{ error }}
      </div>

      <div v-if="loading" class="flex items-center justify-center py-16 text-slate-500 gap-2 text-xs sm:text-sm">
        <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
        Carregando configurações...
      </div>

      <!-- ABA 1: REGRAS PCP -->
      <section v-else-if="activeTab === 'RULES'" class="space-y-5">
        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
          <div class="space-y-1">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              Nova Regra de Aprovador PCP
            </h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Cadastre e-mails ou identificadores autorizados. Quando uma resposta na thread coincidir com uma regra ativa da unidade, o comunicado é liberado automaticamente.
            </p>
          </div>

          <form @submit.prevent="handleCreateRule" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            <div class="lg:col-span-3 space-y-1.5">
              <label for="rule-unit" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Unidade
              </label>
              <select
                id="rule-unit"
                v-model="newRuleForm.factoryUnitId"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
              >
                <option :value="null">Todas as Unidades (Global)</option>
                <option v-for="u in units" :key="u.id" :value="u.id">
                  {{ u.code }} — {{ u.name }}
                </option>
              </select>
            </div>

            <div class="lg:col-span-2 space-y-1.5">
              <label for="rule-type" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tipo de Aprovador
              </label>
              <select
                id="rule-type"
                v-model="newRuleForm.ruleType"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
              >
                <option :value="ApprovalRuleType.PCP_LOCAL">PCP Local</option>
                <option :value="ApprovalRuleType.PCP_CORPORATE">PCP Corporativo</option>
                <option :value="ApprovalRuleType.VIA_VERDE">Via Verde</option>
              </select>
            </div>

            <div class="lg:col-span-3 space-y-1.5">
              <label for="rule-identifier" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Identificador (e-mail ou usuário)
              </label>
              <input
                id="rule-identifier"
                v-model="newRuleForm.approverIdentifier"
                type="text"
                required
                placeholder="Ex: joao.silva@dass.com.br"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
              />
            </div>

            <div class="lg:col-span-2 space-y-1.5">
              <label for="rule-display-name" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nome de Exibição
              </label>
              <input
                id="rule-display-name"
                v-model="newRuleForm.displayName"
                type="text"
                placeholder="Ex: João Silva"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
              />
            </div>

            <div class="lg:col-span-2">
              <button
                type="submit"
                :disabled="ruleSaving"
                class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
              >
                <Plus class="h-4 w-4" aria-hidden="true" />
                Adicionar Regra
              </button>
            </div>
          </form>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs sm:text-sm">
              <thead class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th class="px-5 py-3.5">Unidade</th>
                  <th class="px-5 py-3.5">Tipo</th>
                  <th class="px-5 py-3.5">Identificador</th>
                  <th class="px-5 py-3.5">Nome</th>
                  <th class="px-5 py-3.5">Status</th>
                  <th class="px-5 py-3.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800">
                <tr v-if="rules.length === 0">
                  <td colspan="6" class="px-5 py-10 text-center text-slate-500">
                    Nenhuma regra cadastrada.
                  </td>
                </tr>
                <tr v-for="rule in rules" :key="rule.id" class="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors">
                  <td class="px-5 py-3.5">
                    <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {{ rule.unitCode || 'GLOBAL' }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5">
                    <span
                      :class="[
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                        approvalRuleTypeClasses(rule.ruleType),
                      ]"
                    >
                      {{ approvalRuleTypeLabel(rule.ruleType) }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5">
                    <span class="inline-block font-mono text-xs bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md text-slate-800 dark:text-slate-200">
                      {{ rule.approverIdentifier }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                    {{ rule.displayName || '—' }}
                  </td>
                  <td class="px-5 py-3.5">
                    <span
                      :class="[
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                        rule.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
                      ]"
                    >
                      {{ rule.active ? 'Ativa' : 'Inativa' }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      @click="toggleRuleActive(rule)"
                      :class="[
                        'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-150',
                        rule.active
                          ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60',
                      ]"
                    >
                      {{ rule.active ? 'Desativar' : 'Ativar' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ABA 2: UNIDADES FABRIS -->
      <section v-else-if="activeTab === 'UNITS'" class="space-y-4">
        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs sm:text-sm">
              <thead class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th class="px-5 py-3.5">Código</th>
                  <th class="px-5 py-3.5">Nome</th>
                  <th class="px-5 py-3.5">Aliases (E-mail / Parser)</th>
                  <th class="px-5 py-3.5">Requisições</th>
                  <th class="px-5 py-3.5">Status</th>
                  <th class="px-5 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800">
                <tr v-for="unit in units" :key="unit.id" class="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors">
                  <td class="px-5 py-3.5">
                    <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {{ unit.code }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                    {{ unit.name }}
                  </td>
                  <td class="px-5 py-3.5">
                    <div class="flex flex-wrap gap-1.5">
                      <span
                        v-for="alias in unit.aliases"
                        :key="alias"
                        class="inline-flex items-center rounded-full border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 px-2.5 py-0.5 font-mono text-[11px] font-medium text-indigo-700 dark:text-indigo-300"
                      >
                        {{ alias }}
                      </span>
                      <span v-if="unit.aliases.length === 0" class="text-xs text-slate-400">
                        Nenhum alias
                      </span>
                    </div>
                  </td>
                  <td class="px-5 py-3.5">
                    <span
                      :class="[
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                        unit.enableRequisitions
                          ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-300'
                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
                      ]"
                    >
                      {{ unit.enableRequisitions ? 'Habilitada' : 'Desabilitada' }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5">
                    <span
                      :class="[
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                        unit.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
                      ]"
                    >
                      {{ unit.active ? 'Ativa' : 'Inativa' }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 text-right">
                    <div class="inline-flex items-center gap-2">
                      <button
                        type="button"
                        @click="openEditUnitModal(unit)"
                        class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-150"
                      >
                        <Edit3 class="h-3.5 w-3.5" aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        @click="toggleUnitActive(unit)"
                        :class="[
                          'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-150',
                          unit.active
                            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60',
                        ]"
                      >
                        {{ unit.active ? 'Desativar' : 'Ativar' }}
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ABA 3: MARCAS -->
      <section v-else class="space-y-4">
        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs sm:text-sm">
              <thead class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th class="px-5 py-3.5">Código</th>
                  <th class="px-5 py-3.5">Nome da Marca</th>
                  <th class="px-5 py-3.5">Status</th>
                  <th class="px-5 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800">
                <tr v-for="brand in brands" :key="brand.id" class="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors">
                  <td class="px-5 py-3.5">
                    <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {{ brand.code }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                    {{ brand.name }}
                  </td>
                  <td class="px-5 py-3.5">
                    <span
                      :class="[
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                        brand.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
                      ]"
                    >
                      {{ brand.active ? 'Ativa' : 'Inativa' }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 text-right">
                    <div class="inline-flex items-center gap-2">
                      <button
                        type="button"
                        @click="openEditBrandModal(brand)"
                        class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-150"
                      >
                        <Edit3 class="h-3.5 w-3.5" aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        @click="toggleBrandActive(brand)"
                        :class="[
                          'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-150',
                          brand.active
                            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60',
                        ]"
                      >
                        {{ brand.active ? 'Desativar' : 'Ativar' }}
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>

    <!-- Modal Editar Unidade -->
    <Teleport to="body">
      <div
        v-if="editUnitTarget"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="editUnitTarget = null"
      >
        <div class="w-full max-w-lg rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-lg">
          <div class="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              Editar Unidade (<span class="font-mono">{{ editUnitTarget.code }}</span>)
            </h2>
            <button
              type="button"
              @click="editUnitTarget = null"
              class="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nome da Unidade
              </label>
              <input
                v-model="unitNameInput"
                type="text"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Aliases (separados por vírgula)
              </label>
              <input
                v-model="unitAliasesInput"
                type="text"
                placeholder="Ex: SEST, SANTO ESTEVAO, FILIAL 01"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <div class="flex flex-wrap items-center gap-6 pt-1">
              <label class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  v-model="unitEnableRequisitions"
                  type="checkbox"
                  class="h-4 w-4 rounded border-slate-300 text-[#4d46e0] focus:ring-[#4d46e0]"
                />
                Habilitar Requisições
              </label>

              <label class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  v-model="unitActive"
                  type="checkbox"
                  class="h-4 w-4 rounded border-slate-300 text-[#4d46e0] focus:ring-[#4d46e0]"
                />
                Unidade Ativa
              </label>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              @click="editUnitTarget = null"
              class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="unitSaving"
              @click="saveUnitEdit"
              class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
            >
              <Loader2 v-if="unitSaving" class="h-3.5 w-3.5 animate-spin" />
              Salvar Unidade
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Modal Editar Marca -->
    <Teleport to="body">
      <div
        v-if="editBrandTarget"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="editBrandTarget = null"
      >
        <div class="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-lg">
          <div class="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              Editar Marca (<span class="font-mono">{{ editBrandTarget.code }}</span>)
            </h2>
            <button
              type="button"
              @click="editBrandTarget = null"
              class="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nome da Marca
              </label>
              <input
                v-model="brandNameInput"
                type="text"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <label class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
              <input
                v-model="brandActive"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300 text-[#4d46e0] focus:ring-[#4d46e0]"
              />
              Marca Ativa
            </label>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              @click="editBrandTarget = null"
              class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="brandSaving"
              @click="saveBrandEdit"
              class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
            >
              <Loader2 v-if="brandSaving" class="h-3.5 w-3.5 animate-spin" />
              Salvar Marca
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
