import { Copy, Download, Pause, Play, Sparkles, Square } from 'lucide-react';

interface BottomActionBarProps {
  selectedCount: number;
  running: boolean;
  paused: boolean;
  percent: number;
  hasMarkdown: boolean;
  onExtract: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function BottomActionBar({
  selectedCount,
  running,
  paused,
  percent,
  hasMarkdown,
  onExtract,
  onPause,
  onResume,
  onCancel,
  onCopy,
  onDownload,
}: BottomActionBarProps) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-900/95 px-4 pt-3 backdrop-blur md:hidden"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-2">
        <span className="w-16 shrink-0 text-center text-xs text-slate-400">
          {running ? `${percent}%` : `선택 ${selectedCount}쪽`}
        </span>
        {running ? (
          <>
            <button
              type="button"
              onClick={paused ? onResume : onPause}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 text-sm font-medium text-slate-200"
            >
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              {paused ? '계속하기' : '일시정지'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/40 text-rose-300"
              aria-label="변환 취소"
            >
              <Square className="h-4 w-4" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onExtract}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20"
            >
              <Sparkles className="h-4 w-4" />
              Markdown으로 변환
            </button>
            {hasMarkdown && (
              <>
                <button
                  type="button"
                  onClick={onCopy}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 text-slate-300"
                  aria-label="클립보드에 복사"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onDownload}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 text-slate-300"
                  aria-label=".md 다운로드"
                >
                  <Download className="h-4 w-4" />
                </button>
              </>
            )}
          </>
        )}
      </div>
      {running && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}
