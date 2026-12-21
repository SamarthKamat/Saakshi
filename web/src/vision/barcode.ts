// Barcode and QR decoding on the device (ZXing, deterministic, no network).
import * as ZXns from '@zxing/library';
import type { Gray } from './sevenseg';

// ZXing ships CommonJS to Node and ESM to bundlers; take the named exports from whichever we got.
const ZX = ((ZXns as unknown as { BarcodeFormat?: unknown }).BarcodeFormat ? ZXns : (ZXns as unknown as { default: typeof ZXns }).default) as typeof ZXns;
const { BarcodeFormat, BinaryBitmap, Code128Reader, DecodeHintType, GlobalHistogramBinarizer, HybridBinarizer, QRCodeReader, RGBLuminanceSource } = ZX;

interface Reader { decode(b: InstanceType<typeof BinaryBitmap>, hints?: Map<never, never>): { getText(): string; getBarcodeFormat(): number } }

export interface BarcodeHit { text: string; format: string }

function lum(g: Gray): Uint8ClampedArray {
  if (g.data instanceof Uint8ClampedArray) return g.data;
  const out = new Uint8ClampedArray(g.width * g.height);
  for (let i = 0; i < out.length; i++) out[i] = g.data[i];
  return out;
}

function crop(g: Gray, x0: number, y0: number, x1: number, y1: number): Gray {
  const w = x1 - x0, h = y1 - y0, d = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = g.data[(y + y0) * g.width + x + x0];
  return { data: d, width: w, height: h };
}

function tryDecode(readers: Reader[], g: Gray, hints: Map<never, never>): BarcodeHit | null {
  const src = new RGBLuminanceSource(lum(g), g.width, g.height);
  for (const Bin of [HybridBinarizer, GlobalHistogramBinarizer]) {
    for (const reader of readers) {
      try {
        // the readers are used directly (not MultiFormatReader, which logs every miss)
        const r = reader.decode(new BinaryBitmap(new Bin(src)), hints);
        return { text: r.getText(), format: BarcodeFormat[r.getBarcodeFormat()] };
      } catch {
        /* not found in this pass */
      }
    }
  }
  return null;
}

/** Whole frame first, then overlapping horizontal bands (a 1D code is easier to find without clutter beside it). */
export function decodeBarcode(g: Gray): BarcodeHit | null {
  const hints = new Map<unknown, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  const readers: Reader[] = [new Code128Reader() as unknown as Reader, new QRCodeReader() as unknown as Reader];
  const passes: Gray[] = [g];
  const { width: W, height: H } = g;
  // ZXing's 1D readers lose the start pattern when other dark edges sit to its left
  // (a meter body, a label border), so also try tighter horizontal crops of each band.
  for (const m of [0.1, 0.2]) {
    const mx = Math.round(W * m);
    for (let k = 0; k < 5; k++) {
      const y0 = Math.round((k * H) / 6), y1 = Math.min(H, Math.round(((k + 2) * H) / 6));
      passes.push(crop(g, mx, y0, W - mx, y1));
    }
  }
  for (const p of passes) {
    const hit = tryDecode(readers, p, hints as Map<never, never>);
    if (hit) return hit;
  }
  return null;
}

/** "BILL|CA=GJ4471029|LOAD_KW=3.0" -> { CA: "GJ4471029", LOAD_KW: "3.0" } */
export function parseKeyValues(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of text.split(/[|;\n]/)) {
    const m = part.match(/^\s*([A-Za-z_][\w-]*)\s*[=:]\s*(.+?)\s*$/);
    if (m) out[m[1].toUpperCase()] = m[2];
  }
  return out;
}
