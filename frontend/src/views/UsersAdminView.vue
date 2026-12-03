<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-vue-next';
import {
  createAdminUser,
  createIdempotencyKey,
  fetchAdminUsers,
  updateAdminUser,
} from '@/api/http';
import { userRoleClasses, userRoleLabel } from '@/composables/useFormatters';
import { useCommunicationsStore } from '@/stores/communications.store';
import { UserRole, type AdminUserDto } from '@/types/sic';

const PAGE_LIMIT = 10;

const commStore = useCommunicationsStore();

const users = ref<AdminUserDto[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const actionSuccess = ref<string | null>(null);

const searchInput = ref('');
const committedSearch = ref('');
const roleFilter = ref<'' | UserRole>('');
const activeFilter = ref<'' | 'true' | 'false'>('');
const page = ref(1);
const totalItems = ref(0);
const totalPages = ref(0);

// Modal Criar / Editar Usuário
const modalOpen = ref(false);
const editingUser = ref<AdminUserDto | null>(null);
const formSaving = ref(false);
const formData = ref<{
  displayName: string;
  email: string;
  authUserId: string;
  role: UserRole;
  factoryUnitId: number | null;
  brandId: number | null;
  active: boolean;
}>({
  displayName: '',
  email: '',
  authUserId: '',
  role: UserRole.PCP,
  factoryUnitId: null,
  brandId: null,
  active: true,
});

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let abortController: AbortController | null = null;

const pageStart = computed(() => (totalItems.value === 0 ? 0 : (page.value - 1) * PAGE_LIMIT + 1));
const pageEnd = computed(() => Math.min(page.value * PAGE_LIMIT, totalItems.value));

async function loadUsers(targetPage = 1) {
  abortController?.abort();
  abortController = new AbortController();
  loading.value = true;
  error.value = null;
  page.value = targetPage;

  try {
    const res = await fetchAdminUsers(
      {
        search: committedSearch.value || undefined,
        role: roleFilter.value || undefined,
        active:
          activeFilter.value === ''
            ? undefined
            : activeFilter.value === 'true',
        page: targetPage,
        limit: PAGE_LIMIT,
      },
      abortController.signal,
    );
    users.value = res.items;
    totalItems.value = res.pagination.total;
    totalPages.value = res.pagination.totalPages;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    error.value = err instanceof Error ? err.message : 'Erro ao carregar usuários.';
  } finally {
    loading.value = false;
  }
}

function openCreateModal() {
  editingUser.value = null;
  formData.value = {
    displayName: '',
    email: '',
    authUserId: '',
    role: UserRole.PCP,
    factoryUnitId: null,
    brandId: null,
    active: true,
  };
  modalOpen.value = true;
}

function openEditModal(user: AdminUserDto) {
  editingUser.value = user;
  formData.value = {
    displayName: user.displayName,
    email: user.email,
    authUserId: user.authUserId,
    role: user.role,
    factoryUnitId: user.factoryUnitId,
    brandId: user.brandId,
    active: user.active,
  };
  modalOpen.value = true;
}

async function saveUser() {
  if (formSaving.value || !formData.value.displayName.trim() || !formData.value.email.trim()) return;
  formSaving.value = true;
  error.value = null;
  actionSuccess.value = null;

  try {
    if (editingUser.value) {
      const updated = await updateAdminUser(
        editingUser.value.id,
        {
          displayName: formData.value.displayName.trim(),
          email: formData.value.email.trim(),
          role: formData.value.role,
          factoryUnitId: formData.value.factoryUnitId,
          brandId: formData.value.brandId,
          active: formData.value.active,
        },
        createIdempotencyKey(),
      );
      actionSuccess.value = `Usuário ${updated.displayName} atualizado com sucesso.`;
    } else {
      const created = await createAdminUser(
        {
          displayName: formData.value.displayName.trim(),
          email: formData.value.email.trim(),
          authUserId: formData.value.authUserId.trim() || undefined,
          role: formData.value.role,
          factoryUnitId: formData.value.factoryUnitId,
          brandId: formData.value.brandId,
          active: formData.value.active,
        },
        createIdempotencyKey(),
      );
      actionSuccess.value = `Usuário ${created.displayName} cadastrado com sucesso.`;
    }
    modalOpen.value = false;
    await loadUsers(page.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao salvar usuário.';
  } finally {
    formSaving.value = false;
  }
}

async function toggleUserActive(user: AdminUserDto) {
  error.value = null;
  actionSuccess.value = null;
  try {
    const updated = await updateAdminUser(
      user.id,
      { active: !user.active },
      createIdempotencyKey(),
    );
    const idx = users.value.findIndex((u) => u.id === updated.id);
    if (idx >= 0) users.value[idx] = updated;
    actionSuccess.value = `Usuário ${updated.displayName} ${updated.active ? 'ativado' : 'desativado'}.`;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro ao alterar status do usuário.';
  }
}

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer);
  const trimmed = val.trim();

  if (trimmed.length === 0 && committedSearch.value !== '') {
    searchTimer = setTimeout(() => {
      committedSearch.value = '';
      void loadUsers(1);
    }, 350);
    return;
  }

  if (trimmed.length >= 2) {
    searchTimer = setTimeout(() => {
      committedSearch.value = trimmed;
      void loadUsers(1);
    }, 350);
  }
});

