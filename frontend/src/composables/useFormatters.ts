import { DispatchStatus } from '@/types/sic';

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

export function brandBadgeClasses(brandCode: string | null | undefined): string {
  switch ((brandCode ?? '').toUpperCase()) {
    case 'NIKE':
      return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30';
    case 'FILA':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    case 'OSKLEN':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'UMBRO':
      return 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30';
    default:
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
  }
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
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case DispatchStatus.PENDING_PCP:
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case DispatchStatus.NEEDS_REVIEW:
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    case DispatchStatus.MISSING_DE_PARA:
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    case DispatchStatus.ARCHIVED:
      return 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30';
    default:
      return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
  }
}
