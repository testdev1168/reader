import { BookMarked, KeyRound, Smartphone } from 'lucide-react';
import { cx } from '../lib/utils';

interface HeaderProps {
  hasApiKey: boolean;
  onOpenApiKey: () => void;
  onInstall: () => void;
}

export function Header({ hasApiKey, onOpenApiKey, onInstall }: HeaderProps) {
  return (
    <header className="z-30 flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/70 px-4 py-3 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 p-1.5">
          <BookMarked className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold leading-tight text-slate-100">BookToMD</h1>
          <p className="truncate text-xs text-slate-400">Scanned Book to Markdown</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenApiKey}
          className={cx(
            'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
            hasApiKey
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20',
          )}
        >
          <span
            className={cx('h-1.5 w-1.5 rounded-full', hasApiKey ? 'bg-emerald-400' : 'bg-amber-400')}
          />
          <span className="hidden sm:inline">{hasApiKey ? 'Mistral API 연결됨' : 'API 키 필요'}</span>
          <KeyRound className="h-3.5 w-3.5 sm:hidden" />
        </button>
        <button
          type="button"
          onClick={onInstall}
          className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">앱 설치</span>
        </button>
      </div>
    </header>
  );
}
