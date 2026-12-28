import type { Half, OcrBlock, OcrPage, PageImage } from '../types';

export const OCR_MODEL = 'mistral-ocr-4-1';
export const DEFAULT_VISION_MODEL = 'mistral-5-0-flash';
export const VISION_MODEL_OPTIONS = [
  { value: 'mistral-5-0-flash', label: 'Mistral 5 Flash (권장)' },
  { value: 'mistral-small-latest', label: 'Mistral Small' },
  { value: 'mistral-medium-2508', label: 'Mistral Medium 3.1' },
  { value: 'mistral-large-2512', label: 'Mistral Large 3' },
  { value: 'mistral-large-4-0', label: 'Mistral Large 4' },
];
export const OCR_TIMEOUT_MS = 45_000;
export const VISION_TIMEOUT_MS = 90_000;
export const API_KEY_TIMEOUT_MS = 10_000;

const OCR_TIMEOUT_MESSAGE =
  'Mistral OCR 응답이 45초 안에 오지 않아 요청을 취소했습니다. 네트워크 연결을 확인한 후 실패한 페이지만 다시 시도해 주세요.';
const VISION_TIMEOUT_MESSAGE =
  'Mistral Vision 응답이 90초 안에 오지 않아 요청을 취소했습니다. 네트워크 연결을 확인한 후 실패한 페이지만 다시 시도해 주세요.';
const API_KEY_TIMEOUT_MESSAGE = '연결 확인이 10초 안에 끝나지 않았습니다. 네트워크 연결을 확인한 후 다시 시도해 주세요.';
const NETWORK_ERROR_MESSAGE = '네트워크 오류가 발생했습니다. 인터넷 연결과 Mistral API 접근 가능 여부를 확인해 주세요.';

const SYSTEM_PROMPT = `당신은 책 스캔 이미지를 읽기 편한 마크다운으로 변환하는 OCR 엔진입니다. 아래 규칙을 엄격히 따르세요.

1. 원문 유지: 내용을 요약하거나 생략하지 말고 보이는 그대로 추출합니다.
2. 책 노이즈 제거: 페이지 상·하단의 반복 머리글(책 제목, 챕터명), 쪽 번호(예: - 42 -), 손가락·그림자 등 본문과 무관한 요소는 제외합니다.
3. 문장 이어붙이기: 줄바꿈으로 중간에 끊긴 한 문장은 자연스럽게 이어 붙이고, 실제 문단이 바뀔 때만 빈 줄로 구분합니다. 하이픈(-)으로 끊긴 영단어는 하나로 합칩니다.
4. 구조 보존: 장/절 제목(#, ##), 인용구(>), 목록(-, 1.), 표(|), 코드 블록(\`\`\`)은 마크다운 문법으로 정확히 재현합니다.
5. 판독 불가: 곡면이나 빛 반사로 안 보이는 글자는 추측하지 말고 [판독 불가]로 표시합니다.
6. 출력 형식: 인사말이나 부연 설명 없이 순수 마크다운 결과만 반환합니다.`;

type MistralErrorKind = 'api' | 'network' | 'timeout' | 'empty';

interface OcrResponseBlock {
  type?: string;
  content?: string | null;
  top_left_x?: number;
  top_left_y?: number;
  bottom_right_x?: number;
  bottom_right_y?: number;
  confidence_scores?: {
    average_content_confidence_score?: number | null;
    minimum_content_confidence_score?: number | null;
    block_type_confidence_score?: number | null;
  } | null;
}

interface OcrResponsePage {
  index?: number;
  markdown?: string | null;
  dimensions?: { width?: number; height?: number };
  blocks?: OcrResponseBlock[] | null;
  confidence_scores?: {
    average_page_confidence_score?: number | null;
    minimum_page_confidence_score?: number | null;
  } | null;
}

export class MistralError extends Error {
  readonly status?: number;
  readonly kind: MistralErrorKind;

  constructor(message: string, status?: number, kind: MistralErrorKind = 'api') {
    super(message);
    this.name = 'MistralError';
    this.status = status;
    this.kind = kind;
  }
}

function mapApiError(status: number, apiMessage: string): string {
  const suffix = apiMessage ? ` (${apiMessage})` : '';
  if (status === 400) return `요청 형식이나 모델 설정이 올바르지 않습니다. 모델과 이미지 형식을 확인해 주세요.${suffix}`;
  if (status === 401) return 'Mistral API 키가 유효하지 않거나 만료되었습니다. 키를 확인해 주세요.';
  if (status === 402) return 'API 크레딧 또는 결제 설정이 필요합니다. Mistral Console에서 확인해 주세요.';
  if (status === 403) return '이 모델 또는 API에 접근할 권한이 없습니다. 플랜과 키 권한을 확인해 주세요.';
  if (status === 404) return 'API 또는 모델을 찾을 수 없습니다. 모델 설정을 확인해 주세요.';
  if (status === 429) return '사용량 또는 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.';
  if (status >= 500) return 'Mistral 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  return `Mistral API 오류 (HTTP ${status})${suffix}`;
}

