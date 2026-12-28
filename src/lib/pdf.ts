import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ExtractUnit, PageImage, RenderOptions, ReviewImage } from '../types';
import { findFullPageImageCandidate, getReviewImageDimensions } from './image';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

interface PdfImageObject {
  width: number;
  height: number;
  kind?: number;
  data?: Uint8ClampedArray;
  bitmap?: CanvasImageSource;
}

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

export function canvasToPngDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png');
}

export function canvasToDataUrl(canvas: HTMLCanvasElement, quality = 0.85): string {
  return canvas.toDataURL('image/jpeg', quality);
}

export async function renderThumbnail(doc: PDFDocumentProxy, pageNumber: number): Promise<string> {
  const canvas = await renderPageCanvas(doc, pageNumber, 180, false);
  return canvasToDataUrl(canvas, 0.7);
}

function getImageObject(page: PDFPageProxy, id: string): Promise<PdfImageObject | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: PdfImageObject | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 10_000);
    try {
      page.objs.get(id, (image: PdfImageObject) => finish(image));
    } catch {
      finish(null);
    }
  });
}

async function findFullPageImage(page: PDFPageProxy): Promise<PdfImageObject | null> {
  const operatorList = await page.getOperatorList();
  const candidate = findFullPageImageCandidate(
    operatorList.fnArray,
    operatorList.argsArray,
    {
      save: pdfjsLib.OPS.save,
      restore: pdfjsLib.OPS.restore,
      transform: pdfjsLib.OPS.transform,
      dependency: pdfjsLib.OPS.dependency,
      paintImage: pdfjsLib.OPS.paintImageXObject,
      rectangle: pdfjsLib.OPS.rectangle,
      constructPath: pdfjsLib.OPS.constructPath,
      clip: pdfjsLib.OPS.clip,
      eoClip: pdfjsLib.OPS.eoClip,
      endPath: pdfjsLib.OPS.endPath,
      fill: pdfjsLib.OPS.fill,
      setFillRGBColor: pdfjsLib.OPS.setFillRGBColor,
      setStrokeRGBColor: pdfjsLib.OPS.setStrokeRGBColor,
      setGState: pdfjsLib.OPS.setGState,
    },
    { view: page.view, rotate: page.rotate, userUnit: page.userUnit },
  );
  if (!candidate) return null;

  const image = await getImageObject(page, candidate.id);
  if (!image || image.width !== candidate.width || image.height !== candidate.height) return null;
  return image;
}

function drawImageObject(canvas: HTMLCanvasElement, image: PdfImageObject): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('캔버스를 초기화할 수 없습니다.');
  if (image.bitmap) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image.bitmap, 0, 0, canvas.width, canvas.height);
    return;
  }
  if (!image.data) throw new Error('PDF 이미지 데이터가 없습니다.');

  const source = document.createElement('canvas');
  source.width = image.width;
  source.height = image.height;
  const sourceCtx = source.getContext('2d');
  if (!sourceCtx) throw new Error('캔버스를 초기화할 수 없습니다.');
  const imageData = sourceCtx.createImageData(image.width, image.height);
  const output = imageData.data;
  const input = image.data;

  if (image.kind === pdfjsLib.ImageKind.RGBA_32BPP) {
    output.set(input);
  } else if (image.kind === pdfjsLib.ImageKind.RGB_24BPP) {
    for (let sourceIndex = 0, targetIndex = 0; targetIndex < output.length; sourceIndex += 3, targetIndex += 4) {
      output[targetIndex] = input[sourceIndex];
      output[targetIndex + 1] = input[sourceIndex + 1];
      output[targetIndex + 2] = input[sourceIndex + 2];
      output[targetIndex + 3] = 255;
    }
  } else if (image.kind === pdfjsLib.ImageKind.GRAYSCALE_1BPP) {
    const rowBytes = Math.ceil(image.width / 8);
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const value = (input[y * rowBytes + (x >> 3)] & (128 >> (x & 7))) !== 0 ? 255 : 0;
        const targetIndex = (y * image.width + x) * 4;
        output[targetIndex] = value;
        output[targetIndex + 1] = value;
        output[targetIndex + 2] = value;
        output[targetIndex + 3] = 255;
      }
    }
  } else {
    throw new Error('지원하지 않는 PDF 이미지 형식입니다.');
  }

  sourceCtx.putImageData(imageData, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0);
}

