import { Router } from 'express';
import {
  handleApproveDispatch,
  handleArchiveDispatch,
  handleCreateApprovalRule,
  handleListAdminDispatches,
  handleListAdminModels,
  handleListApprovalRules,
  handleReplaceCommunicationChanges,
  handleUpdateApprovalRule,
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
