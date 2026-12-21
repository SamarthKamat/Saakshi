// Browser side of the photo pipeline: decode with the platform codec, then hand the pixels to
// the same functions the tests use (quality gate, reuse hash, barcode and display reader).
import { sha256bytes } from '../engine/audit';
import type { EvidenceReq, QualityReport, TaskPack, VisionResult } from '../engine/types';
import { readOnDevice } from '../vision/ondevice';
import { preparePixels } from '../vision/prepare';
import type { Gray } from '../vision/sevenseg';

export interface BrowserPhoto {
  name: string;
  sha256: string;
  dhash: string;
  quality: QualityReport;
  thumb: string;
  gray: Gray;
  width: number;
  height: number;
}

/** phone photos are 12 MP; 1600 px on the long side keeps barcodes readable and reading fast */
const MAX_SIDE = 1600;

export async function processPhoto(blob: Blob, name: string): Promise<BrowserPhoto> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const sha256 = sha256bytes(bytes);
  const bmp = await createImageBitmap(blob);
  const ow = bmp.width, oh = bmp.height;
  const k = Math.min(1, MAX_SIDE / Math.max(ow, oh));
  const w = Math.max(1, Math.round(ow * k)), h = Math.max(1, Math.round(oh * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const prep = preparePixels(ctx.getImageData(0, 0, w, h).data, w, h, ow, oh);
  const tw = 360, th = Math.max(1, Math.round((h * tw) / w));
  const t = document.createElement('canvas');
  t.width = tw;
  t.height = th;
  t.getContext('2d')?.drawImage(c, 0, 0, tw, th);
  return { name, sha256, dhash: prep.dhash, quality: prep.quality, thumb: t.toDataURL('image/jpeg', 0.72), gray: prep.gray, width: ow, height: oh };
}

export function readPhoto(p: BrowserPhoto, req: EvidenceReq, pack: TaskPack): VisionResult {
  return readOnDevice(p.gray, req, pack);
}

export async function fetchBlob(url: string): Promise<Blob> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  return r.blob();
}

/** let the browser paint ("Reading it now...") before a heavy synchronous read */
export const nextPaint = () => new Promise<void>((r) => setTimeout(r, 40));
