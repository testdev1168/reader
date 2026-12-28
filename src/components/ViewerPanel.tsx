import { useEffect, useState } from 'react';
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
import type { ExtractUnit, ExtractionStage, ReaderSettings, ReaderTheme } from '../types';
import { FONT_MAX, FONT_MIN } from '../hooks/useReaderSettings';
import { cx } from '../lib/utils';

export type ViewerTab = 'preview' | 'raw' | 'review';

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
  units: ExtractUnit[];
  reviewPendingCount: number;
  onToggleReviewed: (id: string) => void;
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
  units,
  reviewPendingCount,
  onToggleReviewed,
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
            { id: 'review', label: '원본·결과 검수' },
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
            <span className="flex items-center gap-2">
              {reviewPendingCount > 0 && (
                <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                  검수 {reviewPendingCount}
                </span>
              )}
              <span className="font-mono text-cyan-300">{percent}%</span>
            </span>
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
      ) : tab === 'raw' ? (
        <textarea
          value={markdown}
          onChange={(e) => onMarkdownChange(e.target.value)}
          placeholder="변환된 마크다운이 여기에 표시됩니다. 직접 수정할 수도 있습니다."
          spellCheck={false}
          className="min-h-0 w-full flex-1 resize-none bg-slate-950/60 p-4 font-mono text-[13px] leading-relaxed text-slate-200 outline-none placeholder:text-slate-600"
        />
      ) : (
        <ReviewPanel units={units} onToggleReviewed={onToggleReviewed} readerSettings={readerSettings} />
      )}
    </div>
  );
}

function formatConfidence(value: number | null): string {
  return value === null ? '없음' : `${Math.round(value * 100)}%`;
}

function unitLabel(unit: ExtractUnit): string {
  const half = unit.half === 'left' ? ' 좌' : unit.half === 'right' ? ' 우' : '';
  return `p.${unit.pageNumber}${half}`;
}

const LAYOUT_LABELS = {
  coordinates: '좌표 조립',
  'markdown-fallback': '원문 Markdown 보존',
  vision: 'Vision 결과',
} as const;

function ReviewPanel({
  units,
  onToggleReviewed,
  readerSettings,
}: {
  units: ExtractUnit[];
  onToggleReviewed: (id: string) => void;
  readerSettings: ReaderSettings;
}) {
  const [activeUnitId, setActiveUnitId] = useState<string | null>(null);

  useEffect(() => {
    if (units.length === 0) {
      setActiveUnitId(null);
      return;
    }
    setActiveUnitId((current) => {
      if (current && units.some((unit) => unit.id === current)) return current;
      return units.find((unit) => unit.status === 'done')?.id ?? units[0].id;
    });
  }, [units]);

  const activeUnit = units.find((unit) => unit.id === activeUnitId) ?? units[0];
  if (!activeUnit) {
    return (
      <div className="flex min-h-64 flex-1 items-center justify-center p-8 text-center text-sm text-slate-500">
        변환한 페이지가 있으면 여기에서 원본과 결과를 비교할 수 있습니다.
      </div>
    );
  }

  const result = activeUnit.result;
  const reviewBlocks = result?.blocks.filter((block) => block.needsReview).slice(0, 5) ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-slate-950/40">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-3 py-2">
        <label htmlFor="review-page" className="text-xs font-medium text-slate-400">
          검수 페이지
        </label>
        <select
          id="review-page"
          value={activeUnit.id}
          onChange={(event) => setActiveUnitId(event.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-500"
        >
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unitLabel(unit)} · {unit.status}
            </option>
          ))}
        </select>
        {result && (
          <span className="rounded-full bg-slate-800 px-2 py-1 text-[11px] text-slate-300">
            {LAYOUT_LABELS[result.layoutMode]}
          </span>
        )}
        {activeUnit.reviewed && (
          <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-300">검수 완료</span>
        )}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <h3 className="mb-2 text-xs font-semibold text-slate-300">원본 캡처</h3>
          {activeUnit.image ? (
            <div className="flex min-h-64 items-start justify-center overflow-auto rounded-lg bg-slate-950 p-2">
              <img
                src={activeUnit.image.dataUrl}
                alt={`${unitLabel(activeUnit)} 원본 캡처`}
                className="max-h-[62vh] w-auto max-w-full object-contain"
              />
            </div>
          ) : (
            <p className="flex min-h-64 items-center justify-center text-xs text-slate-500">이미지 준비 전입니다.</p>
          )}
          {activeUnit.image && (
            <p className="mt-2 text-[11px] text-slate-500">
              원본 {activeUnit.image.originalWidth}×{activeUnit.image.originalHeight} · 검수용{' '}
              {activeUnit.image.width}×{activeUnit.image.height} ·{' '}
              {activeUnit.image.source === 'embedded' ? 'PDF 내장 이미지' : '렌더링 이미지'} · {activeUnit.image.mimeType}
            </p>
          )}
        </section>

        <section className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <h3 className="mb-2 text-xs font-semibold text-slate-300">추출 결과</h3>
          {result && (
            <div className="mb-2 flex flex-wrap gap-2 text-[11px] text-slate-400">
              <span>평균 신뢰도 {formatConfidence(result.averageConfidence)}</span>
              <span>최저 신뢰도 {formatConfidence(result.minimumConfidence)}</span>
              <span className={result.needsReview ? 'text-amber-300' : 'text-emerald-300'}>
                {result.needsReview ? '검수 필요' : '자동 검수 항목 없음'}
              </span>
            </div>
          )}
          {result && result.reviewReasons.length > 0 && (
            <ul className="mb-3 space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-[11px] leading-relaxed text-amber-200">
              {result.reviewReasons.map((reason) => (
                <li key={reason}>• {reason}</li>
              ))}
            </ul>
          )}
          <div className={cx('markdown-body max-h-[62vh] overflow-y-auto rounded-lg bg-slate-950/70 p-3', `reader-${readerSettings.theme}`)}>
            {activeUnit.markdown.trim() ? (
              <article style={{ fontSize: readerSettings.fontSize, lineHeight: readerSettings.lineHeight }}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeUnit.markdown}</ReactMarkdown>
              </article>
            ) : (
              <p className="text-xs text-slate-500">아직 추출 결과가 없습니다.</p>
            )}
          </div>
        </section>
      </div>

      {reviewBlocks.length > 0 && (
        <section className="border-t border-slate-800 px-3 py-3">
          <h3 className="mb-2 text-xs font-semibold text-amber-300">확인 필요 블록</h3>
          <div className="space-y-2">
            {reviewBlocks.map((block) => (
              <div key={block.id} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-[11px]">
                <div className="mb-1 flex flex-wrap gap-2 text-slate-500">
                  <span>{block.type}</span>
                  <span>{block.column}</span>
                  <span>평균 {formatConfidence(block.confidence.average)}</span>
                  <span>최저 {formatConfidence(block.confidence.minimum)}</span>
                </div>
                <p className="line-clamp-3 whitespace-pre-wrap text-slate-300">{block.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-slate-800 bg-slate-900/95 px-3 py-3">
        <button
          type="button"
          disabled={activeUnit.status !== 'done'}
          onClick={() => onToggleReviewed(activeUnit.id)}
          className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40"
        >
          {activeUnit.reviewed ? '검수 완료 취소' : '원본과 대조 후 검수 완료'}
        </button>
        <p className="text-[11px] text-slate-500">검수 완료는 사용자가 원본과 대조한 뒤 직접 표시하는 상태입니다.</p>
      </div>
    </div>
  );
}
