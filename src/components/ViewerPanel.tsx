import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlignJustify,
  BookOpen,
  Coffee,
  Copy,
  Download,
  Loader2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Square,
  Sun,
} from 'lucide-react';
import type { ExtractionStage, ReaderSettings, ReaderTheme } from '../types';
import { FONT_MAX, FONT_MIN } from '../hooks/useReaderSettings';
import { cx } from '../lib/utils';

export type ViewerTab = 'preview' | 'raw';

interface ViewerPanelProps {
  tab: ViewerTab;
  onTabChange: (tab: ViewerTab) => void;
  markdown: string;
  onMarkdownChange: (value: string) => void;
  readerSettings: ReaderSettings;
  onReaderSettingsChange: (patch: Partial<ReaderSettings>) => void;
  onCycleLineHeight: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onShare: () => void;
  hasPdf: boolean;
  running: boolean;
  paused: boolean;
  cancelled: boolean;
  stage: ExtractionStage;
  progress: { done: number; total: number };
  doneCount: number;
  failedCount: number;
  errorMessages: string[];
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

function ToolButton({
  onClick,
  disabled,
  active,
  title,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  title: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={cx(
        'inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors',
        active ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-300 hover:bg-slate-800',
        disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
      )}
    >
      {children}
    </button>
  );
}

const THEME_OPTIONS: { value: ReaderTheme; label: string; icon: typeof Moon }[] = [
  { value: 'dark', label: '다크 모드', icon: Moon },
  { value: 'sepia', label: '세피아 모드', icon: Coffee },
  { value: 'light', label: '라이트 모드', icon: Sun },
];

export function ViewerPanel({
  tab,
  onTabChange,
  markdown,
  onMarkdownChange,
  readerSettings,
  onReaderSettingsChange,
  onCycleLineHeight,
  onCopy,
  onDownload,
  onShare,
  hasPdf,
  running,
  paused,
  cancelled,
  stage,
  progress,
  doneCount,
  failedCount,
  errorMessages,
  onPause,
  onResume,
  onCancel,
  onRetry,
}: ViewerPanelProps) {
  const hasMarkdown = markdown.trim().length > 0;
  const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const showProgress = running || progress.total > 0;

  return (
    <div className="flex h-[70vh] min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50 md:h-auto md:min-h-0 md:flex-1">
      <div className="flex items-end gap-1 border-b border-slate-800 px-3 pt-2">
        {(
          [
            { id: 'preview', label: '읽기 뷰 (Preview)' },
            { id: 'raw', label: 'Raw Markdown (.md)' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={cx(
              'border-b-2 px-3 py-2 text-xs font-medium transition-colors',
              tab === t.id
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-500 hover:text-slate-300',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1 border-b border-slate-800 px-3 py-2">
        <ToolButton onClick={onCopy} disabled={!hasMarkdown} title="클립보드에 복사">
          <Copy className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">복사</span>
        </ToolButton>
        <ToolButton onClick={onDownload} disabled={!hasMarkdown} title=".md 파일 다운로드">
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">다운로드</span>
        </ToolButton>
        <ToolButton onClick={onShare} disabled={!hasMarkdown} title="공유">
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">공유</span>
        </ToolButton>

        <span className="mx-1 h-5 w-px bg-slate-700" />

        <ToolButton
          onClick={() =>
            onReaderSettingsChange({ fontSize: Math.max(FONT_MIN, readerSettings.fontSize - 1) })
          }
          disabled={readerSettings.fontSize <= FONT_MIN}
          title="글자 작게"
        >
          <span className="text-[11px] font-bold">A−</span>
        </ToolButton>
        <ToolButton
          onClick={() =>
            onReaderSettingsChange({ fontSize: Math.min(FONT_MAX, readerSettings.fontSize + 1) })
          }
          disabled={readerSettings.fontSize >= FONT_MAX}
          title="글자 크게"
        >
          <span className="text-sm font-bold">A+</span>
        </ToolButton>

        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
          <ToolButton
            key={value}
            onClick={() => onReaderSettingsChange({ theme: value })}
            active={readerSettings.theme === value}
            title={label}
          >
            <Icon className="h-4 w-4" />
          </ToolButton>
        ))}

        <ToolButton
          onClick={onCycleLineHeight}
          title={`줄간격: ${readerSettings.lineHeight} (클릭해서 변경)`}
        >
          <AlignJustify className="h-4 w-4" />
          <span className="font-mono text-[10px]">{readerSettings.lineHeight}</span>
        </ToolButton>
      </div>

      {showProgress && (
        <div className="space-y-2 border-b border-slate-800 px-4 py-3">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-slate-300">
              {running && !paused && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />}
              {running
                ? paused
                  ? '일시정지됨'
                  : stage === 'rendering'
                    ? `페이지 이미지 렌더링 중... 처리 ${progress.done}/${progress.total} · 성공 ${doneCount}/${progress.total}`
                    : stage === 'requesting'
                      ? `Mistral OCR 응답 대기 중... 처리 ${progress.done}/${progress.total} · 성공 ${doneCount}/${progress.total}`
                      : `페이지 추출 중... 처리 ${progress.done}/${progress.total} · 성공 ${doneCount}/${progress.total}`
                : cancelled
                  ? `변환 취소됨 (처리 ${progress.done}/${progress.total}, 성공 ${doneCount}/${progress.total})`
                  : failedCount > 0 || doneCount < progress.total
                    ? `처리 완료 (성공 ${doneCount}/${progress.total})`
                    : `변환 완료 (${doneCount}/${progress.total})`}
            </span>
            <span className="font-mono text-cyan-300">{percent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          {running && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={paused ? onResume : onPause}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {paused ? '계속하기' : '일시정지'}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
              >
                <Square className="h-3.5 w-3.5" />
                취소
              </button>
            </div>
          )}
          {!running && failedCount > 0 && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onRetry}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                실패한 {failedCount}개 페이지만 재시도
              </button>
              {errorMessages.slice(0, 2).map((message, i) => (
                <p key={i} className="whitespace-pre-wrap break-words text-[11px] text-rose-400/80" title={message}>
                  {message}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'preview' ? (
        <div className={cx('min-h-0 flex-1 overflow-y-auto', `reader-${readerSettings.theme}`)}>
          {hasMarkdown ? (
            <article
              className="markdown-body mx-auto min-h-full max-w-3xl p-5 md:p-8"
              style={{ fontSize: readerSettings.fontSize, lineHeight: readerSettings.lineHeight }}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
            </article>
          ) : (
            <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
              <BookOpen className="h-10 w-10 opacity-40" />
              <p className="text-sm opacity-70">
                {running
                  ? '변환 결과를 기다리는 중입니다...'
                  : hasPdf
                    ? '페이지를 선택하고 «Markdown으로 변환»을 눌러 주세요.'
                    : '책 스캔 PDF를 업로드해 주세요.'}
              </p>
            </div>
          )}
        </div>
      ) : (
        <textarea
          value={markdown}
          onChange={(e) => onMarkdownChange(e.target.value)}
          placeholder="변환된 마크다운이 여기에 표시됩니다. 직접 수정할 수도 있습니다."
          spellCheck={false}
          className="min-h-0 w-full flex-1 resize-none bg-slate-950/60 p-4 font-mono text-[13px] leading-relaxed text-slate-200 outline-none placeholder:text-slate-600"
        />
      )}
    </div>
  );
}
