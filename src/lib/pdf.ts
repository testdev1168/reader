import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ExtractUnit, RenderOptions } from '../types';

// Vite ?url import 사용 — base 경로(GitHub Pages/Netlify)와 자동 호환
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export async function loadPdfDocument(file: File): Promise<PDFDocumentProxy> {
  const data = await file.arrayBuffer();
  return pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
}

export function isPasswordError(e: unknown): boolean {
  return e instanceof Error && e.name === 'PasswordException';
}

export async function renderPageCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  targetWidth: number,
  highContrast: boolean,
  allowUpscale = true,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  try {
    const base = page.getViewport({ scale: 1 });
    const scale = targetWidth / base.width;
    const viewport = page.getViewport({ scale: allowUpscale ? scale : Math.min(1, scale) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('캔버스를 초기화할 수 없습니다.');
    await page.render({ canvasContext: ctx, viewport }).promise;
    if (highContrast) applyContrastFilter(ctx, canvas);
    return canvas;
  } finally {
    page.cleanup();
  }
}

// 고대비 + 그림자 완화: 감마 보정으로 어두운 부분 밝히기 → 대비 강화 (LUT로 고속 처리)
function applyContrastFilter(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const gamma = 0.75;
  const contrast = 1.25;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let f = 255 * Math.pow(v / 255, gamma);
    f = (f - 128) * contrast + 128 + 8;
    lut[v] = f;
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  ctx.putImageData(image, 0, 0);
}

export function splitCanvas(
  source: HTMLCanvasElement,
  ratio: number,
): { left: HTMLCanvasElement; right: HTMLCanvasElement } {
  const w = source.width;
  const h = source.height;
  const cut = Math.min(w - 1, Math.max(1, Math.round(w * ratio)));
  const make = (sx: number, sw: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('캔버스를 초기화할 수 없습니다.');
    ctx.drawImage(source, sx, 0, sw, h, 0, 0, sw, h);
    return canvas;
  };
  return { left: make(0, cut), right: make(cut, w - cut) };
}

export function canvasToJpegBase64(canvas: HTMLCanvasElement, quality = 0.92): string {
  return canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
}

export function canvasToDataUrl(canvas: HTMLCanvasElement, quality = 0.85): string {
  return canvas.toDataURL('image/jpeg', quality);
}

export async function renderThumbnail(doc: PDFDocumentProxy, pageNumber: number): Promise<string> {
  const canvas = await renderPageCanvas(doc, pageNumber, 180, false);
  return canvasToDataUrl(canvas, 0.7);
}

export interface PageCanvasCache {
  pageNumber: number;
  canvas: HTMLCanvasElement | null;
}

// 펼침 분할 시 같은 페이지를 두 번 렌더링하지 않도록 직전 페이지 캔버스 재사용
export async function renderUnitJpegBase64(
  doc: PDFDocumentProxy,
  unit: ExtractUnit,
  options: RenderOptions,
  cache: PageCanvasCache,
): Promise<string> {
  let canvas = cache.canvas;
  if (!canvas || cache.pageNumber !== unit.pageNumber) {
    canvas = await renderPageCanvas(doc, unit.pageNumber, 1600, options.highContrast, options.upscale);
    cache.pageNumber = unit.pageNumber;
    cache.canvas = canvas;
  }
  let target = canvas;
  if (unit.half) {
    const parts = splitCanvas(canvas, options.splitRatio);
    target = unit.half === 'left' ? parts.left : parts.right;
  }
  return canvasToJpegBase64(target, 0.92);
}
