import { useCallback, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  ExtractUnit,
  ExtractionResult,
  ExtractionStage,
  ExtractionOptions,
  ToastType,
} from '../types';
import { renderUnitImageWithReview } from '../lib/pdf';
import type { PageCanvasCache } from '../lib/pdf';
import {
  DEFAULT_VISION_MODEL,
  MistralError,
  extractMarkdownWithVisionImage,
  extractOcrPagesFromImage,
} from '../lib/mistral';
import { assembleOcrPages, createVisionResult } from '../lib/layout';
import { delay } from '../lib/utils';

interface Params {
  getDoc: () => PDFDocumentProxy | null;
  apiKey: string;
  onToast: (message: string, type?: ToastType) => void;
}

export function buildUnits(pages: number[], split: boolean): ExtractUnit[] {
  const units: ExtractUnit[] = [];
  for (const pageNumber of pages) {
    if (split) {
      for (const half of ['left', 'right'] as const) {
        units.push({
          id: `${pageNumber}-${half}`,
          pageNumber,
          half,
          status: 'idle',
          markdown: '',
          reviewed: false,
        });
      }
    } else {
      units.push({ id: `${pageNumber}`, pageNumber, half: null, status: 'idle', markdown: '', reviewed: false });
    }
  }
  return units;
}

export function mergeUnits(units: ExtractUnit[]): string {
  return units
    .filter((u) => u.status === 'done' && u.markdown.trim())
    .map((u) => u.markdown.trim())
    .join('\n\n');
}

