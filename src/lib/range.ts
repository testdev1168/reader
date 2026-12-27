export function parsePageRange(
  input: string,
  total: number,
): { pages: number[]; error: string | null } {
  const trimmed = input.trim();
  if (!trimmed) return { pages: [], error: null };
  const pages = new Set<number>();
  for (const rawPart of trimmed.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const match = part.match(/^(\d+)(?:\s*[-~]\s*(\d+))?$/);
    if (!match) {
      return { pages: [], error: `"${part}" 형식이 올바르지 않습니다. 예: 1-5, 10, 12` };
    }
    const start = parseInt(match[1], 10);
    const end = match[2] ? parseInt(match[2], 10) : start;
    if (start < 1 || end > total) {
      return { pages: [], error: `페이지 범위는 1-${total} 사이여야 합니다.` };
    }
    if (start > end) {
      return { pages: [], error: `"${part}": 시작 페이지가 끝 페이지보다 큽니다.` };
    }
    for (let p = start; p <= end; p++) pages.add(p);
  }
  return { pages: [...pages].sort((a, b) => a - b), error: null };
}

export function formatPageRange(pages: Iterable<number>): string {
  const sorted = [...pages].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}
