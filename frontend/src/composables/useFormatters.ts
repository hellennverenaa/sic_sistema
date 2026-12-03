import { ApprovalRuleType, AuditAction, DispatchStatus, UserRole } from '@/types/sic';

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return dateTimeFormatter.format(d);
}

export function formatClockTime(date: Date): string {
  return timeFormatter.format(date);
}

export function formatClockDate(date: Date): string {
  return dateFormatter.format(date);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function brandBadgeClasses(_brandCode: string | null | undefined): string {
  return 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
}

export function dispatchStatusLabel(status: DispatchStatus): string {
  switch (status) {
    case DispatchStatus.ACTIVE:
      return 'Ativo';
    case DispatchStatus.PENDING_PCP:
      return 'Pendente PCP';
    case DispatchStatus.NEEDS_REVIEW:
      return 'Conferir Resposta';
    case DispatchStatus.MISSING_DE_PARA:
      return 'Sem DE/PARA';
    case DispatchStatus.ARCHIVED:
      return 'Arquivado';
    default:
      return status;
  }
}

export function dispatchStatusClasses(status: DispatchStatus): string {
  switch (status) {
    case DispatchStatus.ACTIVE:
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70';
    case DispatchStatus.PENDING_PCP:
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70';
    case DispatchStatus.NEEDS_REVIEW:
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/70';
    case DispatchStatus.MISSING_DE_PARA:
      return 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/70';
    case DispatchStatus.ARCHIVED:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700';
  }
}

export function approvalRuleTypeLabel(type: ApprovalRuleType): string {
  switch (type) {
    case ApprovalRuleType.PCP_LOCAL:
      return 'PCP Local';
    case ApprovalRuleType.PCP_CORPORATE:
      return 'PCP Corporativo';
    case ApprovalRuleType.VIA_VERDE:
      return 'Via Verde';
    default:
      return type;
  }
}

export function approvalRuleTypeClasses(type: ApprovalRuleType): string {
  switch (type) {
    case ApprovalRuleType.PCP_LOCAL:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70';
    case ApprovalRuleType.PCP_CORPORATE:
      return 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70';
    case ApprovalRuleType.VIA_VERDE:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function userRoleLabel(role: UserRole): string {
  switch (role) {
    case UserRole.MASTER:
      return 'Master';
    case UserRole.ADMIN_BRAND:
      return 'Admin Marca';
    case UserRole.PCP:
      return 'PCP';
    case UserRole.VIEWER:
      return 'Visualizador';
    default:
      return role;
  }
}

export function userRoleClasses(role: UserRole): string {
  switch (role) {
    case UserRole.MASTER:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70';
    case UserRole.ADMIN_BRAND:
      return 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70';
    case UserRole.PCP:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70';
    case UserRole.VIEWER:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function auditActionLabel(action: string): string {
  switch (action) {
    case AuditAction.DISPATCH_APPROVED:
      return 'Comunicado Liberado';
    case AuditAction.DE_PARA_UPDATED:
      return 'DE/PARA Editado';
    case AuditAction.DISPATCH_ARCHIVED:
      return 'Comunicado Arquivado';
    case AuditAction.TV_CONFIRMED:
      return 'Alerta TV Confirmado';
    case AuditAction.RULE_CREATED:
      return 'Regra PCP Criada';
    case AuditAction.RULE_TOGGLED:
      return 'Regra PCP Alterada';
    case AuditAction.USER_CREATED:
      return 'Usuário Criado';
    case AuditAction.USER_UPDATED:
      return 'Usuário Atualizado';
    case AuditAction.UNIT_UPDATED:
      return 'Unidade Atualizada';
    case AuditAction.BRAND_UPDATED:
      return 'Marca Atualizada';
    case AuditAction.CATALOG_IMPORTED:
      return 'Catálogo Importado';
    default:
      return action;
  }
}

export function auditActionClasses(action: string): string {
  switch (action) {
    case AuditAction.DISPATCH_APPROVED:
    case AuditAction.TV_CONFIRMED:
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70';
    case AuditAction.DE_PARA_UPDATED:
    case AuditAction.CATALOG_IMPORTED:
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/70';
    case AuditAction.DISPATCH_ARCHIVED:
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70';
    case AuditAction.RULE_CREATED:
    case AuditAction.RULE_TOGGLED:
    case AuditAction.USER_CREATED:
    case AuditAction.USER_UPDATED:
    case AuditAction.UNIT_UPDATED:
    case AuditAction.BRAND_UPDATED:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}