export function useExtraction({ getDoc, apiKey, onToast }: Params) {
  const [units, setUnits] = useState<ExtractUnit[]>([]);
  const [processedCount, setProcessedCount] = useState(0);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [stage, setStage] = useState<ExtractionStage>(null);
  const controlRef = useRef({ paused: false, cancelled: false });
  const abortRef = useRef<AbortController | null>(null);
  const lastOptionsRef = useRef<ExtractionOptions | null>(null);
  const runningRef = useRef(false);
  const processedIdsRef = useRef<Set<string>>(new Set());

  const mergedMarkdown = useMemo(() => mergeUnits(units), [units]);
  const failedCount = useMemo(() => units.filter((u) => u.status === 'error').length, [units]);
  const doneCount = useMemo(() => units.filter((u) => u.status === 'done').length, [units]);
  const reviewPendingCount = useMemo(
    () => units.filter((u) => u.status === 'done' && u.result?.needsReview && !u.reviewed).length,
    [units],
  );
  const progress = useMemo(
    () => ({ done: processedCount, total: units.length }),
    [processedCount, units.length],
  );

  const patchUnit = useCallback((id: string, patch: Partial<ExtractUnit>) => {
    setUnits((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  }, []);

  const processQueue = useCallback(
    async (queue: ExtractUnit[], options: ExtractionOptions) => {
      const doc = getDoc();
      if (!doc || queue.length === 0 || runningRef.current) return;
      runningRef.current = true;
      controlRef.current = { paused: false, cancelled: false };
      setRunning(true);
      setPaused(false);
      setCancelled(false);
      setStage(null);
      const cache: PageCanvasCache = { pageNumber: -1, canvas: null };
      try {
        for (const unit of queue) {
          if (controlRef.current.cancelled) break;
          while (controlRef.current.paused && !controlRef.current.cancelled) {
            await delay(150);
          }
          if (controlRef.current.cancelled) break;
          patchUnit(unit.id, { status: 'pending', error: undefined, result: undefined, reviewed: false });
          const controller = new AbortController();
          abortRef.current = controller;
          try {
            setStage('rendering');
            const { image, reviewImage } = await renderUnitImageWithReview(doc, unit, options, cache);
            patchUnit(unit.id, { image: reviewImage });
            if (controlRef.current.cancelled) {
              patchUnit(unit.id, { status: 'idle' });
              break;
            }
            setStage('requesting');
            let result: ExtractionResult;
            if (options.engine === 'vision') {
              const markdown = await extractMarkdownWithVisionImage(
                apiKey,
                options.visionModel,
                image,
                unit.half,
                controller.signal,
              );
              result = createVisionResult(markdown);
            } else {
              const pages = await extractOcrPagesFromImage(apiKey, image, controller.signal);
              result = assembleOcrPages(pages);
            }
            if (!result.markdown.trim()) {
              throw new MistralError(
                '추출 결과에서 텍스트를 찾지 못했습니다. 해당 페이지만 다시 시도해 주세요.',
                undefined,
                'empty',
              );
            }
            patchUnit(unit.id, {
              status: 'done',
              markdown: result.markdown,
              result,
              reviewed: false,
            });
          } catch (e) {
            if (controlRef.current.cancelled) {
              patchUnit(unit.id, { status: 'idle' });
              break;
            }
            patchUnit(unit.id, {
              status: 'error',
              error: e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
            });
          } finally {
            if (!controlRef.current.cancelled && !processedIdsRef.current.has(unit.id)) {
              processedIdsRef.current.add(unit.id);
              setProcessedCount(processedIdsRef.current.size);
            }
            setStage(null);
            abortRef.current = null;
          }
        }
      } finally {
        if (cache.canvas) {
          cache.canvas.width = 0;
          cache.canvas.height = 0;
        }
        runningRef.current = false;
        setRunning(false);
        setPaused(false);
        setStage(null);
        abortRef.current = null;
      }
    },
    [getDoc, apiKey, patchUnit],
  );

  const start = useCallback(
    async (pages: number[], options: ExtractionOptions) => {
      if (runningRef.current) return;
      if (!apiKey) {
        onToast('API 키를 먼저 입력해 주세요.', 'error');
        return;
      }
      if (pages.length === 0) {
        onToast('변환할 페이지를 선택해 주세요.', 'error');
        return;
      }
      const queue = buildUnits(pages, options.split);
      lastOptionsRef.current = options;
      processedIdsRef.current.clear();
      setProcessedCount(0);
      setUnits(queue);
      await processQueue(queue, options);
    },
    [apiKey, onToast, processQueue],
  );

  const retryFailed = useCallback(async () => {
    if (runningRef.current) return;
    const failed = units.filter((u) => u.status === 'error');
    if (failed.length === 0) return;
    if (!apiKey) {
      onToast('API 키를 먼저 입력해 주세요.', 'error');
      return;
    }
    const options: ExtractionOptions = lastOptionsRef.current ?? {
      split: false,
      splitRatio: 0.5,
      highContrast: false,
      upscale: false,
      engine: 'ocr',
      visionModel: DEFAULT_VISION_MODEL,
    };
    await processQueue(failed, options);
  }, [units, apiKey, onToast, processQueue]);

  const pause = useCallback(() => {
    controlRef.current.paused = true;
    setPaused(true);
  }, []);

  const resume = useCallback(() => {
    controlRef.current.paused = false;
    setPaused(false);
  }, []);

  const cancel = useCallback(() => {
    controlRef.current.cancelled = true;
    controlRef.current.paused = false;
    abortRef.current?.abort();
    setCancelled(true);
    setStage(null);
  }, []);

  const reset = useCallback(() => {
    processedIdsRef.current.clear();
    setProcessedCount(0);
    setUnits([]);
    setCancelled(false);
    setStage(null);
    lastOptionsRef.current = null;
  }, []);

  const toggleReviewed = useCallback((id: string) => {
    setUnits((prev) => prev.map((unit) => (unit.id === id ? { ...unit, reviewed: !unit.reviewed } : unit)));
  }, []);

  return {
    units,
    running,
    paused,
    cancelled,
    stage,
    progress,
    mergedMarkdown,
    failedCount,
    doneCount,
    reviewPendingCount,
    start,
    retryFailed,
    pause,
    resume,
    cancel,
    reset,
    toggleReviewed,
  };
}
