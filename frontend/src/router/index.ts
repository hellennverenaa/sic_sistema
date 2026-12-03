import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth.store';
import { UserRole } from '@/types/sic';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      redirect: '/comunicados/SEST',
    },
    {
      path: '/comunicados/:unitCode?/:brandCode?',
      name: 'home-portal',
      component: () => import('@/views/HomePortalView.vue'),
      meta: { title: 'Comunicados • S.I.C.' },
    },
    {
      path: '/tv/:unitCode/:brandCode',
      name: 'tv-mode',
      component: () => import('@/views/TvView.vue'),
      meta: { title: 'Modo TV • S.I.C.' },
    },
    {
      path: '/qr/:unitCode/:brandCode/:slug',
      name: 'qr-public',
      component: () => import('@/views/QrPublicView.vue'),
      meta: { title: 'Pé-Confirmado QR • S.I.C.' },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { title: 'Entrar • S.I.C.' },
    },
    {
      path: '',
      component: () => import('@/layouts/AdminLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '/hub/gestao',
          name: 'management-hub',
          component: () => import('@/views/ManagementHubView.vue'),
          meta: {
            title: 'Hub de Gestão • S.I.C.',
            requiresAuth: true,
            roles: [UserRole.MASTER, UserRole.ADMIN_BRAND, UserRole.PCP],
          },
        },
        {
          path: '/gerador',
          name: 'qr-generator',
          component: () => import('@/views/GeneratorView.vue'),
          meta: {
            title: 'Gerador de Placas QR • S.I.C.',
            requiresAuth: true,
            roles: [UserRole.MASTER, UserRole.ADMIN_BRAND],
          },
        },
        {
          path: '/admin/catalogo',
          name: 'catalog-admin',
          component: () => import('@/views/CatalogAdminView.vue'),
          meta: {
            title: 'Catálogo ERP • S.I.C.',
            requiresAuth: true,
            roles: [UserRole.MASTER, UserRole.ADMIN_BRAND],
          },
        },
        {
          path: '/admin/usuarios',
          name: 'users-admin',
          component: () => import('@/views/UsersAdminView.vue'),
          meta: {
            title: 'Usuários e Acessos • S.I.C.',
            requiresAuth: true,
            roles: [UserRole.MASTER],
          },
        },
        {
          path: '/admin/historico',
          name: 'history-admin',
          component: () => import('@/views/HistoryAdminView.vue'),
          meta: {
            title: 'Histórico de Auditoria • S.I.C.',
            requiresAuth: true,
            roles: [UserRole.MASTER, UserRole.ADMIN_BRAND],
          },
        },
        {
          path: '/admin/configuracoes',
          name: 'settings-admin',
          component: () => import('@/views/SettingsAdminView.vue'),
          meta: {
            title: 'Configurações • S.I.C.',
            requiresAuth: true,
            roles: [UserRole.MASTER],
          },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/comunicados/SEST',
    },
  ],
});

router.beforeEach(async (to) => {
  const title = to.meta.title as string | undefined;
  if (title) {
    document.title = title;
  }

  if (!to.meta.requiresAuth) {
    return true;
  }

  const authStore = useAuthStore();
  if (!authStore.initialized || !authStore.isAuthenticated) {
    await authStore.checkSession();
  }

  if (!authStore.isAuthenticated) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    };
  }

  const allowedRoles = to.meta.roles as UserRole[] | undefined;
  if (allowedRoles && authStore.user && !allowedRoles.includes(authStore.user.role)) {
    return { name: 'home-portal', params: { unitCode: 'SEST' } };
  }

  return true;
});

export default router;
