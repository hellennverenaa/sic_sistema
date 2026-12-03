<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, ShieldCheck } from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import ThemeToggle from '@/components/ThemeToggle.vue';
import { useAuthStore } from '@/stores/auth.store';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const tokenInput = ref(authStore.token ?? '');
const checking = ref(false);

function redirectTarget(): string {
  const target = route.query.redirect;
  return typeof target === 'string' && target.startsWith('/') ? target : '/hub/gestao';
}

async function handleVerifySession() {
  checking.value = true;
  const ok = await authStore.checkSession(true);
  checking.value = false;
  if (ok && route.query.redirect) {
    void router.replace(redirectTarget());
  }
}

async function handleTokenSubmit() {
  if (!tokenInput.value.trim() || checking.value) return;
  checking.value = true;
  const ok = await authStore.loginWithToken(tokenInput.value);
  checking.value = false;
  if (ok) {
    void router.replace(redirectTarget());
  }
}

onMounted(() => {
  void handleVerifySession();
});
</script>

<template>
  <div class="min-h-screen flex flex-col justify-center items-center px-4 py-10 bg-slate-50 dark:bg-slate-950">
    <div class="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xl space-y-6">
      <div class="flex items-center justify-between">
        <RouterLink
          to="/comunicados/SEST"
          class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
          Voltar ao Portal
        </RouterLink>
        <ThemeToggle />
      </div>

      <div class="space-y-1.5">
        <div class="inline-flex items-center gap-2 rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-bold text-sky-600 dark:text-sky-400">
          <ShieldCheck class="h-4 w-4" aria-hidden="true" />
          Área Protegida • S.I.C.
        </div>
        <h1 class="text-xl font-extrabold text-slate-900 dark:text-white">
          Acesso à Gestão e PCP
        </h1>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Integração via <code class="font-mono">dass_auth_service</code> / <code class="font-mono">api-gateway</code> (ou modo mock em desenvolvimento).
        </p>
      </div>

      <div v-if="checking" class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">
        <Loader2 class="h-4 w-4 animate-spin text-sky-500" aria-hidden="true" />
        Verificando sessão em <code class="font-mono text-xs">/api/auth/me</code>...
      </div>

      <div
        v-else-if="authStore.isAuthenticated && authStore.user"
        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3"
      >
        <div class="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
          <CheckCircle2 class="h-5 w-5 shrink-0" aria-hidden="true" />
          Sessão ativa detectada
        </div>
        <div class="text-xs space-y-1 text-slate-700 dark:text-slate-200">
          <div><span class="text-slate-500">Nome:</span> <strong>{{ authStore.user.displayName }}</strong></div>
          <div><span class="text-slate-500">E-mail:</span> {{ authStore.user.email }}</div>
          <div><span class="text-slate-500">Perfil:</span> <span class="font-mono font-bold">{{ authStore.user.role }}</span></div>
        </div>
        <button
          type="button"
          @click="router.push(redirectTarget())"
          class="w-full rounded-xl bg-sky-600 hover:bg-sky-500 py-2.5 text-sm font-bold text-white transition-colors"
        >
          Entrar no Hub de Gestão
        </button>
      </div>

      <form v-else @submit.prevent="handleTokenSubmit" class="space-y-4">
        <div
          v-if="authStore.error"
          class="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300"
        >
          {{ authStore.error }}
        </div>

        <div class="space-y-1.5">
          <label for="bearer-token" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Token JWT (<code class="font-mono">dass_auth_service</code>)
          </label>
          <div class="relative">
            <KeyRound class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              id="bearer-token"
              v-model="tokenInput"
              type="password"
              autocomplete="off"
              placeholder="Cole seu token Bearer aqui..."
              class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <button
            type="submit"
            :disabled="!tokenInput.trim() || checking"
            class="w-full rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 py-2.5 text-sm font-bold text-white transition-colors"
          >
            Validar Token e Entrar
          </button>
          <button
            type="button"
            @click="handleVerifySession"
            class="w-full rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Revalidar Sessão do Gateway / Mock
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
