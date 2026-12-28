type ImageMatrix = [number, number, number, number, number, number];

export interface ImageOperatorCodes {
  save: number;
  restore: number;
  transform: number;
  dependency: number;
  paintImage: number;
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

function matchesFullPage(
  matrix: ImageMatrix,
  imageWidth: number,
  imageHeight: number,
  view: readonly number[],
): boolean {
  if (
    view.length !== 4 ||
    !view.every((value) => Number.isFinite(value)) ||
    !Number.isFinite(imageWidth) ||
    !Number.isFinite(imageHeight) ||
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    Math.abs(matrix[1]) > MATRIX_EPSILON ||
    Math.abs(matrix[2]) > MATRIX_EPSILON ||
    matrix[0] <= 0 ||
    matrix[3] <= 0
  ) {
    return false;
  }

  const left = Math.min(view[0], view[2]);
  const right = Math.max(view[0], view[2]);
  const bottom = Math.min(view[1], view[3]);
  const top = Math.max(view[1], view[3]);
  const pageWidth = right - left;
  const pageHeight = top - bottom;
  if (pageWidth <= 0 || pageHeight <= 0) return false;

  const imageLeft = matrix[4];
  const imageBottom = matrix[5];
  const imageRight = imageLeft + matrix[0];
  const imageTop = imageBottom + matrix[3];
  const toleranceX = pageWidth * GEOMETRY_TOLERANCE;
  const toleranceY = pageHeight * GEOMETRY_TOLERANCE;
  if (
    Math.abs(imageLeft - left) > toleranceX ||
    Math.abs(imageRight - right) > toleranceX ||
    Math.abs(imageBottom - bottom) > toleranceY ||
    Math.abs(imageTop - top) > toleranceY
  ) {
    return false;
  }

  const pageRatio = pageWidth / pageHeight;
  const imageRatio = imageWidth / imageHeight;
  const ratioDifference = Math.max(pageRatio / imageRatio, imageRatio / pageRatio);
  return ratioDifference <= 1 + GEOMETRY_TOLERANCE;
}

export function findFullPageImageCandidate(
  fnArray: readonly number[],
  argsArray: readonly (readonly unknown[] | null)[],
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

  let matrix = IDENTITY_MATRIX;
  const stack: ImageMatrix[] = [];
  let candidate: FullPageImageCandidate | null = null;

  for (let index = 0; index < fnArray.length; index++) {
    const operator = fnArray[index];
    const args = argsArray[index];
    if (operator === codes.save) {
      stack.push([...matrix] as ImageMatrix);
      continue;
    }
    if (operator === codes.restore) {
      const previous = stack.pop();
      if (!previous) return null;
      matrix = previous;
      continue;
    }
    if (operator === codes.dependency) continue;
    if (operator === codes.transform) {
      if (!isMatrix(args)) return null;
      matrix = multiplyMatrices(matrix, args);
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
        !matchesFullPage(matrix, width, height, page.view)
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
