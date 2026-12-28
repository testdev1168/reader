import type {
  ExtractionResult,
  OcrBlock,
  OcrPage,
  PositionedBlock,
} from '../types';

const FULL_WIDTH_RATIO = 0.72;
const LOW_CONFIDENCE_THRESHOLD = 0.8;
const VERY_LOW_CONFIDENCE_THRESHOLD = 0.6;
const IGNORED_BLOCK_TYPES = new Set(['header', 'footer']);

function compareBlocks(a: OcrBlock, b: OcrBlock): number {
  return a.topLeftY - b.topLeftY || a.topLeftX - b.topLeftX;
}

function columnFor(block: OcrBlock, pageWidth: number): PositionedBlock['column'] {
  const blockWidth = block.bottomRightX - block.topLeftX;
  if (blockWidth >= pageWidth * FULL_WIDTH_RATIO) return 'full';
  const centerX = (block.topLeftX + block.bottomRightX) / 2;
  return centerX < pageWidth / 2 ? 'left' : 'right';
}

function withReviewState(block: OcrBlock, column: PositionedBlock['column']): PositionedBlock {
  const average = block.confidence.average;
  const minimum = block.confidence.minimum;
  const lowConfidence =
    (average !== null && average < LOW_CONFIDENCE_THRESHOLD) ||
    (minimum !== null && minimum < VERY_LOW_CONFIDENCE_THRESHOLD);
  return {
    ...block,
    column,
    lowConfidence,
    needsReview: lowConfidence || (average === null && minimum === null),
  };
}

function orderSegment(segment: PositionedBlock[]): PositionedBlock[] {
  const left = segment.filter((block) => block.column === 'left').sort(compareBlocks);
  const right = segment.filter((block) => block.column === 'right').sort(compareBlocks);
  if (left.length > 0 && right.length > 0) return [...left, ...right];
  return [...segment].sort(compareBlocks);
}