async function renderEmbeddedPageCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
): Promise<HTMLCanvasElement | null> {
  const page = await doc.getPage(pageNumber);
  try {
    const image = await findFullPageImage(page);
    if (!image) return null;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    drawImageObject(canvas, image);
    return canvas;
  } catch {
    return null;
  } finally {
    page.cleanup();
  }
}

export interface PageCanvasCache {
  pageNumber: number;
  canvas: HTMLCanvasElement | null;
  source?: PageImage['source'];
}

async function renderUnitCanvas(
  doc: PDFDocumentProxy,
  unit: ExtractUnit,
  options: RenderOptions,
  cache: PageCanvasCache,
): Promise<{ canvas: HTMLCanvasElement; source: PageImage['source'] }> {
  let canvas = cache.canvas;
  let source = cache.source ?? 'rendered';
  if (!canvas || cache.pageNumber !== unit.pageNumber) {
    canvas = null;
    source = 'rendered';
    if (!options.highContrast && !options.upscale && !unit.half) {
      canvas = await renderEmbeddedPageCanvas(doc, unit.pageNumber);
      if (canvas && canvas.width > 1600) {
        canvas = null;
      } else if (canvas) {
        source = 'embedded';
      }
    }
    if (!canvas) {
      canvas = await renderPageCanvas(doc, unit.pageNumber, 1600, options.highContrast, options.upscale);
    }
    cache.pageNumber = unit.pageNumber;
    cache.canvas = canvas;
    cache.source = source;
  }

  let target = canvas;
  if (unit.half) {
    const parts = splitCanvas(canvas, options.splitRatio);
    target = unit.half === 'left' ? parts.left : parts.right;
  }
  return { canvas: target, source };
}

export interface UnitImagePair {
  image: PageImage;
  reviewImage: ReviewImage;
}

function canvasToPageImage(canvas: HTMLCanvasElement, source: PageImage['source']): PageImage {
  return {
    dataUrl: canvasToPngDataUrl(canvas),
    mimeType: 'image/png',
    width: canvas.width,
    height: canvas.height,
    source,
  };
}

function createReviewImage(canvas: HTMLCanvasElement, source: PageImage['source']): ReviewImage {
  const dimensions = getReviewImageDimensions(canvas.width, canvas.height);
  const reviewCanvas = document.createElement('canvas');
  reviewCanvas.width = dimensions.width;
  reviewCanvas.height = dimensions.height;
  const ctx = reviewCanvas.getContext('2d');
  if (!ctx) throw new Error('캔버스를 초기화할 수 없습니다.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, reviewCanvas.width, reviewCanvas.height);
  ctx.drawImage(canvas, 0, 0, reviewCanvas.width, reviewCanvas.height);
  const dataUrl = canvasToDataUrl(reviewCanvas, 0.82);
  reviewCanvas.width = 0;
  reviewCanvas.height = 0;
  return {
    dataUrl,
    mimeType: 'image/jpeg',
    width: dimensions.width,
    height: dimensions.height,
    originalWidth: canvas.width,
    originalHeight: canvas.height,
    source,
  };
}

export async function renderUnitImage(
  doc: PDFDocumentProxy,
  unit: ExtractUnit,
  options: RenderOptions,
  cache: PageCanvasCache,
): Promise<PageImage> {
  const { canvas, source } = await renderUnitCanvas(doc, unit, options, cache);
  return canvasToPageImage(canvas, source);
}

export async function renderUnitImageWithReview(
  doc: PDFDocumentProxy,
  unit: ExtractUnit,
  options: RenderOptions,
  cache: PageCanvasCache,
): Promise<UnitImagePair> {
  const { canvas, source } = await renderUnitCanvas(doc, unit, options, cache);
  return {
    image: canvasToPageImage(canvas, source),
    reviewImage: createReviewImage(canvas, source),
  };
}

export async function renderUnitJpegBase64(
  doc: PDFDocumentProxy,
  unit: ExtractUnit,
  options: RenderOptions,
  cache: PageCanvasCache,
): Promise<string> {
  const { canvas } = await renderUnitCanvas(doc, unit, options, cache);
  return canvasToJpegBase64(canvas, 0.92);
}
