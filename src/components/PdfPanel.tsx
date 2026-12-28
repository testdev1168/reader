import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Contrast,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ExtractUnit } from '../types';
import { canvasToDataUrl, renderPageCanvas, renderThumbnail } from '../lib/pdf';
import { cx, delay } from '../lib/utils';
import { Toggle } from './Toggle';

interface PdfPanelProps {
  doc: PDFDocumentProxy | null;
  fileName: string;
  numPages: number;
  loading: boolean;
  error: string | null;
  warning: string | null;
  onOpenFile: (file: File) => void;
  onClose: () => void;
  onDismissError: () => void;
  onDismissWarning: () => void;
  rangeText: string;
  rangeError: string | null;
  selectedPages: number[];
  onRangeTextChange: (value: string) => void;
  onTogglePage: (page: number) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  splitEnabled: boolean;
  onSplitEnabledChange: (value: boolean) => void;
  splitRatio: number;
  onSplitRatioChange: (value: number) => void;
  highContrast: boolean;
  onHighContrastChange: (value: boolean) => void;
  upscaleEnabled: boolean;
  onUpscaleEnabledChange: (value: boolean) => void;
  units: ExtractUnit[];
  controlsDisabled: boolean;
  running: boolean;
  progressPercent: number;
  onExtract: () => void;
}

type PageStatus = 'done' | 'pending' | 'error' | 'review' | null;

function pageStatus(units: ExtractUnit[], page: number): PageStatus {
  const pageUnits = units.filter((u) => u.pageNumber === page);
  if (pageUnits.length === 0) return null;
  if (pageUnits.some((u) => u.status === 'error')) return 'error';
  if (pageUnits.some((u) => u.status === 'pending')) return 'pending';
  if (pageUnits.every((u) => u.status === 'done')) {
    return pageUnits.some((u) => u.result?.needsReview && !u.reviewed) ? 'review' : 'done';
  }
  return null;
}

