import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleOcrPage,
  assembleOcrPages,
  createVisionResult,
  orderBlocks,
} from '../src/lib/layout.ts';

let nextId = 0;

function block({
  id,
  type = 'text',
  content = '본문',
  x = 0,
  y = 0,
  width = 300,
  height = 40,
  average = 0.99,
  minimum = 0.99,
} = {}) {
  nextId += 1;
  return {
    id: id ?? `block-${nextId}`,
    type,
    content,
    topLeftX: x,
    topLeftY: y,
    bottomRightX: x + width,
    bottomRightY: y + height,
    confidence: { average, minimum, type: 0.99 },
  };
}

function page(overrides = {}) {
  return {
    index: 0,
    markdown: '',
    width: 720,
    height: 1560,
    blocks: [],
    averageConfidence: null,
    minimumConfidence: null,
    hasConfidenceScores: false,
    ...overrides,
  };
}

test('두 단 블록은 왼쪽 열을 먼저 읽고 오른쪽 열로 넘어간다', () => {
  const blocks = [
    block({ id: 'right-1', x: 400, y: 100 }),
    block({ id: 'left-2', x: 20, y: 200 }),
    block({ id: 'right-2', x: 400, y: 200 }),
    block({ id: 'left-1', x: 20, y: 100 }),
  ];
  assert.deepEqual(orderBlocks(blocks, 720).map((item) => item.id), [
    'left-1',
    'left-2',
    'right-1',
    'right-2',
  ]);
});

test('전체 너비 제목은 다음 구역의 열 순서를 분리한다', () => {
  const blocks = [
    block({ id: 'left-2', x: 20, y: 350 }),
    block({ id: 'title-2', x: 20, y: 300, width: 680 }),
    block({ id: 'right-1', x: 400, y: 120 }),
    block({ id: 'title-1', x: 20, y: 50, width: 680 }),
    block({ id: 'left-1', x: 20, y: 100 }),
    block({ id: 'right-2', x: 400, y: 370 }),
  ];
  assert.deepEqual(orderBlocks(blocks, 720).map((item) => item.id), [
    'title-1',
    'left-1',
    'right-1',
    'title-2',
    'left-2',
    'right-2',
  ]);
});

test('열 너비의 상위 제목도 다음 섹션의 경계로 사용한다', () => {
  const blocks = [
    block({ id: 'section-4', type: 'title', content: '### 4 영어 완성의 길', x: 50, y: 956, width: 131 }),
    block({ id: 'right-3', x: 358, y: 458, width: 118 }),
    block({ id: 'left-3', x: 40, y: 483, width: 286 }),
    block({ id: 'section-3', type: 'title', content: '### 3 왜 이렇게 꼬인 걸까?', x: 50, y: 409, width: 174 }),
    block({ id: 'left-4', x: 40, y: 1031, width: 286 }),
    block({ id: 'right-4', x: 358, y: 1007, width: 291 }),
    block({ id: 'sub-3', type: 'title', content: '#### 문법책의 현실', x: 40, y: 458, width: 117 }),
    block({ id: 'sub-4', type: 'title', content: '#### 5개 국어', x: 40, y: 1007, width: 196 }),
  ];
  assert.deepEqual(orderBlocks(blocks, 720).map((item) => item.id), [
    'section-3',
    'sub-3',
    'left-3',
    'right-3',
    'section-4',
    'sub-4',
    'left-4',
    'right-4',
  ]);
});

test('양쪽 열의 섹션 제목은 왼쪽 열부터 읽는다', () => {
  const blocks = [
    block({ id: 'left-title', type: 'title', content: '### 왼쪽', x: 20, y: 100 }),
    block({ id: 'left-body', x: 20, y: 150 }),
    block({ id: 'right-title', type: 'title', content: '### 오른쪽', x: 400, y: 50 }),
    block({ id: 'right-body', x: 400, y: 80 }),
  ];
  assert.deepEqual(orderBlocks(blocks, 720).map((item) => item.id), [
    'left-title',
    'left-body',
    'right-title',
    'right-body',
  ]);
});

test('전체 너비 경계 안에서도 양쪽 열의 섹션 순서를 유지한다', () => {
  const blocks = [
    block({ id: 'left-after', x: 20, y: 250 }),
    block({ id: 'divider', type: 'title', content: '## 다음', x: 20, y: 200, width: 680 }),
    block({ id: 'right-title', type: 'title', content: '### 오른쪽', x: 400, y: 50 }),
    block({ id: 'start', type: 'title', content: '# 시작', x: 20, y: 0, width: 680 }),
    block({ id: 'left-title', type: 'title', content: '### 왼쪽', x: 20, y: 100 }),
    block({ id: 'right-body', x: 400, y: 80 }),
    block({ id: 'left-body', x: 20, y: 150 }),
    block({ id: 'right-after', x: 400, y: 260 }),
  ];
  assert.deepEqual(orderBlocks(blocks, 720).map((item) => item.id), [
    'start',
    'left-title',
    'left-body',
    'right-title',
    'right-body',
    'divider',
    'left-after',
    'right-after',
  ]);
});