function isSectionAnchor(block: PositionedBlock): boolean {
  if (block.column === 'full') return true;
  if (block.type.toLowerCase() !== 'title') return false;
  const heading = block.content.match(/^\s*(#{1,6})\s+/);
  return heading !== null && heading[1].length <= 3;
}

function orderAnchoredSegment(segment: PositionedBlock[]): PositionedBlock[] {
  const anchors = segment.filter(isSectionAnchor);
  if (anchors.length === 0) {
    const left = segment.filter((block) => block.column === 'left').sort(compareBlocks);
    const right = segment.filter((block) => block.column === 'right').sort(compareBlocks);
    if (left.length > 0 && right.length > 0) return [...left, ...right];
    return segment.sort(compareBlocks).map((block) => ({ ...block, column: 'single' }));
  }

  const hasLeftAnchor = anchors.some((block) => block.column === 'left');
  const hasRightAnchor = anchors.some((block) => block.column === 'right');
  if (hasLeftAnchor && hasRightAnchor) {
    const left = segment.filter((block) => block.column === 'left').sort(compareBlocks);
    const right = segment.filter((block) => block.column === 'right').sort(compareBlocks);
    return [...left, ...right];
  }

  const ordered: PositionedBlock[] = [];
  let remaining = segment.filter((block) => !isSectionAnchor(block));
  for (const block of anchors.sort(compareBlocks)) {
    const before = remaining.filter((candidate) => candidate.topLeftY < block.topLeftY);
    remaining = remaining.filter((candidate) => candidate.topLeftY >= block.topLeftY);
    ordered.push(...orderSegment(before), block);
  }
  ordered.push(...orderSegment(remaining));
  return ordered;
}

export function orderBlocks(blocks: OcrBlock[], pageWidth: number): PositionedBlock[] {
  if (pageWidth <= 0) {
    return blocks
      .map((block) => withReviewState(block, 'single'))
      .sort(compareBlocks);
  }
  const positioned = blocks.map((block) => withReviewState(block, columnFor(block, pageWidth)));
  const fullAnchors = positioned.filter((block) => block.column === 'full').sort(compareBlocks);
  const regular = positioned.filter((block) => block.column !== 'full');

  if (fullAnchors.length === 0) return orderAnchoredSegment(regular);

  const ordered: PositionedBlock[] = [];
  let remaining = regular;
  for (const block of fullAnchors) {
    const before = remaining.filter((candidate) => candidate.topLeftY < block.topLeftY);
    remaining = remaining.filter((candidate) => candidate.topLeftY >= block.topLeftY);
    ordered.push(...orderAnchoredSegment(before), block);
  }
  ordered.push(...orderAnchoredSegment(remaining));
  return ordered;
}

function isUsableBlock(block: OcrBlock): boolean {
  return (
    block.content.trim().length > 0 &&
    !IGNORED_BLOCK_TYPES.has(block.type.toLowerCase()) &&
    [block.topLeftX, block.topLeftY, block.bottomRightX, block.bottomRightY].every(Number.isFinite) &&
    block.bottomRightX > block.topLeftX &&
    block.bottomRightY > block.topLeftY
  );
}

function plainLength(value: string): number {
  return value.replace(/\s/g, '').length;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function averageValues(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length > 0 ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
}

function minimumValue(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length > 0 ? Math.min(...present) : null;
}

function markdownForBlock(block: PositionedBlock): string {
  const content = block.content.trim();
  if (!block.lowConfidence) return content;
  const score = block.confidence.minimum ?? block.confidence.average;
  const label = block.confidence.minimum === null ? '평균' : '최저';
  const suffix = score === null ? '' : ` ${Math.round(score * 100)}%`;
  return `${content}\n\n> [검수 필요: ${label} 신뢰도${suffix}]`;
}

export function assembleOcrPage(page: OcrPage): ExtractionResult {
  const markdown = page.markdown.trim();
  const candidates = page.blocks.filter(isUsableBlock);
  const ordered = orderBlocks(candidates, page.width);
  const blockLength = candidates.reduce((sum, block) => sum + plainLength(block.content), 0);
  const markdownLength = plainLength(markdown);
  const coverage = markdownLength === 0 ? 1 : blockLength / markdownLength;
  const hasUnsupportedContent = page.blocks.some((block) => {
    const type = block.type.toLowerCase();
    return !IGNORED_BLOCK_TYPES.has(type) && !isUsableBlock(block);
  });
  const canUseCoordinates =
    candidates.length > 0 &&
    page.width > 0 &&
    page.height > 0 &&
    !hasUnsupportedContent &&
    (markdownLength === 0 || (coverage >= 0.5 && coverage <= 2));
  const reviewReasons: string[] = [];

  if (!canUseCoordinates) {
    reviewReasons.push('좌표 블록이 부족하거나 빈 블록·표·이미지 내용이 있어 원문 Markdown을 보존했습니다.');
  }
  const lowConfidenceCount = ordered.filter((block) => block.lowConfidence).length;
  const unknownConfidenceCount = ordered.filter(
    (block) => block.confidence.average === null && block.confidence.minimum === null,
  ).length;
  if (lowConfidenceCount > 0) {
    reviewReasons.push(`낮은 신뢰도 블록 ${lowConfidenceCount}개를 검수해야 합니다.`);
  }
  if (!page.hasConfidenceScores || unknownConfidenceCount > 0) {
    reviewReasons.push('신뢰도 점수가 없거나 불완전해 원본과 대조해야 합니다.');
  }

  const assembledMarkdown = ordered.map(markdownForBlock).filter(Boolean).join('\n\n');
  const blockMinimums = ordered.map((block) => block.confidence.minimum);
  return {
    markdown: canUseCoordinates ? assembledMarkdown : markdown,
    blocks: ordered,
    layoutMode: canUseCoordinates ? 'coordinates' : 'markdown-fallback',
    needsReview: reviewReasons.length > 0,
    reviewReasons: unique(reviewReasons),
    averageConfidence: page.averageConfidence ?? averageValues(ordered.map((block) => block.confidence.average)),
    minimumConfidence: page.minimumConfidence ?? minimumValue(blockMinimums),
  };
}

export function assembleOcrPages(pages: OcrPage[]): ExtractionResult {
  if (pages.length === 0) {
    return {
      markdown: '',
      blocks: [],
      layoutMode: 'markdown-fallback',
      needsReview: true,
      reviewReasons: ['OCR 응답에 페이지가 없습니다.'],
      averageConfidence: null,
      minimumConfidence: null,
    };
  }

  const results = pages.map(assembleOcrPage);
  return {
    markdown: results.map((result) => result.markdown.trim()).filter(Boolean).join('\n\n'),
    blocks: results.flatMap((result) => result.blocks),
    layoutMode: results.every((result) => result.layoutMode === 'coordinates')
      ? 'coordinates'
      : 'markdown-fallback',
    needsReview: results.some((result) => result.needsReview),
    reviewReasons: unique(results.flatMap((result) => result.reviewReasons)),
    averageConfidence: averageValues(results.map((result) => result.averageConfidence)),
    minimumConfidence: minimumValue(results.map((result) => result.minimumConfidence)),
  };
}

export function createVisionResult(markdown: string): ExtractionResult {
  return {
    markdown: markdown.trim(),
    blocks: [],
    layoutMode: 'vision',
    needsReview: true,
    reviewReasons: ['Vision 결과는 좌표와 신뢰도 점수가 없어 원본과 대조해야 합니다.'],
    averageConfidence: null,
    minimumConfidence: null,
  };
}
