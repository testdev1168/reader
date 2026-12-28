import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Trash2, X } from 'lucide-react';
import type { ExtractionEngine } from '../types';
import { OCR_MODEL, VISION_MODEL_OPTIONS, validateApiKey } from '../lib/mistral';
import { cx } from '../lib/utils';

interface ApiKeyModalProps {
  open: boolean;
  apiKey: string;
  engine: ExtractionEngine;
  visionModel: string;
  onClose: () => void;
  onSave: (key: string, engine: ExtractionEngine, visionModel: string) => void;
}

export function ApiKeyModal({ open, apiKey, engine, visionModel, onClose, onSave }: ApiKeyModalProps) {
  const [keyInput, setKeyInput] = useState(apiKey);
  const [engineInput, setEngineInput] = useState<ExtractionEngine>(engine);
  const [modelInput, setModelInput] = useState(visionModel);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setKeyInput(apiKey);
      setEngineInput(engine);
      setModelInput(visionModel);
      setTestResult(null);
      setShowKey(false);
    }
  }, [open, apiKey, engine, visionModel]);

  if (!open) return null;

  const handleTest = async () => {
    if (!keyInput.trim()) {
      setTestResult({ ok: false, message: 'API 키를 입력해 주세요.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const result = await validateApiKey(keyInput.trim());
    setTestResult(result);
    setTesting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <KeyRound className="h-5 w-5 text-cyan-400" />
            Mistral API 설정
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <label className="mb-1.5 block text-xs font-medium text-slate-400">API 키</label>
        <div className="relative">
          <input
            type={showKey ? 'text' : 'password'}
            value={keyInput}
            onChange={(e) => {
              setKeyInput(e.target.value);
              setTestResult(null);
            }}
            placeholder="Mistral API 키 입력"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-3 pr-10 font-mono text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-300"
            aria-label={showKey ? '키 숨기기' : '키 보기'}
          >
            {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <label htmlFor="extraction-engine" className="mb-1.5 mt-4 block text-xs font-medium text-slate-400">
          추출 엔진
        </label>
        <select
          id="extraction-engine"
          value={engineInput}
          onChange={(e) => setEngineInput(e.target.value as ExtractionEngine)}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-500"
        >
          <option value="ocr">전용 OCR</option>
          <option value="vision">Vision · 문맥 지시 적용</option>
        </select>

        {engineInput === 'ocr' ? (
          <div className="mt-3 rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5">
            <p className="text-xs font-medium text-slate-300">전용 OCR 모델</p>
            <p className="mt-1 font-mono text-[11px] text-cyan-300">{OCR_MODEL}</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              사용자 지정 프롬프트는 받지 않지만 블록 좌표와 신뢰도 점수를 함께 받아 검수에 사용합니다.
            </p>
          </div>
        ) : (
          <div className="mt-3">
            <label htmlFor="vision-model" className="mb-1.5 block text-xs font-medium text-slate-400">
              Vision 모델
            </label>
            <select
              id="vision-model"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-500"
            >
              {VISION_MODEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              원문 유지, 문단 흐름, 구조 보존, 판독 불가 표기 지시를 적용합니다.
            </p>
          </div>
        )}

        {testResult && (
          <p
            className={cx(
              'mt-3 rounded-lg border px-3 py-2 text-xs',
              testResult.ok
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300',
            )}
          >
            {testResult.message}
          </p>
        )}

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          키는 브라우저 localStorage에만 저장되며, Mistral API 호출 시에만 사용됩니다.{' '}
          <a
            href="https://console.mistral.ai/api-keys"
            target="_blank"
            rel="noreferrer"
            className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300"
          >
            Mistral Console
          </a>
          에서 발급받을 수 있습니다. 선택한 엔진만 호출하며 자동 폴백은 하지 않습니다.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          API 호출에는 과금이 발생할 수 있습니다. 전체 변환 전에 같은 페이지로 품질을 먼저 확인해 주세요. 전용 OCR은 머리글·바닥글을 본문에서 분리하고 블록 좌표·신뢰도 정보를 함께 요청합니다.
        </p>

        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            연결 테스트
          </button>
          <div className="flex-1" />
          {apiKey && (
            <button
              type="button"
              onClick={() => onSave('', engineInput, modelInput)}
              className="flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              키 삭제
            </button>
          )}
          <button
            type="button"
            onClick={() => onSave(keyInput.trim(), engineInput, modelInput)}
            className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-2 text-xs font-semibold text-white hover:from-cyan-400 hover:to-blue-400"
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