async function readApiError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      message?: string;
      detail?: string;
      error?: string | { message?: string };
    };
    if (typeof body.error === 'string') return body.error;
    return body.message ?? body.detail ?? body.error?.message ?? '';
  } catch {
    return '';
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function abortReason(signal: AbortSignal): Error {
  if (signal.reason instanceof Error && signal.reason.name === 'AbortError') return signal.reason;
  return new DOMException('변환이 취소되었습니다.', 'AbortError');
}

async function withTimeout<T>(
  signal: AbortSignal,
  timeoutMs: number,
  timeoutMessage: string,
  operation: (requestSignal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (signal.aborted) throw abortReason(signal);

  const controller = new AbortController();
  let timedOut = false;
  let rejectInterruption!: (reason: unknown) => void;
  const interruption = new Promise<never>((_, reject) => {
    rejectInterruption = reject;
  });
  const handleAbort = () => {
    controller.abort();
    rejectInterruption(abortReason(signal));
  };
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
    rejectInterruption(new MistralError(timeoutMessage, undefined, 'timeout'));
  }, timeoutMs);

  if (signal.aborted) handleAbort();
  else signal.addEventListener('abort', handleAbort, { once: true });

  try {
    return await Promise.race([
      Promise.resolve().then(() => operation(controller.signal)),
      interruption,
    ]);
  } catch (e) {
    if (signal.aborted) throw abortReason(signal);
    if (timedOut) throw new MistralError(timeoutMessage, undefined, 'timeout');
    if (e instanceof MistralError) throw e;
    if (isAbortError(e)) throw e;
    throw new MistralError(NETWORK_ERROR_MESSAGE, undefined, 'network');
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', handleAbort);
  }
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeBlock(block: OcrResponseBlock, pageIndex: number, blockIndex: number): OcrBlock {
  return {
    id: `p${pageIndex}-b${blockIndex}`,
    type: block.type ?? 'text',
    content: block.content ?? '',
    topLeftX: numberOrNull(block.top_left_x) ?? Number.NaN,
    topLeftY: numberOrNull(block.top_left_y) ?? Number.NaN,
    bottomRightX: numberOrNull(block.bottom_right_x) ?? Number.NaN,
    bottomRightY: numberOrNull(block.bottom_right_y) ?? Number.NaN,
    confidence: {
      average: numberOrNull(block.confidence_scores?.average_content_confidence_score),
      minimum: numberOrNull(block.confidence_scores?.minimum_content_confidence_score),
      type: numberOrNull(block.confidence_scores?.block_type_confidence_score),
    },
  };
}

function normalizePage(page: OcrResponsePage, pageIndex: number): OcrPage {
  const blocks = (page.blocks ?? []).map((block, blockIndex) => normalizeBlock(block, pageIndex, blockIndex));
  const confidence = page.confidence_scores;
  return {
    index: page.index ?? pageIndex,
    markdown: page.markdown ?? '',
    width: numberOrNull(page.dimensions?.width) ?? 0,
    height: numberOrNull(page.dimensions?.height) ?? 0,
    blocks,
    averageConfidence: numberOrNull(confidence?.average_page_confidence_score),
    minimumConfidence: numberOrNull(confidence?.minimum_page_confidence_score),
    hasConfidenceScores:
      Boolean(confidence) ||
      blocks.some(
        (block) =>
          block.confidence.average !== null ||
          block.confidence.minimum !== null ||
          block.confidence.type !== null,
      ),
  };
}

async function extractOcrPages(apiKey: string, dataUrl: string, signal: AbortSignal): Promise<OcrPage[]> {
  return withTimeout(signal, OCR_TIMEOUT_MS, OCR_TIMEOUT_MESSAGE, async (requestSignal) => {
    const res = await fetch('https://api.mistral.ai/v1/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: OCR_MODEL,
        document: {
          type: 'image_url',
          image_url: dataUrl,
        },
        include_image_base64: false,
        include_blocks: true,
        image_limit: 0,
        extract_header: true,
        extract_footer: true,
        confidence_scores_granularity: 'block',
        table_format: 'markdown',
      }),
      signal: requestSignal,
    });

    if (!res.ok) {
      throw new MistralError(mapApiError(res.status, await readApiError(res)), res.status);
    }

    const data = (await res.json()) as { pages?: OcrResponsePage[] };
    const pages = (data.pages ?? []).map(normalizePage);
    const hasText = pages.some(
      (page) => page.markdown.trim().length > 0 || page.blocks.some((block) => block.content.trim().length > 0),
    );
    if (!hasText) {
      throw new MistralError('OCR 응답에서 텍스트를 찾지 못했습니다. 해당 페이지만 다시 시도해 주세요.', undefined, 'empty');
    }
    return pages;
  });
}