export function PdfPanel(props: PdfPanelProps) {
  const {
    doc,
    fileName,
    numPages,
    loading,
    error,
    warning,
    onOpenFile,
    onClose,
    onDismissError,
    onDismissWarning,
    rangeText,
    rangeError,
    selectedPages,
    onRangeTextChange,
    onTogglePage,
    onSelectAll,
    onClearSelection,
    splitEnabled,
    onSplitEnabledChange,
    splitRatio,
    onSplitRatioChange,
    highContrast,
    onHighContrastChange,
    upscaleEnabled,
    onUpscaleEnabledChange,
    units,
    controlsDisabled,
    running,
    progressPercent,
    onExtract,
  } = props;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [activePage, setActivePage] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [activePageIsPortrait, setActivePageIsPortrait] = useState<boolean | null>(null);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});

  // PDF가 바뀌면 썸네일/미리보기를 초기화하고 썸네일을 순차 생성
  useEffect(() => {
    setThumbnails({});
    setActivePage(1);
    setPreviewUrl(null);
    if (!doc) return;
    let cancelled = false;
    void (async () => {
      for (let p = 1; p <= doc.numPages; p++) {
        if (cancelled) return;
        try {
          const url = await renderThumbnail(doc, p);
          if (cancelled) return;
          setThumbnails((prev) => ({ ...prev, [p]: url }));
        } catch {
          // 개별 썸네일 실패는 무시
        }
        await delay(0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc]);

  // 활성 페이지 큰 미리보기 (필터 적용 결과 확인용, debounce)
  useEffect(() => {
    if (!doc) {
      setPreviewUrl(null);
      setActivePageIsPortrait(null);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    setActivePageIsPortrait(null);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const canvas = await renderPageCanvas(doc, activePage, 1000, highContrast);
          if (cancelled) return;
          setActivePageIsPortrait(canvas.height > canvas.width);
          setPreviewUrl(canvasToDataUrl(canvas, 0.85));
        } catch {
          if (!cancelled) {
            setPreviewUrl(null);
            setActivePageIsPortrait(null);
          }
        } finally {
          if (!cancelled) setPreviewLoading(false);
        }
      })();
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [doc, activePage, highContrast]);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void onOpenFile(file);
  };

  const selectedSet = new Set(selectedPages);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 md:min-h-0 md:flex-1">
      {!doc ? (
        <>
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={cx(
              'flex min-h-64 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors md:flex-1',
              dragging
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700 bg-slate-950/40 hover:border-slate-500',
            )}
          >
            {loading ? (
              <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
            ) : (
              <Upload className="h-10 w-10 text-cyan-400" />
            )}
            <div>
              <p className="font-medium text-slate-200">
                {loading ? 'PDF를 여는 중...' : 'PDF 파일을 드래그하거나 탭해서 선택'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                책 스캔 PDF 전용 · 암호가 걸린 파일은 먼저 해제가 필요합니다
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm">
            <FileText className="h-4 w-4 shrink-0 text-cyan-400" />
            <span className="min-w-0 flex-1 truncate font-medium text-slate-200">{fileName}</span>
            <span className="shrink-0 text-xs text-slate-500">{numPages}쪽</span>
            <button
              type="button"
              onClick={onClose}
              disabled={running}
              className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-300 disabled:opacity-40"
              aria-label="파일 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="page-range" className="text-xs font-medium text-slate-400">
                페이지 범위
              </label>
              <input
                id="page-range"
                type="text"
                value={rangeText}
                disabled={controlsDisabled}
                onChange={(e) => onRangeTextChange(e.target.value)}
                placeholder="예: 1-5, 10, 12"
                spellCheck={false}
                className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={onSelectAll}
                disabled={controlsDisabled}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                전체 선택
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                disabled={controlsDisabled}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                전체 해제
              </button>
              <span className="ml-auto text-xs text-cyan-300">선택 {selectedPages.length}쪽</span>
            </div>
            {rangeError && <p className="mt-1.5 text-xs text-rose-400">{rangeError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Toggle
              checked={splitEnabled}
              onChange={onSplitEnabledChange}
              label="좌/우 페이지 분할"
              disabled={controlsDisabled}
            />
            <Toggle
              checked={highContrast}
              onChange={onHighContrastChange}
              label="고대비 필터"
              icon={<Contrast className="h-4 w-4 text-slate-500" />}
              disabled={controlsDisabled}
            />
            <Toggle
              checked={upscaleEnabled}
              onChange={onUpscaleEnabledChange}
              label="변환 시 1600px 확대"
              disabled={controlsDisabled}
            />
          </div>

          {splitEnabled && activePageIsPortrait && (
            <p
              className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-300"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              현재 페이지는 세로형 단일 페이지로 보입니다. 펼침 스캔이 아니면 좌/우 분할을 꺼 주세요.
            </p>
          )}

          {splitEnabled && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-2">
              <span className="shrink-0 text-xs text-slate-400">분할선</span>
              <input
                type="range"
                min={0.3}
                max={0.7}
                step={0.01}
                value={splitRatio}
                disabled={controlsDisabled}
                onChange={(e) => onSplitRatioChange(parseFloat(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-slate-700 accent-cyan-400"
              />
              <span className="w-10 shrink-0 text-right font-mono text-xs text-cyan-300">
                {Math.round(splitRatio * 100)}%
              </span>
            </div>
          )}

          <div className="relative flex min-h-44 items-center justify-center overflow-auto rounded-xl border border-slate-800 bg-slate-950/60 p-2 max-md:max-h-80 md:flex-1">
            {previewLoading && !previewUrl && (
              <Loader2 className="h-6 w-6 animate-spin text-slate-600" />
            )}
            {previewUrl && (
              <div className="relative inline-block max-h-full">
                <img
                  src={previewUrl}
                  alt={`${activePage}페이지 미리보기`}
                  className="max-h-72 w-auto max-w-full rounded-md object-contain md:max-h-full"
                />
                {splitEnabled && (
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-cyan-400/90 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
                    style={{ left: `${splitRatio * 100}%` }}
                  />
                )}
              </div>
            )}
            <span className="absolute bottom-2 right-3 rounded bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              p.{activePage}
              {highContrast ? ' · 필터 적용' : ''}
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {Array.from({ length: numPages }, (_, i) => i + 1).map((page) => {
              const selected = selectedSet.has(page);
              const status = pageStatus(units, page);
              return (
                <div key={page} className="relative w-16 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActivePage(page)}
                    className={cx(
                      'block w-full overflow-hidden rounded-md border-2 bg-slate-950 transition-colors',
                      selected ? 'border-cyan-400' : 'border-slate-700 opacity-60',
                      activePage === page && 'ring-2 ring-cyan-300/60',
                    )}
                    aria-label={`${page}페이지 크게 보기`}
                  >
                    {thumbnails[page] ? (
                      <img src={thumbnails[page]} alt="" className="h-20 w-full object-cover" />
                    ) : (
                      <div className="flex h-20 items-center justify-center">
                        <Loader2 className="h-4 w-4 animate-spin text-slate-700" />
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePage(page)}
                    disabled={controlsDisabled}
                    className={cx(
                      'absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border shadow transition-colors',
                      selected
                        ? 'border-cyan-300 bg-cyan-500 text-white'
                        : 'border-slate-600 bg-slate-800 text-slate-400 hover:bg-slate-700',
                    )}
                    aria-label={`${page}페이지 선택 ${selected ? '해제' : ''}`}
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  {status === 'done' && (
                    <CheckCircle2 className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-slate-900 text-emerald-400" />
                  )}
                  {status === 'review' && (
                    <AlertTriangle
                      className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-slate-900 text-amber-400"
                      aria-label={`${page}페이지 검수 필요`}
                    />
                  )}
                  {status === 'pending' && (
                    <Loader2 className="absolute -bottom-1 -right-1 h-4 w-4 animate-spin rounded-full bg-slate-900 text-cyan-400" />
                  )}
                  {status === 'error' && (
                    <AlertCircle className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-slate-900 text-rose-400" />
                  )}
                  <span className="mt-0.5 block text-center font-mono text-[10px] text-slate-500">
                    {page}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onExtract}
            disabled={running}
            className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {running ? `변환 중... ${progressPercent}%` : 'Markdown으로 변환'}
          </button>
        </>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={onDismissError} aria-label="오류 닫기">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {warning && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{warning}</span>
          <button type="button" onClick={onDismissWarning} aria-label="경고 닫기">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
