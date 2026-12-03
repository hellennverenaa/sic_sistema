<script setup lang="ts">
import { ArrowLeft, FileSpreadsheet, LogOut, QrCode, ShieldCheck } from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import ThemeToggle from '@/components/ThemeToggle.vue';
import { useAuthStore } from '@/stores/auth.store';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const navItems = [
  { to: '/hub/gestao', label: 'Hub de Gestão', icon: ShieldCheck, requiresCatalogRole: false },
  { to: '/gerador', label: 'Placas QR (54×86mm)', icon: QrCode, requiresCatalogRole: true },
  { to: '/admin/catalogo', label: 'Catálogo ERP (.xlsx)', icon: FileSpreadsheet, requiresCatalogRole: true },
];

function handleLogout() {
  authStore.logout();
  void router.push('/comunicados/SEST');
}
</script>

<template>
  <header class="no-print sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <div class="flex items-center gap-3">
        <RouterLink
          to="/comunicados/SEST"
          class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Portal</span>
        </RouterLink>

        <div class="flex items-center gap-2">
          <span class="rounded-lg bg-sky-600 px-2 py-0.5 text-xs font-black tracking-wider text-white">
            S.I.C.
          </span>
          <span class="text-sm font-bold text-slate-900 dark:text-slate-100 hidden sm:inline">
            Gestão &amp; Engenharia
          </span>
        </div>

        <nav aria-label="Navegação da gestão" class="flex items-center gap-1 ml-2">
          <template v-for="item in navItems" :key="item.to">
            <RouterLink
              v-if="!item.requiresCatalogRole || authStore.canManageCatalog"
              :to="item.to"
              :class="[
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                route.path === item.to
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
              ]"
            >
              <component :is="item.icon" class="h-3.5 w-3.5" aria-hidden="true" />
              <span>{{ item.label }}</span>
            </RouterLink>
          </template>
        </nav>
      </div>

      <div class="flex items-center gap-2.5">
        <div v-if="authStore.user" class="hidden md:flex flex-col items-end text-right leading-tight">
          <span class="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {{ authStore.user.displayName }}
          </span>
          <span class="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
            {{ authStore.user.role }}
          </span>
        </div>

        <ThemeToggle />

        <button
          type="button"
          @click="handleLogout"
          title="Encerrar sessão local"
          class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
        >
          <LogOut class="h-3.5 w-3.5" aria-hidden="true" />
          <span class="hidden sm:inline">Sair</span>
        </button>
      </div>
    </div>
  </header>
</template>
