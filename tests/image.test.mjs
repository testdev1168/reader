import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findFullPageImageCandidate,
  getReviewImageDimensions,
} from '../src/lib/image.ts';

const codes = { save: 1, restore: 2, transform: 3, dependency: 4, paintImage: 5 };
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

test('페이지를 정확히 덮는 단일 이미지만 내장 이미지 경로로 선택한다', () => {
  assert.deepEqual(findCandidate(fullPageOperators()), { id: 'img_1', width: 720, height: 1560 });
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
