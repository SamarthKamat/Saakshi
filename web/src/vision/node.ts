// Node helpers (tests, evaluation): decode a JPEG/PNG fixture into the same arrays the browser uses.
import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { sha256bytes } from '../engine/audit';
import { preparePixels } from './prepare';

export interface LoadedImage { rgba: Uint8Array; width: number; height: number; bytes: Uint8Array }

export function loadImage(path: string): LoadedImage {
  const bytes = new Uint8Array(readFileSync(path));
  if (path.endsWith('.png')) {
    const p = PNG.sync.read(Buffer.from(bytes));
    return { rgba: new Uint8Array(p.data), width: p.width, height: p.height, bytes };
  }
  const j = jpeg.decode(bytes, { useTArray: true });
  return { rgba: j.data, width: j.width, height: j.height, bytes };
}

/** Same pipeline as the browser: gray at full size for reading, 320 px for quality and dHash. */
export function prepare(img: LoadedImage) {
  return { ...preparePixels(img.rgba, img.width, img.height), sha256: sha256bytes(img.bytes) };
}
