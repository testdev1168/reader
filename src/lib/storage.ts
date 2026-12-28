import type { ExtractionEngine, ReaderSettings } from '../types';
import { DEFAULT_VISION_MODEL, VISION_MODEL_OPTIONS } from './mistral';

const API_KEY_STORAGE = 'booktomd:mistral-api-key';
const ENGINE_STORAGE = 'booktomd:extraction-engine';
const MODEL_STORAGE = 'booktomd:mistral-model';
const READER_STORAGE = 'booktomd:reader-settings';

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  fontSize: 17,
  lineHeight: 1.8,
  theme: 'dark',
};

export function loadApiKey(): string {
  return localStorage.getItem(API_KEY_STORAGE) ?? '';
}

export function saveApiKey(key: string): void {
  if (key) localStorage.setItem(API_KEY_STORAGE, key);
  else localStorage.removeItem(API_KEY_STORAGE);
}

export function loadExtractionEngine(): ExtractionEngine {
  return localStorage.getItem(ENGINE_STORAGE) === 'vision' ? 'vision' : 'ocr';
}

export function saveExtractionEngine(engine: ExtractionEngine): void {
  localStorage.setItem(ENGINE_STORAGE, engine);
}

export function loadVisionModel(): string {
  const model = localStorage.getItem(MODEL_STORAGE);
  if (model && VISION_MODEL_OPTIONS.some((option) => option.value === model)) return model;
  return DEFAULT_VISION_MODEL;
}

export function saveVisionModel(model: string): void {
  localStorage.setItem(MODEL_STORAGE, model);
}

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(READER_STORAGE);
    if (!raw) return DEFAULT_READER_SETTINGS;
    return { ...DEFAULT_READER_SETTINGS, ...(JSON.parse(raw) as Partial<ReaderSettings>) };
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  localStorage.setItem(READER_STORAGE, JSON.stringify(settings));
}
