type ImageMatrix = [number, number, number, number, number, number];
type Bounds = [number, number, number, number];

interface GraphicsState {
  matrix: ImageMatrix;
  fillColor: number[] | null;
}

export interface ImageOperatorCodes {
  save: number;
  restore: number;
  transform: number;
  dependency: number;
  paintImage: number;
  rectangle: number;
  constructPath: number;
  clip: number;
  eoClip: number;
  endPath: number;
  fill: number;
  setFillRGBColor: number;
  setStrokeRGBColor: number;
  setGState: number;
}

export interface PageImageGeometry {
  view: readonly number[];
  rotate: number;
  userUnit: number;
}

export interface FullPageImageCandidate {
  id: string;
  width: number;
  height: number;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export const REVIEW_IMAGE_MAX_DIMENSION = 1600;

const IDENTITY_MATRIX: ImageMatrix = [1, 0, 0, 1, 0, 0];
const GEOMETRY_TOLERANCE = 0.001;
const MATRIX_EPSILON = 1e-6;

function multiplyMatrices(m1: ImageMatrix, m2: ImageMatrix): ImageMatrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function isMatrix(value: unknown): value is ImageMatrix {
  return (
    Array.isArray(value) &&
    value.length === 6 &&
    value.every((part) => typeof part === 'number' && Number.isFinite(part))
  );
}

function getPageBounds(view: readonly number[]): Bounds | null {
  if (view.length !== 4 || !view.every((value) => Number.isFinite(value))) return null;
  const bounds: Bounds = [
    Math.min(view[0], view[2]),
    Math.min(view[1], view[3]),
    Math.max(view[0], view[2]),
    Math.max(view[1], view[3]),
  ];
  return bounds[2] > bounds[0] && bounds[3] > bounds[1] ? bounds : null;
}

function getTransformedBounds(rect: readonly number[], matrix: ImageMatrix): Bounds {
  const [x, y, width, height] = rect;
  const points = [
    [x, y],
    [x + width, y],
    [x, y + height],
    [x + width, y + height],
  ];
  const transformed = points.map(([px, py]) => [
    px * matrix[0] + py * matrix[2] + matrix[4],
    px * matrix[1] + py * matrix[3] + matrix[5],
  ]);
  const xs = transformed.map(([px]) => px);
  const ys = transformed.map(([, py]) => py);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function matchesPageBounds(bounds: Bounds, view: readonly number[]): boolean {
  const page = getPageBounds(view);
  if (!page) return false;
  const pageWidth = page[2] - page[0];
  const pageHeight = page[3] - page[1];
  const toleranceX = pageWidth * GEOMETRY_TOLERANCE;
  const toleranceY = pageHeight * GEOMETRY_TOLERANCE;
  return (
    Math.abs(bounds[0] - page[0]) <= toleranceX &&
    Math.abs(bounds[1] - page[1]) <= toleranceY &&
    Math.abs(bounds[2] - page[2]) <= toleranceX &&
    Math.abs(bounds[3] - page[3]) <= toleranceY
  );
}

function matchesFullPage(
  matrix: ImageMatrix,
  imageWidth: number,
  imageHeight: number,
  view: readonly number[],
): boolean {
  const page = getPageBounds(view);
  if (
    !page ||
    !Number.isFinite(imageWidth) ||
    !Number.isFinite(imageHeight) ||
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    Math.abs(matrix[1]) > MATRIX_EPSILON ||
    Math.abs(matrix[2]) > MATRIX_EPSILON ||
    matrix[0] <= 0 ||
    matrix[3] <= 0 ||
    !matchesPageBounds(getTransformedBounds([0, 0, 1, 1], matrix), view)
  ) {
    return false;
  }

  const pageRatio = (page[2] - page[0]) / (page[3] - page[1]);
  const imageRatio = imageWidth / imageHeight;
  const ratioDifference = Math.max(pageRatio / imageRatio, imageRatio / pageRatio);
  return ratioDifference <= 1 + GEOMETRY_TOLERANCE;
}

function isFullPageRectangle(
  args: unknown,
  codes: ImageOperatorCodes,
  matrix: ImageMatrix,
  view: readonly number[],
): boolean {
  if (!Array.isArray(args) || args.length < 2) return false;
  const [operators, rect] = args;
  if (
    !Array.isArray(operators) ||
    operators.length !== 1 ||
    operators[0] !== codes.rectangle ||
    !Array.isArray(rect) ||
    rect.length !== 4 ||
    !rect.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    return false;
  }
  const [x, y, width, height] = rect;
  if (width === 0 || height === 0) return false;
  return matchesPageBounds(getTransformedBounds([x, y, width, height], matrix), view);
}

function colorValues(value: unknown): number[] | null {
  if (!Array.isArray(value) && !ArrayBuffer.isView(value)) return null;
  const values = Array.from(value as ArrayLike<number>);
  return values.length === 3 && values.every((part) => Number.isFinite(part) && part >= 0 && part <= 255)
    ? values
    : null;
}

function isSafeGState(args: unknown): boolean {
  if (!Array.isArray(args) || args.length !== 1) return false;
  const settings: unknown = args[0];
  if (!Array.isArray(settings) || settings.length === 0) return false;
  return settings.every((setting) => {
    if (!Array.isArray(setting) || setting.length !== 2) return false;
    const [key, value] = setting;
    if (key === 'BM') return value === 'source-over';
    if (key === 'ca' || key === 'CA') return value === 1;
    if (key === 'SMask') return value === false;
    return false;
  });
}

export function findFullPageImageCandidate(
  fnArray: readonly number[],
  argsArray: readonly unknown[],
  codes: ImageOperatorCodes,
  page: PageImageGeometry,
): FullPageImageCandidate | null {
  if (
    fnArray.length !== argsArray.length ||
    page.rotate !== 0 ||
    !Number.isFinite(page.userUnit) ||
    Math.abs(page.userUnit - 1) > MATRIX_EPSILON
  ) {
    return null;
  }

  let state: GraphicsState = { matrix: IDENTITY_MATRIX, fillColor: null };
  const stack: GraphicsState[] = [];
  let candidate: FullPageImageCandidate | null = null;
  let fullPagePath = false;

  for (let index = 0; index < fnArray.length; index++) {
    const operator = fnArray[index];
    const args = argsArray[index];
    if (operator === codes.save) {
      stack.push({ matrix: [...state.matrix] as ImageMatrix, fillColor: state.fillColor });
      continue;
    }
    if (operator === codes.restore) {
      const previous = stack.pop();
      if (!previous) return null;
      state = previous;
      continue;
    }
    if (operator === codes.dependency) continue;
    if (operator === codes.transform) {
      if (!isMatrix(args)) return null;
      state = { ...state, matrix: multiplyMatrices(state.matrix, args) };
      continue;
    }
    if (operator === codes.constructPath) {
      if (candidate) return null;
      fullPagePath = isFullPageRectangle(args, codes, state.matrix, page.view);
      if (!fullPagePath) return null;
      continue;
    }
    if (operator === codes.clip || operator === codes.eoClip) {
      if (candidate || !fullPagePath) return null;
      continue;
    }
    if (operator === codes.endPath) {
      fullPagePath = false;
      continue;
    }
    if (operator === codes.setFillRGBColor) {
      const fillColor = colorValues(args);
      if (!fillColor) return null;
      state = { ...state, fillColor };
      continue;
    }
    if (operator === codes.setStrokeRGBColor) {
      if (!colorValues(args)) return null;
      continue;
    }
    if (operator === codes.setGState) {
      if (!isSafeGState(args)) return null;
      continue;
    }
    if (operator === codes.fill) {
      if (candidate || !fullPagePath || !state.fillColor?.every((part) => part === 255)) return null;
      fullPagePath = false;
      continue;
    }
    if (operator === codes.paintImage) {
      if (candidate || !Array.isArray(args)) return null;
      const [id, width, height] = args;
      if (
        typeof id !== 'string' ||
        id.length === 0 ||
        typeof width !== 'number' ||
        typeof height !== 'number' ||
        !matchesFullPage(state.matrix, width, height, page.view)
      ) {
        return null;
      }
      candidate = { id, width, height };
      continue;
    }
    return null;
  }

  return candidate && stack.length === 0 ? candidate : null;
}

export function getReviewImageDimensions(
  width: number,
  height: number,
  maxDimension = REVIEW_IMAGE_MAX_DIMENSION,
): ImageDimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(maxDimension) ||
    width <= 0 ||
    height <= 0 ||
    maxDimension <= 0
  ) {
    throw new Error('이미지 크기가 올바르지 않습니다.');
  }
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