export async function extractOcrPagesFromImage(
  apiKey: string,
  image: PageImage,
  signal: AbortSignal,
): Promise<OcrPage[]> {
  return extractOcrPages(apiKey, image.dataUrl, signal);
}

export async function extractMarkdownFromImage(
  apiKey: string,
  jpegBase64: string,
  signal: AbortSignal,
): Promise<string> {
  const pages = await extractOcrPages(apiKey, `data:image/jpeg;base64,${jpegBase64}`, signal);
  const markdown = pages
    .map((page) => page.markdown.trim())
    .filter(Boolean)
    .join('\n\n');
  if (!markdown) {
    throw new MistralError('OCR 응답에서 텍스트를 찾지 못했습니다. 해당 페이지만 다시 시도해 주세요.', undefined, 'empty');
  }
  return markdown;
}

async function extractVisionMarkdown(
  apiKey: string,
  model: string,
  dataUrl: string,
  half: Half | null,
  signal: AbortSignal,
): Promise<string> {
  const hint =
    half === 'left'
      ? '이 이미지는 두 페이지 펼침 스캔의 왼쪽 절반입니다.'
      : half === 'right'
        ? '이 이미지는 두 페이지 펼침 스캔의 오른쪽 절반입니다.'
        : '이 이미지는 책 스캔 페이지이며 읽기 순서가 여러 단으로 나뉘어 있을 수 있습니다. 원문의 열과 문단 흐름을 유지해 주세요.';

  return withTimeout(signal, VISION_TIMEOUT_MS, VISION_TIMEOUT_MESSAGE, async (requestSignal) => {
    const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: `${hint} 시스템 지침에 따라 마크다운으로 변환해 주세요.` },
              {
                type: 'image_url',
                image_url: dataUrl,
              },
            ],
          },
        ],
        temperature: model.startsWith('mistral-5') ? 1.0 : 0.1,
        ...(model.startsWith('mistral-5') ? { reasoning_effort: 'low' } : {}),
      }),
      signal: requestSignal,
    });

    if (!res.ok) {
      throw new MistralError(mapApiError(res.status, await readApiError(res)), res.status);
    }

    const data = (await res.json()) as {
      choices?: {
        message?: {
          content?: string | { type?: string; text?: string }[] | null;
        };
      }[];
    };
    const content = data.choices?.[0]?.message?.content;
    const text = (typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((part) => part.text ?? '').join('')
        : ''
    ).trim();
    if (!text) {
      throw new MistralError('응답에서 텍스트를 찾지 못했습니다. 해당 페이지만 다시 시도해 주세요.', undefined, 'empty');
    }
    return text;
  });
}

export async function extractMarkdownWithVisionImage(
  apiKey: string,
  model: string,
  image: PageImage,
  half: Half | null,
  signal: AbortSignal,
): Promise<string> {
  return extractVisionMarkdown(apiKey, model, image.dataUrl, half, signal);
}

export async function extractMarkdownWithVision(
  apiKey: string,
  model: string,
  jpegBase64: string,
  half: Half | null,
  signal: AbortSignal,
): Promise<string> {
  return extractVisionMarkdown(apiKey, model, `data:image/jpeg;base64,${jpegBase64}`, half, signal);
}

export async function validateApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await withTimeout(new AbortController().signal, API_KEY_TIMEOUT_MS, API_KEY_TIMEOUT_MESSAGE, async (signal) =>
      fetch('https://api.mistral.ai/v1/models', {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal,
      }),
    );
    if (res.ok) return { ok: true, message: '연결 성공! 사용 가능한 Mistral API 키입니다. 모델 접근 권한과 잔액은 변환 시 확인됩니다.' };
    if (res.status === 401) return { ok: false, message: '키가 유효하지 않거나 만료되었습니다.' };
    if (res.status === 403) return { ok: false, message: '키에 API 조회 권한이 없습니다.' };
    return { ok: false, message: `확인 실패 (HTTP ${res.status}). 잠시 후 다시 시도해 주세요.` };
  } catch (e) {
    if (e instanceof MistralError && e.kind === 'timeout') return { ok: false, message: e.message };
    return { ok: false, message: '네트워크 오류로 확인하지 못했습니다. 연결을 확인해 주세요.' };
  }
}
