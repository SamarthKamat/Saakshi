// Deterministic seven-segment LCD reader (meter displays). No model: it finds the segment
// blobs, groups them into digit cells and decodes each cell from which of its 7 zones are dark.
// Works when the display fills most of the guide box; anything it cannot decode returns null
// so the copilot asks for a retake instead of guessing.

export interface Gray { data: Uint8Array | Uint8ClampedArray | Float32Array; width: number; height: number }

export interface SevenSegResult {
  text: string; // e.g. "04527" or "0000.2"
  value: number;
  confidence: number;
  digits: { x0: number; x1: number; char: string; zones: number[] }[];
  row: { top: number; bottom: number };
  box: { x0: number; y0: number; x1: number; y1: number };
}

function otsu(vals: ArrayLike<number>): number {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < vals.length; i++) hist[Math.max(0, Math.min(255, Math.round(vals[i])))]++;
  const total = vals.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

interface Blob { x0: number; y0: number; x1: number; y1: number; n: number }

function components(mask: Uint8Array, w: number, h: number): Blob[] {
  const label = new Int32Array(w * h);
  const out: Blob[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || label[i]) continue;
    const b: Blob = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    label[i] = out.length + 1;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w, y = (p - x) / w;
      b.n++;
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      const nb = [p - 1, p + 1, p - w, p + w];
      for (let k = 0; k < 4; k++) {
        const q = nb[k];
        if (q < 0 || q >= w * h) continue;
        if ((k === 0 && x === 0) || (k === 1 && x === w - 1)) continue;
        if (mask[q] && !label[q]) { label[q] = out.length + 1; stack.push(q); }
      }
    }
    out.push(b);
  }
  return out;
}

const PATTERNS: Record<string, string> = {
  abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', cdefg: '6', abc: '7', abcf: '7',
  abcdefg: '8', abcdfg: '9', abcfg: '9',
};
const ZONES: [string, number, number, number, number][] = [
  // name, x0, x1, y0, y1 (fractions of the digit cell)
  ['a', 0.3, 0.7, 0.0, 0.12],
  ['b', 0.78, 1.0, 0.16, 0.42],
  ['c', 0.78, 1.0, 0.58, 0.84],
  ['d', 0.3, 0.7, 0.88, 1.0],
  ['e', 0.0, 0.22, 0.58, 0.84],
  ['f', 0.0, 0.22, 0.16, 0.42],
  ['g', 0.3, 0.7, 0.44, 0.56],
];

/**
 * Read a seven-segment number from a grayscale image.
 * `roi` restricts the search to the guide box (fractions of the image), default: central area.
 */
