import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findFullPageImageCandidate,
  getReviewImageDimensions,
} from '../src/lib/image.ts';

const codes = {
  save: 1,
  restore: 2,
  transform: 3,
  dependency: 4,
  paintImage: 5,
  rectangle: 6,
  constructPath: 7,
  clip: 8,
  eoClip: 9,
  endPath: 10,
  fill: 11,
  setFillRGBColor: 12,
  setStrokeRGBColor: 13,
  setGState: 14,
};
const defaultPage = { view: [0, 0, 720, 1560], rotate: 0, userUnit: 1 };

function findCandidate(operators, page = defaultPage) {
  return findFullPageImageCandidate(
    operators.map(([operator]) => operator),
    operators.map(([, args]) => args ?? null),
    codes,
    page,
  );
}

function fullPageOperators(transform = [720, 0, 0, 1560, 0, 0], size = [720, 1560]) {
  return [
    [codes.save],
    [codes.transform, transform],
    [codes.dependency],
    [codes.paintImage, ['img_1', ...size]],
    [codes.restore],
  ];
}

function pdfiumOperators(backgroundColor = [255, 255, 255]) {
  const fullPath = () => [
    codes.constructPath,
    [[codes.rectangle], [0, 0, 720, 1560], [0, 0, 720, 1560]],
  ];
  return [
    [codes.transform, [1, 0, 0, -1, 0, 1560]],
    [codes.save],
    fullPath(),
    [codes.eoClip],
    [codes.endPath],
    [codes.setStrokeRGBColor, new Uint8ClampedArray([255, 255, 255])],
    [codes.setFillRGBColor, new Uint8ClampedArray(backgroundColor)],
    [codes.setGState, [[['BM', 'source-over'], ['ca', 1]]]],
    fullPath(),
    [codes.fill],
    [codes.save],
    [codes.transform, [720, 0, 0, -1560, 0, 1560]],
    [codes.setStrokeRGBColor, new Uint8ClampedArray([0, 0, 0])],
    [codes.setFillRGBColor, new Uint8ClampedArray([0, 0, 0])],
    [codes.dependency],
    [codes.save],
    [codes.setGState, [[['SMask', false]]]],
    [codes.paintImage, ['img_1', 720, 1560]],
    [codes.restore],
    [codes.restore],
    [codes.restore],
  ];
}

test('페이지를 정확히 덮는 단일 이미지만 내장 이미지 경로로 선택한다', () => {
  assert.deepEqual(findCandidate(fullPageOperators()), { id: 'img_1', width: 720, height: 1560 });
});

test('PDFium의 흰 배경과 이미지 설정 래퍼는 내장 이미지 경로를 유지한다', () => {
  assert.deepEqual(findCandidate(pdfiumOperators()), { id: 'img_1', width: 720, height: 1560 });
});

test('흰색이 아닌 배경 채우기는 fallback한다', () => {
  assert.equal(findCandidate(pdfiumOperators([254, 255, 255])), null);
});

test('이미지 위에 추가된 그리기는 fallback한다', () => {
  const operators = pdfiumOperators();
  const paintIndex = operators.findIndex(([operator]) => operator === codes.paintImage);
  operators.splice(
    paintIndex + 1,
    0,
    [codes.setFillRGBColor, new Uint8ClampedArray([255, 255, 255])],
    [codes.constructPath, [[codes.rectangle], [0, 0, 720, 1560], [0, 0, 720, 1560]]],
    [codes.fill],
  );
  assert.equal(findCandidate(operators), null);
});

test('같은 종횡비라도 페이지를 덮지 않는 이미지는 fallback한다', () => {
  const operators = fullPageOperators([360, 0, 0, 780, 180, 390], [360, 780]);
  assert.equal(findCandidate(operators), null);
});

test('회전하거나 기울어진 이미지 변환은 fallback한다', () => {
  const page = { view: [0, 0, 720, 720], rotate: 0, userUnit: 1 };
  const operators = fullPageOperators([0, 720, -720, 0, 720, 0], [720, 720]);
  assert.equal(findCandidate(operators, page), null);
});

test('이미지 외 벡터 연산이 있으면 fallback한다', () => {
  const operators = fullPageOperators();
  operators.splice(-1, 0, [99, []]);
  assert.equal(findCandidate(operators), null);
});

test('crop box 원점과 저장 상태가 올바르면 내장 이미지를 선택한다', () => {
  const page = { view: [10, 20, 730, 1580], rotate: 0, userUnit: 1 };
  const operators = fullPageOperators([720, 0, 0, 1560, 10, 20]);
  assert.deepEqual(findCandidate(operators, page), { id: 'img_1', width: 720, height: 1560 });
});

test('저장 상태가 닫히지 않으면 fallback한다', () => {
  const operators = fullPageOperators().slice(0, -1);
  assert.equal(findCandidate(operators), null);
});

test('검수 이미지는 원래 크기가 제한 이내면 그대로 유지한다', () => {
  assert.deepEqual(getReviewImageDimensions(720, 1560), { width: 720, height: 1560 });
});

test('큰 검수 이미지는 긴 변 1600px로 축소한다', () => {
  assert.deepEqual(getReviewImageDimensions(1600, 3466), { width: 739, height: 1600 });
  assert.deepEqual(getReviewImageDimensions(3466, 1600), { width: 1600, height: 739 });
});

test('잘못된 검수 이미지 크기는 거부한다', () => {
  assert.throws(() => getReviewImageDimensions(0, 100), /이미지 크기/);
  assert.throws(() => getReviewImageDimensions(100, 100, 0), /이미지 크기/);
});
