// PWA placeholder 아이콘 생성기 (외부 의존성 없이 PNG를 직접 인코딩)
// 실행: npm run generate:icons
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const BG = [15, 23, 42, 255];
const DOC = [226, 232, 240, 255];
const FOLD = [148, 163, 184, 255];
const LINE = [100, 116, 139, 255];
const ACCENT = [34, 211, 238, 255];

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const S = size;
  const inRect = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1;
  const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
    if (!inRect(x, y, x0, y0, x1, y1)) return false;
    const qx = x < x0 + r ? x0 + r : x >= x1 - r ? x1 - r - 1 : x;
    const qy = y < y0 + r ? y0 + r : y >= y1 - r ? y1 - r - 1 : y;
    if (qx === x && qy === y) return true;
    const dx = x - qx;
    const dy = y - qy;
    return dx * dx + dy * dy <= r * r;
  };
  const inTriangle = (x, y, ax, ay, bx, by, cx, cy) => {
    const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
    const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
    const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
  };

  // 레이아웃 (size 기준 비율)
  const doc = [0.26 * S, 0.12 * S, 0.74 * S, 0.60 * S, 0.035 * S];
  const lines = [
    [0.33 * S, 0.32 * S, 0.67 * S, 0.348 * S],
    [0.33 * S, 0.4 * S, 0.67 * S, 0.428 * S],
    [0.33 * S, 0.48 * S, 0.55 * S, 0.508 * S],
  ];

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let color = BG;
      if (inRoundRect(x, y, ...doc)) color = DOC;
      if (inTriangle(x, y, 0.6 * S, 0.12 * S, 0.74 * S, 0.12 * S, 0.74 * S, 0.26 * S)) color = BG;
      if (inTriangle(x, y, 0.6 * S, 0.12 * S, 0.6 * S, 0.26 * S, 0.74 * S, 0.26 * S)) color = FOLD;
      if (lines.some(([x0, y0, x1, y1]) => inRect(x, y, x0, y0, x1, y1))) color = LINE;
      if (inRect(x, y, 0.47 * S, 0.66 * S, 0.53 * S, 0.8 * S)) color = ACCENT;
      if (inTriangle(x, y, 0.5 * S, 0.92 * S, 0.36 * S, 0.78 * S, 0.64 * S, 0.78 * S)) color = ACCENT;
      const i = (y * S + x) * 4;
      rgba[i] = color[0];
      rgba[i + 1] = color[1];
      rgba[i + 2] = color[2];
      rgba[i + 3] = color[3];
    }
  }
  return rgba;
}

for (const size of [192, 512]) {
  const png = encodePng(size, renderIcon(size));
  const path = join(outDir, `icon-${size}.png`);
  writeFileSync(path, png);
  console.log(`generated ${path} (${png.length} bytes)`);
}