export function readSevenSegment(img: Gray, roi = { x0: 0.08, y0: 0.08, x1: 0.92, y1: 0.92 }): SevenSegResult | null {
  const { width: W, height: H, data } = img;
  const bx0 = Math.floor(roi.x0 * W), by0 = Math.floor(roi.y0 * H), bx1 = Math.floor(roi.x1 * W), by1 = Math.floor(roi.y1 * H);
  const w = bx1 - bx0, h = by1 - by0;
  if (w < 40 || h < 20) return null;
  const vals = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) vals[y * w + x] = data[(y + by0) * W + (x + bx0)];
  // two-level threshold: the darkest class are the active segments; ghost segments sit between
  const t1 = otsu(vals);
  const darkVals: number[] = [];
  for (let i = 0; i < vals.length; i++) if (vals[i] <= t1) darkVals.push(vals[i]);
  const t = darkVals.length > 50 ? Math.min(t1, otsu(darkVals) + 12) : t1;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < vals.length; i++) mask[i] = vals[i] <= t ? 1 : 0;
  const blobs = components(mask, w, h).filter((b) => b.n >= 12);
  const bw = (b: Blob) => b.x1 - b.x0 + 1, bh = (b: Blob) => b.y1 - b.y0 + 1;
  // vertical segments: tall, narrow, not frame lines
  const vert = blobs.filter((b) => bh(b) >= 2.0 * bw(b) && bh(b) >= 0.06 * h && bh(b) <= 0.5 * h && b.n >= 0.45 * bw(b) * bh(b));
  if (vert.length < 2) return null;
  // the digit row is where most vertical segments live: cluster by vertical centre
  const segH = vert.map(bh).sort((a, b) => a - b)[Math.floor(vert.length / 2)];
  const centers = vert.map((b) => (b.y0 + b.y1) / 2).sort((a, b) => a - b);
  let bestTop = 0, bestCount = 0;
  // a digit has an upper and a lower row of vertical segments, about 1.4 segment heights apart
  const span = segH * 2.2;
  for (const c of centers) {
    const n = centers.filter((x) => x >= c && x <= c + span).length;
    if (n > bestCount) { bestCount = n; bestTop = c; }
  }
  const rowVert = vert.filter((b) => {
    const c = (b.y0 + b.y1) / 2;
    return c >= bestTop - 1 && c <= bestTop + span + 1 && Math.abs(bh(b) - segH) <= segH * 0.45;
  });
  if (rowVert.length < 2) return null;
  const top = Math.min(...rowVert.map((b) => b.y0)) - Math.round(segH * 0.25);
  const bottom = Math.max(...rowVert.map((b) => b.y1)) + Math.round(segH * 0.25);
  const rowH = bottom - top;
  if (rowH < 16) return null;
  // keep blobs inside the row band; split decimal points (small, square, at the baseline)
  const inRow = blobs.filter((b) => b.y0 >= top - 2 && b.y1 <= bottom + 2 && bw(b) < rowH && bh(b) < rowH * 1.1);
  const dots = inRow.filter((b) => bw(b) <= rowH * 0.2 && bh(b) <= rowH * 0.2 && Math.abs(bw(b) - bh(b)) <= Math.max(3, bw(b) * 0.5) && b.y1 >= bottom - rowH * 0.22 && b.n >= 0.6 * bw(b) * bh(b));
  const segs = inRow.filter((b) => !dots.includes(b) && (bh(b) >= rowH * 0.25 || bw(b) >= rowH * 0.18));
  if (!segs.length) return null;
  // group segments into digit columns by horizontal overlap
  const cols: { x0: number; x1: number }[] = [];
  for (const b of [...segs].sort((a, c) => a.x0 - c.x0)) {
    const last = cols[cols.length - 1];
    const gap = rowH * 0.06;
    if (last && b.x0 <= last.x1 + gap) last.x1 = Math.max(last.x1, b.x1);
    else cols.push({ x0: b.x0, x1: b.x1 });
  }
  const widths = cols.map((c) => c.x1 - c.x0 + 1).sort((a, b) => a - b);
  const cellW = widths[widths.length - 1];
  const digits: SevenSegResult['digits'] = [];
  let margins = 0;
  for (const col of cols) {
    const cw = col.x1 - col.x0 + 1;
    // every digit lights at least one right-hand segment (b or c), so the right edge anchors the cell;
    // the left edge moves for 1, 3 and 7, which have no left-hand segments
    const x0 = cw >= cellW * 0.95 ? col.x0 : col.x1 - cellW + 1;
    const zones: number[] = [];
    let on = '';
    for (const [name, zx0, zx1, zy0, zy1] of ZONES) {
      const X0 = Math.round(x0 + zx0 * cellW), X1 = Math.round(x0 + zx1 * cellW);
      const Y0 = Math.round(top + zy0 * rowH), Y1 = Math.round(top + zy1 * rowH);
      let dark = 0, n = 0;
      for (let y = Math.max(0, Y0); y < Math.min(h, Y1); y++) for (let x = Math.max(0, X0); x < Math.min(w, X1); x++) { n++; dark += mask[y * w + x]; }
      const f = n ? dark / n : 0;
      zones.push(Math.round(f * 100) / 100);
      if (f > 0.3) on += name;
      margins += Math.min(Math.abs(f - 0.3), 0.3);
    }
    const ch = PATTERNS[on];
    if (!ch) return null;
    digits.push({ x0: col.x0 + bx0, x1: col.x1 + bx0, char: ch, zones });
  }
  // place decimal points between digits
  let text = '';
  for (let i = 0; i < digits.length; i++) {
    text += digits[i].char;
    const nextX = i + 1 < digits.length ? digits[i + 1].x0 - bx0 : Infinity;
    if (dots.some((d) => d.x0 >= digits[i].x1 - bx0 - 2 && d.x1 <= nextX + 2) && i < digits.length - 1) text += '.';
  }
  const value = parseFloat(text);
  if (!Number.isFinite(value)) return null;
  const confidence = Math.round(Math.min(0.97, 0.55 + margins / (digits.length * 7 * 0.3) * 0.45) * 100) / 100;
  return { text, value, confidence, digits, row: { top: top + by0, bottom: bottom + by0 }, box: { x0: bx0, y0: by0, x1: bx1, y1: by1 } };
}
