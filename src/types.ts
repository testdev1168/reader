export type Half = 'left' | 'right';
export type UnitStatus = 'idle' | 'pending' | 'done' | 'error';
export type ExtractionStage = 'rendering' | 'requesting' | null;
export type ExtractionEngine = 'ocr' | 'vision';
export type LayoutMode = 'coordinates' | 'markdown-fallback' | 'vision';

export interface PageImage {
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  source: 'embedded' | 'rendered';
}

export interface ReviewImage extends PageImage {
  originalWidth: number;
  originalHeight: number;
}

export interface BlockConfidence {
  average: number | null;
  minimum: number | null;
  type: number | null;
}

export interface OcrBlock {
  id: string;
  type: string;
  content: string;
  topLeftX: number;
  topLeftY: number;
  bottomRightX: number;
  bottomRightY: number;
  confidence: BlockConfidence;
}

export interface OcrPage {
  index: number;
  markdown: string;
  width: number;
  height: number;
  blocks: OcrBlock[];
  averageConfidence: number | null;
  minimumConfidence: number | null;
  hasConfidenceScores: boolean;
}

export interface PositionedBlock extends OcrBlock {
  column: 'left' | 'right' | 'full' | 'single';
  needsReview: boolean;
  lowConfidence: boolean;
}

export interface ExtractionResult {
  markdown: string;
  blocks: PositionedBlock[];
  layoutMode: LayoutMode;
  needsReview: boolean;
  reviewReasons: string[];
  averageConfidence: number | null;
  minimumConfidence: number | null;
}

export interface ExtractUnit {
  id: string;
  pageNumber: number;
  half: Half | null;
  status: UnitStatus;
  markdown: string;
  error?: string;
  image?: ReviewImage;
  result?: ExtractionResult;
  reviewed: boolean;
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
