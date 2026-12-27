import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ToastData } from '../types';
import { cx } from '../lib/utils';

const STYLES = {
  success: 'border-emerald-500/50 bg-emerald-950/95 text-emerald-200',
  error: 'border-rose-500/50 bg-rose-950/95 text-rose-200',
  info: 'border-slate-600 bg-slate-900/95 text-slate-200',
};

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

export function Toast({ toast }: { toast: ToastData | null }) {
  if (!toast) return null;
  const Icon = ICONS[toast.type];
  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-[70] w-full max-w-sm -translate-x-1/2 px-4">
      <div
        className={cx(
          'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm shadow-xl',
          STYLES[toast.type],
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
