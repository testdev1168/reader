import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BeforeInstallPromptEvent, ExtractionEngine, ToastData, ToastType } from './types';
import { usePdf } from './hooks/usePdf';
import { useExtraction } from './hooks/useExtraction';
import { useReaderSettings } from './hooks/useReaderSettings';
import { formatPageRange, parsePageRange } from './lib/range';
import {
  loadApiKey,
  loadExtractionEngine,
  loadVisionModel,
  saveApiKey,
  saveExtractionEngine,
  saveVisionModel,
} from './lib/storage';
import { copyText, downloadTextFile, markdownFileName } from './lib/utils';
import { Header } from './components/Header';
import { PdfPanel } from './components/PdfPanel';
import { ViewerPanel } from './components/ViewerPanel';
import type { ViewerTab } from './components/ViewerPanel';
import { ApiKeyModal } from './components/ApiKeyModal';
import { BottomActionBar } from './components/BottomActionBar';
import { Toast } from './components/Toast';

export default function App() {
  const pdf = usePdf();
  const reader = useReaderSettings();
  const [apiKey, setApiKey] = useState(loadApiKey);
  const [engine, setEngine] = useState<ExtractionEngine>(loadExtractionEngine);
  const [visionModel, setVisionModel] = useState(loadVisionModel);
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [rangeText, setRangeText] = useState('');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [upscaleEnabled, setUpscaleEnabled] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [tab, setTab] = useState<ViewerTab>('preview');
  const [manualMarkdown, setManualMarkdown] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const getDoc = useCallback(() => pdf.doc, [pdf.doc]);
  const extraction = useExtraction({ getDoc, apiKey, onToast: showToast });

  const markdown = manualMarkdown ?? extraction.mergedMarkdown;

  // PDF가 바뀌면 선택 범위/변환 결과 초기화
  useEffect(() => {
    setRangeText(pdf.doc ? `1-${pdf.numPages}` : '');
    setManualMarkdown(null);
    extraction.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf.doc]);

  const parsed = useMemo(
    () => parsePageRange(rangeText, pdf.numPages || 1),
    [rangeText, pdf.numPages],
  );
  const selectedPages = parsed.pages;

  const progressPercent =
    extraction.progress.total > 0
      ? Math.round((extraction.progress.done / extraction.progress.total) * 100)
      : 0;

  const handleExtract = useCallback(() => {
    if (!apiKey) {
      showToast('API 키를 먼저 입력해 주세요.', 'error');
      setApiModalOpen(true);
      return;
    }
    if (parsed.error) {
      showToast(parsed.error, 'error');
      return;
    }
    if (parsed.pages.length === 0) {
      showToast('변환할 페이지를 선택해 주세요.', 'error');
      return;
    }
    setManualMarkdown(null);
    setTab('preview');
    void extraction.start(parsed.pages, {
      split: splitEnabled,
      splitRatio,
      highContrast,
      upscale: upscaleEnabled,
      engine,
      visionModel,
    });
  }, [
    apiKey,
    parsed,
    showToast,
    extraction,
    splitEnabled,
    splitRatio,
    highContrast,
    upscaleEnabled,
    engine,
    visionModel,
  ]);

  const handleRetry = useCallback(() => {
    setManualMarkdown(null);
    void extraction.retryFailed();
  }, [extraction]);

  const togglePage = useCallback(
    (page: number) => {
      const next = new Set(selectedPages);
      if (next.has(page)) next.delete(page);
      else next.add(page);
      setRangeText(formatPageRange(next));
    },
    [selectedPages],
  );

  const handleCopy = useCallback(async () => {
    if (!markdown.trim()) return;
    const ok = await copyText(markdown);
    showToast(ok ? '복사됨' : '복사에 실패했습니다.', ok ? 'success' : 'error');
  }, [markdown, showToast]);

  const handleDownload = useCallback(() => {
    if (!markdown.trim()) return;
    downloadTextFile(markdownFileName(pdf.fileName), markdown);
    showToast('마크다운 파일을 다운로드했습니다.', 'success');
  }, [markdown, pdf.fileName, showToast]);

  const handleShare = useCallback(async () => {
    if (!markdown.trim()) return;
    const name = markdownFileName(pdf.fileName);
    const file = new File([markdown], name, { type: 'text/markdown' });
    const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
    try {
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
    }
    const ok = await copyText(markdown);
    showToast(
      ok ? '공유를 지원하지 않아 클립보드에 복사했습니다.' : '공유에 실패했습니다.',
      ok ? 'info' : 'error',
    );
  }, [markdown, pdf.fileName, showToast]);

  const handleSaveApiKey = useCallback(
    (key: string, nextEngine: ExtractionEngine, nextVisionModel: string) => {
      setApiKey(key);
      saveApiKey(key);
      setEngine(nextEngine);
      saveExtractionEngine(nextEngine);
      setVisionModel(nextVisionModel);
      saveVisionModel(nextVisionModel);
      setApiModalOpen(false);
      showToast(
        key ? 'API 키와 추출 설정이 브라우저에 저장되었습니다.' : 'API 키를 삭제했습니다.',
        'success',
      );
    },
    [showToast],
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = useCallback(async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') showToast('앱을 설치했습니다.', 'success');
      setInstallPrompt(null);
    } else {
      showToast("브라우저 메뉴에서 '홈 화면에 추가'를 선택해 설치할 수 있습니다.", 'info');
    }
  }, [installPrompt, showToast]);

  const errorMessages = useMemo(
    () =>
      extraction.units
        .filter((u) => u.status === 'error' && u.error)
        .map((u) => `p.${u.pageNumber}${u.half ? ` (${u.half === 'left' ? '좌' : '우'})` : ''}: ${u.error}`),
    [extraction.units],
  );

  return (
    <div className="flex min-h-dvh flex-col md:h-dvh">
      <Header
        hasApiKey={!!apiKey}
        onOpenApiKey={() => setApiModalOpen(true)}
        onInstall={handleInstall}
      />
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 p-4 pb-28 md:min-h-0 md:flex-1 md:grid md:grid-cols-12 md:overflow-hidden md:p-4">
        <section className="flex flex-col md:col-span-5 md:min-h-0">
          <PdfPanel
            doc={pdf.doc}
            fileName={pdf.fileName}
            numPages={pdf.numPages}
            loading={pdf.loading}
            error={pdf.error}
            warning={pdf.warning}
            onOpenFile={pdf.openFile}
            onClose={pdf.close}
            onDismissError={pdf.dismissError}
            onDismissWarning={pdf.dismissWarning}
            rangeText={rangeText}
            rangeError={parsed.error}
            selectedPages={selectedPages}
            onRangeTextChange={setRangeText}
            onTogglePage={togglePage}
            onSelectAll={() => setRangeText(pdf.numPages ? `1-${pdf.numPages}` : '')}
            onClearSelection={() => setRangeText('')}
            splitEnabled={splitEnabled}
            onSplitEnabledChange={setSplitEnabled}
            splitRatio={splitRatio}
            onSplitRatioChange={setSplitRatio}
            highContrast={highContrast}
            onHighContrastChange={setHighContrast}
            upscaleEnabled={upscaleEnabled}
            onUpscaleEnabledChange={setUpscaleEnabled}
            units={extraction.units}
            controlsDisabled={extraction.running}
            running={extraction.running}
            progressPercent={progressPercent}
            onExtract={handleExtract}
          />
        </section>
        <section className="flex flex-col md:col-span-7 md:min-h-0">
          <ViewerPanel
            tab={tab}
            onTabChange={setTab}
            markdown={markdown}
            onMarkdownChange={(value) => setManualMarkdown(value)}
            readerSettings={reader.settings}
            onReaderSettingsChange={reader.update}
            onCycleLineHeight={reader.cycleLineHeight}
            onCopy={handleCopy}
            onDownload={handleDownload}
            onShare={handleShare}
            hasPdf={!!pdf.doc}
            running={extraction.running}
            paused={extraction.paused}
            cancelled={extraction.cancelled}
            stage={extraction.stage}
            progress={extraction.progress}
            doneCount={extraction.doneCount}
            failedCount={extraction.failedCount}
            errorMessages={errorMessages}
            units={extraction.units}
            reviewPendingCount={extraction.reviewPendingCount}
            onToggleReviewed={extraction.toggleReviewed}
            onPause={extraction.pause}
            onResume={extraction.resume}
            onCancel={extraction.cancel}
            onRetry={handleRetry}
          />
        </section>
      </main>
      {pdf.doc && (
        <BottomActionBar
          selectedCount={selectedPages.length}
          running={extraction.running}
          paused={extraction.paused}
          percent={progressPercent}
          hasMarkdown={!!markdown.trim()}
          onExtract={handleExtract}
          onPause={extraction.pause}
          onResume={extraction.resume}
          onCancel={extraction.cancel}
          onCopy={handleCopy}
          onDownload={handleDownload}
        />
      )}
      <ApiKeyModal
        open={apiModalOpen}
        apiKey={apiKey}
        engine={engine}
        visionModel={visionModel}
        onClose={() => setApiModalOpen(false)}
        onSave={handleSaveApiKey}
      />
      <Toast toast={toast} />
    </div>
  );
}
