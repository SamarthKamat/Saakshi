// One photo pipeline for the browser (canvas pixels) and Node (decoded fixtures): gray at full
// size for reading, a 320 px box-sampled copy for the quality gate and the reuse hash. Keeping
// this in one place means a photo gets the same verdict in the field app and in the test suite.
import { analyzePixels, resize, toGray } from '../engine/quality';
import type { QualityReport, QualityThresholds } from '../engine/types';
import type { Gray } from './sevenseg';

export interface PreparedPixels { gray: Gray; quality: QualityReport; dhash: string }

export function preparePixels(rgba: ArrayLike<number>, width: number, height: number, origW = width, origH = height, t?: QualityThresholds): PreparedPixels {
  const gray = toGray(rgba, width, height);
  const sw = 320, sh = Math.max(1, Math.round((height * 320) / width));
  const small = resize(gray, width, height, sw, sh);
  const rgbaSmall = new Uint8Array(sw * sh * 4);
  for (let i = 0; i < sw * sh; i++) { rgbaSmall[i * 4] = rgbaSmall[i * 4 + 1] = rgbaSmall[i * 4 + 2] = small[i]; rgbaSmall[i * 4 + 3] = 255; }
  const { quality, dhash } = analyzePixels(rgbaSmall, sw, sh, origW, origH, t);
  return { gray: { data: gray, width, height }, quality, dhash };
}