test('한 열만 있으면 세로 위치순을 유지한다', () => {
  const blocks = [
    block({ id: 'later', x: 30, y: 200 }),
    block({ id: 'first', x: 40, y: 100 }),
  ];
  assert.deepEqual(orderBlocks(blocks, 720).map((item) => item.id), ['first', 'later']);
});

test('좌표가 없으면 원문 Markdown을 보존하고 검수 필요로 표시한다', () => {
  const result = assembleOcrPage(page({ markdown: '원문 **그대로**' }));
  assert.equal(result.markdown, '원문 **그대로**');
  assert.equal(result.layoutMode, 'markdown-fallback');
  assert.equal(result.needsReview, true);
});

test('좌표가 잘못된 블록은 조립하지 않고 fallback한다', () => {
  const invalid = block({ content: '본문', width: 680 });
  invalid.topLeftX = Number.NaN;
  const result = assembleOcrPage(
    page({ markdown: '원문', blocks: [invalid], hasConfidenceScores: true }),
  );
  assert.equal(result.layoutMode, 'markdown-fallback');
  assert.equal(result.markdown, '원문');
});

test('유효한 블록과 잘못된 좌표 블록이 섞여도 원문 Markdown을 보존한다', () => {
  const valid = block({ content: '가'.repeat(100), y: 100, width: 680 });
  const invalid = block({ content: '중요', y: 200, width: 680 });
  invalid.topLeftX = Number.NaN;
  const markdown = `${valid.content}\n\n${invalid.content}`;
  const result = assembleOcrPage(
    page({
      markdown,
      blocks: [valid, invalid],
      hasConfidenceScores: true,
      averageConfidence: 0.99,
      minimumConfidence: 0.99,
    }),
  );
  assert.equal(result.layoutMode, 'markdown-fallback');
  assert.equal(result.markdown, markdown);
  assert.equal(result.needsReview, true);
});

test('빈 이미지 블록이 있으면 내용을 잃지 않도록 fallback한다', () => {
  const result = assembleOcrPage(
    page({
      markdown: '본문\n\n![그림](img-0.jpeg)',
      blocks: [
        block({ content: '본문', width: 680 }),
        block({ type: 'image', content: '', width: 680 }),
      ],
      hasConfidenceScores: true,
      averageConfidence: 0.99,
      minimumConfidence: 0.99,
    }),
  );
  assert.equal(result.layoutMode, 'markdown-fallback');
  assert.equal(result.markdown, '본문\n\n![그림](img-0.jpeg)');
  assert.equal(result.needsReview, true);
});

test('빈 텍스트 블록도 fallback으로 보존한다', () => {
  const result = assembleOcrPage(
    page({
      markdown: '본문',
      blocks: [block({ content: '본문', width: 680 }), block({ content: '', width: 680 })],
      hasConfidenceScores: true,
    }),
  );
  assert.equal(result.layoutMode, 'markdown-fallback');
  assert.equal(result.markdown, '본문');
});

test('내용이 있는 이미지 블록은 조립 대상에 보존한다', () => {
  const result = assembleOcrPage(
    page({
      markdown: '본문\n\n그림 설명',
      blocks: [
        block({ content: '본문', width: 680 }),
        block({ type: 'image', content: '그림 설명', y: 100, width: 680 }),
      ],
      hasConfidenceScores: true,
      averageConfidence: 0.99,
      minimumConfidence: 0.99,
    }),
  );
  assert.equal(result.layoutMode, 'coordinates');
  assert.match(result.markdown, /그림 설명/);
});

test('낮은 신뢰도 텍스트는 삭제하지 않고 검수 표시를 붙인다', () => {
  const result = assembleOcrPage(
    page({
      markdown: '본문',
      blocks: [block({ content: '본문', width: 680, average: 0.7, minimum: 0.65 })],
      hasConfidenceScores: true,
      averageConfidence: 0.7,
      minimumConfidence: 0.65,
    }),
  );
  assert.equal(result.layoutMode, 'coordinates');
  assert.match(result.markdown, /본문/);
  assert.match(result.markdown, /\[검수 필요: 최저 신뢰도 65%\]/);
  assert.equal(result.needsReview, true);
});

test('머리글 블록은 본문 조립에서 제외한다', () => {
  const result = assembleOcrPage(
    page({
      markdown: '본문',
      blocks: [
        block({ type: 'header', content: '반복 머리글', width: 680 }),
        block({ content: '본문', y: 100, width: 680 }),
      ],
      hasConfidenceScores: true,
      averageConfidence: 0.99,
      minimumConfidence: 0.99,
    }),
  );
  assert.equal(result.markdown, '본문');
  assert.equal(result.needsReview, false);
});

test('여러 페이지의 검수 상태와 신뢰도를 합친다', () => {
  const result = assembleOcrPages([
    page({ markdown: '첫 페이지' }),
    page({ index: 1, markdown: '둘째 페이지' }),
  ]);
  assert.equal(result.markdown, '첫 페이지\n\n둘째 페이지');
  assert.equal(result.layoutMode, 'markdown-fallback');
  assert.equal(result.needsReview, true);
});

test('Vision 결과는 좌표가 없으므로 항상 검수 대상으로 표시한다', () => {
  const result = createVisionResult('Vision 본문');
  assert.equal(result.layoutMode, 'vision');
  assert.equal(result.needsReview, true);
  assert.equal(result.markdown, 'Vision 본문');
});