watch([roleFilter, activeFilter], () => {
  void loadUsers(1);
});

onMounted(async () => {
  await commStore.ensureMetadata();
  await loadUsers(1);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
  abortController?.abort();
});
</script>

<template>
  <div class="w-full">
    <main class="mx-auto w-full max-w-7xl space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Usuários e Acessos
          </h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Gerencie permissões RBAC, escopos de unidade fabril e marca.
          </p>
        </div>

        <button
          type="button"
          @click="openCreateModal"
          class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
          Novo Usuário
        </button>
      </div>

      <!-- Barra de Filtros -->
      <div class="flex flex-wrap lg:flex-nowrap items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div class="relative flex-1 min-w-[220px]">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="search"
            @keydown.enter="committedSearch = searchInput.trim(); loadUsers(1)"
            placeholder="Buscar por nome ou e-mail..."
            class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
          />
        </div>

        <select
          v-model="roleFilter"
          class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
        >
          <option value="">Todos Níveis</option>
          <option :value="UserRole.MASTER">Master</option>
          <option :value="UserRole.ADMIN_BRAND">Admin Marca</option>
          <option :value="UserRole.PCP">PCP</option>
          <option :value="UserRole.VIEWER">Visualizador</option>
        </select>

        <select
          v-model="activeFilter"
          class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20 transition-all"
        >
          <option value="">Todos Status</option>
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
        </select>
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

      <!-- Tabela -->
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div v-if="loading" class="flex items-center justify-center gap-2 py-12 text-xs sm:text-sm text-slate-500">
          <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />
          Carregando usuários...
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm">
            <thead class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th class="px-5 py-3.5">Usuário</th>
                <th class="px-5 py-3.5">Nível</th>
                <th class="px-5 py-3.5">Escopo</th>
                <th class="px-5 py-3.5">Status</th>
                <th class="px-5 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800">
              <tr v-if="users.length === 0">
                <td colspan="5" class="px-5 py-12 text-center text-slate-500">
                  Nenhum usuário encontrado para os filtros selecionados.
                </td>
              </tr>
              <tr v-for="u in users" :key="u.id" class="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors">
                <td class="px-5 py-3.5">
                  <div class="font-semibold text-slate-900 dark:text-white">
                    {{ u.displayName }}
                  </div>
                  <div class="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {{ u.email }}
                  </div>
                </td>
                <td class="px-5 py-3.5">
                  <span
                    :class="[
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap',
                      userRoleClasses(u.role),
                    ]"
                  >
                    {{ userRoleLabel(u.role) }}
                  </span>
                </td>
                <td class="px-5 py-3.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {{ u.unitCode || 'Todas Unidades' }}
                    </span>
                    <span class="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {{ u.brandCode || 'Todas Marcas' }}
                    </span>
                  </div>
                </td>
                <td class="px-5 py-3.5">
                  <span
                    :class="[
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                      u.active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
                    ]"
                  >
                    {{ u.active ? 'Ativo' : 'Inativo' }}
                  </span>
                </td>
                <td class="px-5 py-3.5 text-right">
                  <div class="inline-flex items-center gap-2">
                    <button
                      type="button"
                      @click="openEditModal(u)"
                      class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-150"
                    >
                      <Edit3 class="h-3.5 w-3.5" aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      @click="toggleUserActive(u)"
                      :class="[
                        'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-150',
                        u.active
                          ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60',
                      ]"
                    >
                      {{ u.active ? 'Desativar' : 'Ativar' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Paginação -->
      <div
        v-if="!loading && totalItems > 0"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-3 shadow-sm"
      >
        <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Mostrando
          <span class="font-semibold text-slate-900 dark:text-white tabular-nums">{{ pageStart }}–{{ pageEnd }}</span>
          de
          <span class="font-semibold text-slate-900 dark:text-white tabular-nums">{{ totalItems }}</span>
        </p>

        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="page <= 1"
            @click="loadUsers(page - 1)"
            class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-all duration-150"
          >
            <ChevronLeft class="h-4 w-4" aria-hidden="true" />
            Anterior
          </button>

          <span class="px-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            Página {{ page }} de {{ Math.max(totalPages, 1) }}
          </span>

          <button
            type="button"
            :disabled="page >= totalPages"
            @click="loadUsers(page + 1)"
            class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-all duration-150"
          >
            Próxima
            <ChevronRight class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>

    <!-- Modal Criar / Editar Usuário -->
    <Teleport to="body">
      <div
        v-if="modalOpen"
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        @click.self="modalOpen = false"
      >
        <div class="w-full max-w-lg rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-lg">
          <div class="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <h2 class="text-base font-bold text-slate-900 dark:text-white">
              {{ editingUser ? 'Editar Usuário' : 'Novo Usuário' }}
            </h2>
            <button
              type="button"
              @click="modalOpen = false"
              class="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <form @submit.prevent="saveUser" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nome Completo
              </label>
              <input
                v-model="formData.displayName"
                type="text"
                required
                placeholder="Ex: Maria Souza"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                E-mail Corporativo
              </label>
              <input
                v-model="formData.email"
                type="email"
                required
                placeholder="maria.souza@dass.com.br"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <div v-if="!editingUser">
              <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ID Auth (opcional — padrão é o e-mail)
              </label>
              <input
                v-model="formData.authUserId"
                type="text"
                placeholder="Ex: maria.souza"
                class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nível de Acesso
                </label>
                <select
                  v-model="formData.role"
                  class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                >
                  <option :value="UserRole.MASTER">Master</option>
                  <option :value="UserRole.ADMIN_BRAND">Admin Marca</option>
                  <option :value="UserRole.PCP">PCP</option>
                  <option :value="UserRole.VIEWER">Visualizador</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Unidade
                </label>
                <select
                  v-model="formData.factoryUnitId"
                  class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                >
                  <option :value="null">Todas (Global)</option>
                  <option v-for="u in commStore.units" :key="u.id" :value="u.id">
                    {{ u.code }}
                  </option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Marca
                </label>
                <select
                  v-model="formData.brandId"
                  class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-[#4d46e0] focus:outline-none focus:ring-2 focus:ring-[#4d46e0]/20"
                >
                  <option :value="null">Todas (Global)</option>
                  <option v-for="b in commStore.brands" :key="b.id" :value="b.id">
                    {{ b.code }}
                  </option>
                </select>
              </div>
            </div>

            <label class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
              <input
                v-model="formData.active"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300 text-[#4d46e0] focus:ring-[#4d46e0]"
              />
              Usuário Ativo
            </label>

            <div class="flex justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                @click="modalOpen = false"
                class="h-10 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-150"
              >
                Cancelar
              </button>
              <button
                type="submit"
                :disabled="formSaving"
                class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] disabled:opacity-50 px-4 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all duration-150"
              >
                <Loader2 v-if="formSaving" class="h-3.5 w-3.5 animate-spin" />
                {{ editingUser ? 'Salvar Alterações' : 'Cadastrar Usuário' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>
