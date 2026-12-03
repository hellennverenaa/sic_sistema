import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  ApiError,
  fetchAuthMe,
  getStoredAuthToken,
  setStoredAuthToken,
} from '@/api/http';
import { UserRole, type AuthenticatedUser } from '@/types/sic';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthenticatedUser | null>(null);
  const token = ref<string | null>(getStoredAuthToken());
  const initialized = ref(false);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const isAuthenticated = computed(() => user.value !== null);

  const canApprovePcp = computed(() => {
    if (!user.value) return false;
    return [UserRole.MASTER, UserRole.ADMIN_BRAND, UserRole.PCP].includes(user.value.role);
  });

  const canManageCatalog = computed(() => {
    if (!user.value) return false;
    return [UserRole.MASTER, UserRole.ADMIN_BRAND].includes(user.value.role);
  });

  const isMaster = computed(() => user.value?.role === UserRole.MASTER);

  async function checkSession(force = false): Promise<boolean> {
    if (initialized.value && !force && user.value) {
      return true;
    }

    loading.value = true;
    error.value = null;

    try {
      const response = await fetchAuthMe();
      user.value = response.user;
      initialized.value = true;
      return true;
    } catch (err) {
      user.value = null;
      initialized.value = true;
      if (err instanceof ApiError) {
        error.value = err.status === 401 ? 'Sessão não autenticada.' : err.message;
      } else {
        error.value = 'Não foi possível validar a sessão.';
      }
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function loginWithToken(rawToken: string): Promise<boolean> {
    setStoredAuthToken(rawToken);
    token.value = rawToken.trim() || null;
    return checkSession(true);
  }

  function logout(): void {
    setStoredAuthToken(null);
    token.value = null;
    user.value = null;
    error.value = null;
  }

  return {
    user,
    token,
    initialized,
    loading,
    error,
    isAuthenticated,
    canApprovePcp,
    canManageCatalog,
    isMaster,
    checkSession,
    loginWithToken,
    logout,
  };
});
