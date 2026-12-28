export type Half = 'left' | 'right';
export type UnitStatus = 'idle' | 'pending' | 'done' | 'error';
export type ExtractionStage = 'rendering' | 'requesting' | null;
export type ExtractionEngine = 'ocr' | 'vision';

export interface ExtractUnit {
  id: string;
  pageNumber: number;
  half: Half | null;
  status: UnitStatus;
  markdown: string;
  error?: string;
}

export interface RenderOptions {
  split: boolean;
  splitRatio: number;
  highContrast: boolean;
  upscale: boolean;
}

export interface ExtractionOptions extends RenderOptions {
  engine: ExtractionEngine;
  visionModel: string;
}

export type ToastType = 'success' | 'error' | 'info';

export interface ToastData {
  id: number;
  message: string;
  type: ToastType;
}

export type ReaderTheme = 'dark' | 'sepia' | 'light';

export interface ReaderSettings {
  fontSize: number;
  lineHeight: number;
  theme: ReaderTheme;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
