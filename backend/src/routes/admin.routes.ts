import { Router } from 'express';
import {
  handleApproveDispatch,
  handleArchiveDispatch,
  handleCreateAdminUser,
  handleCreateApprovalRule,
  handleGetAdminSettings,
  handleListAdminDispatches,
  handleListAdminHistory,
  handleListAdminModels,
  handleListAdminUsers,
  handleListApprovalRules,
  handleReplaceCommunicationChanges,
  handleUpdateAdminUser,
  handleUpdateApprovalRule,
  handleUpdateBrand,
  handleUpdateFactoryUnit,
  handleUpdateProductSku,
} from '../controllers/admin.controller';
import { UserRole } from '../entities';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';

export const adminRouter = Router();

adminRouter.use(requireAuth);

adminRouter.get(
  '/dispatches',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND, UserRole.PCP]),
  handleListAdminDispatches,
);

adminRouter.post(
  '/dispatches/:id/approve',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND, UserRole.PCP]),
  handleApproveDispatch,
);

adminRouter.put(
  '/communications/:id/changes',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND, UserRole.PCP]),
  handleReplaceCommunicationChanges,
);

adminRouter.patch(
  '/dispatches/:id/archive',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleArchiveDispatch,
);

adminRouter.get(
  '/models',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleListAdminModels,
);

adminRouter.patch(
  '/skus/:id',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleUpdateProductSku,
);

adminRouter.get(
  '/approval-rules',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleListApprovalRules,
);

adminRouter.post(
  '/approval-rules',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleCreateApprovalRule,
);

adminRouter.patch(
  '/approval-rules/:id',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleUpdateApprovalRule,
);

adminRouter.get(
  '/users',
  requireRole([UserRole.MASTER]),
  handleListAdminUsers,
);

adminRouter.post(
  '/users',
  requireRole([UserRole.MASTER]),
  handleCreateAdminUser,
);

adminRouter.patch(
  '/users/:id',
  requireRole([UserRole.MASTER]),
  handleUpdateAdminUser,
);

adminRouter.get(
  '/settings',
  requireRole([UserRole.MASTER]),
  handleGetAdminSettings,
);

adminRouter.patch(
  '/units/:id',
  requireRole([UserRole.MASTER]),
  handleUpdateFactoryUnit,
);

adminRouter.patch(
  '/brands/:id',
  requireRole([UserRole.MASTER]),
  handleUpdateBrand,
);

adminRouter.get(
  '/history',
  requireRole([UserRole.MASTER, UserRole.ADMIN_BRAND]),
  handleListAdminHistory,
);
