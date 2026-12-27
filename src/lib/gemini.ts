import type { Half } from '../types';

export const DEFAULT_MODEL = 'gemini-2.5-flash';

export const MODEL_OPTIONS = [
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (권장)' },
  { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
  { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' },
];

const SYSTEM_PROMPT = `당신은 책 스캔 이미지를 읽기 편한 마크다운으로 변환하는 OCR 엔진입니다. 아래 규칙을 엄격히 따르세요.

1. 원문 유지: 내용을 요약하거나 생략하지 말고 보이는 그대로 추출합니다.
2. 책 노이즈 제거: 페이지 상·하단의 반복 머리글(책 제목, 챕터명), 쪽 번호(예: - 42 -), 손가락·그림자 등 본문과 무관한 요소는 제외합니다.
3. 문장 이어붙이기: 줄바꿈으로 중간에 끊긴 한 문장은 자연스럽게 이어 붙이고, 실제 문단이 바뀔 때만 빈 줄로 구분합니다. 하이픈(-)으로 끊긴 영단어는 하나로 합칩니다.
4. 구조 보존: 장/절 제목(#, ##), 인용구(>), 목록(-, 1.), 표(|), 코드 블록(\`\`\`)은 마크다운 문법으로 정확히 재현합니다.
5. 판독 불가: 곡면이나 빛 반사로 안 보이는 글자는 추측하지 말고 [판독 불가]로 표시합니다.
6. 출력 형식: 인사말이나 부연 설명 없이 순수 마크다운 결과만 반환합니다.`;

export class GeminiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GeminiError';
    this.status = status;
  }
}

function mapApiError(status: number, apiMessage: string): string {
  const suffix = apiMessage ? ` (${apiMessage})` : '';
  if (status === 400) return `API 키가 유효하지 않습니다. 키를 확인해 주세요.${suffix}`;
  if (status === 401 || status === 403)
    return 'API 키 권한이 없습니다. Generative Language API가 활성화된 키인지 확인해 주세요.';
  if (status === 404) return '모델을 찾을 수 없습니다. 설정에서 다른 모델을 선택해 주세요.';
  if (status === 429) return '사용량 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.';
  if (status >= 500) return 'Gemini 서버 오류가 발생했습니다. 잠시 후 재시도해 주세요.';
  return `API 오류 (HTTP ${status})${suffix}`;
}

export async function extractMarkdownFromImage(
  apiKey: string,
  model: string,
  jpegBase64: string,
  half: Half | null,
  signal: AbortSignal,
): Promise<string> {
  const hint =
    half === 'left'
      ? '이 이미지는 두 페이지 펼침 스캔의 왼쪽 절반입니다.'
      : half === 'right'
        ? '이 이미지는 두 페이지 펼침 스캔의 오른쪽 절반입니다.'
        : '이 이미지는 책 스캔 페이지입니다.';

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: 'user',
              parts: [
                { text: `${hint} 시스템 지침에 따라 마크다운으로 변환해 주세요.` },
                { inlineData: { mimeType: 'image/jpeg', data: jpegBase64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1 },
        }),
        signal,
      },
    );
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    throw new GeminiError('네트워크 오류가 발생했습니다. 인터넷 연결을 확인해 주세요.');
  }

  if (!res.ok) {
    let apiMessage = '';
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      apiMessage = body.error?.message ?? '';
    } catch {
      // 응답 본문 파싱 실패는 무시
    }
    throw new GeminiError(mapApiError(res.status, apiMessage), res.status);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) {
    throw new GeminiError('응답에서 텍스트를 찾지 못했습니다. 해당 페이지만 다시 시도해 주세요.');
  }
  return text;
}

export async function validateApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
    );
    if (res.ok) return { ok: true, message: '연결 성공! 사용 가능한 키입니다.' };
    if (res.status === 400 || res.status === 403)
      return { ok: false, message: '키가 유효하지 않거나 API가 활성화되어 있지 않습니다.' };
    return { ok: false, message: `확인 실패 (HTTP ${res.status}). 잠시 후 다시 시도해 주세요.` };
  } catch {
    return { ok: false, message: '네트워크 오류로 확인하지 못했습니다. 연결을 확인해 주세요.' };
  }
}
