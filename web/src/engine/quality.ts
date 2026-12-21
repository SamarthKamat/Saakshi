// On-device photo checks. Pure functions over pixel arrays, so they run in the browser
// (canvas ImageData) and in Node tests identically. No network, no model.
import type { QualityReport, QualityThresholds } from './types';

export function toGray(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  return g;
}

/**
 * Variance of the Laplacian (focus measure), mean brightness, and glare: the share of blown-out
 * pixels in the central area, where the subject is framed (a bright sky at the edge is not glare).
 */
export function measure(gray: Float32Array, w: number, h: number) {
  let sum = 0, sum2 = 0, n = 0, bright = 0, glare = 0, centre = 0;
  for (let i = 0; i < gray.length; i++) bright += gray[i];
  for (let y = Math.floor(h * 0.2); y < Math.ceil(h * 0.8); y++) {
    for (let x = Math.floor(w * 0.2); x < Math.ceil(w * 0.8); x++) { centre++; if (gray[y * w + x] >= 250) glare++; }
  }
  glare = centre ? glare : 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = gray[i - w] + gray[i + w] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      sum += l; sum2 += l * l; n++;
    }
  }
  const mean = n ? sum / n : 0;
  return { sharpness: n ? sum2 / n - mean * mean : 0, brightness: bright / gray.length, glare: centre ? glare / centre : 0 };
}

export const DEFAULT_QUALITY: Required<QualityThresholds> = { min_sharpness: 60, max_glare: 0.08, min_brightness: 45, max_brightness: 235, min_width: 480 };

export function judge(m: { sharpness: number; brightness: number; glare: number }, width: number, height: number, t: QualityThresholds = {}): QualityReport {
  const q = { ...DEFAULT_QUALITY, ...t };
  let verdict: QualityReport['verdict'] = 'ok';
  if (width < q.min_width) verdict = 'low_res';
  else if (m.brightness < q.min_brightness) verdict = 'too_dark';
  else if (m.glare > q.max_glare) verdict = 'glare';
  else if (m.brightness > q.max_brightness) verdict = 'too_bright';
  else if (m.sharpness < q.min_sharpness) verdict = 'blurred';
  const r = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  return { sharpness: r(m.sharpness), brightness: r(m.brightness), glare: r(m.glare, 3), width, height, verdict };
}

/** Downscale a grayscale image with box sampling. */
export function resize(gray: Float32Array, w: number, h: number, nw: number, nh: number): Float32Array {
  const out = new Float32Array(nw * nh);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor((y * h) / nh), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / nh));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor((x * w) / nw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / nw));
      let s = 0, c = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { s += gray[yy * w + xx]; c++; }
      out[y * nw + x] = s / c;
    }
  }
  return out;
}

/** 64-bit difference hash: near-identical photos (re-used evidence) have a small Hamming distance. */
/**
 * 256-bit difference hash (16 x 16 gradient signs). The common 64-bit version is too coarse for
 * low-texture photos (a plain roof and a plain slip can collide); at 256 bits, different scenes
 * sit 40+ bits apart while recompressed, rescaled or brightened copies stay under 10.
 */
export const DHASH_SIZE = 16;
export function dhash(gray: Float32Array, w: number, h: number, n = DHASH_SIZE): string {
  const s = resize(gray, w, h, n + 1, n);
  let bits = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bits += s[y * (n + 1) + x] < s[y * (n + 1) + x + 1] ? '1' : '0';
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}

/** Full analysis for an RGBA image already scaled to roughly 320 px wide. */
export function analyzePixels(rgba: ArrayLike<number>, w: number, h: number, origW: number, origH: number, t?: QualityThresholds) {
  const g = toGray(rgba, w, h);
  return { quality: judge(measure(g, w, h), origW, origH, t), dhash: dhash(g, w, h) };
}
