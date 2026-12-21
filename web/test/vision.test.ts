import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { readFileSync } from 'node:fs';
import { hamming } from '../src/engine/quality';
import { DUP_DISTANCE } from '../src/engine/session';
import { prepare } from '../src/vision/node';
import { readOnDevice } from '../src/vision/ondevice';
import { readSevenSegment } from '../src/vision/sevenseg';
import { FIXTURES, fixture, manifest, pack } from './helpers';

const sm = pack('smart-meter-install');
const rs = pack('rooftop-solar-survey');
const packFor = (req: string) => (sm.evidence.some((e) => e.id === req) ? sm : rs);
const BAD: Record<string, string> = { 'sm_old_display_blur.jpg': 'blurred', 'sm_old_display_glare.jpg': 'glare', 'sm_old_display_dark.jpg': 'too_dark' };

describe('photo quality gate', () => {
  it.each(Object.keys(manifest))('%s gets the right verdict', (name) => {
    expect(fixture(name).quality.verdict).toBe(BAD[name] ?? 'ok');
  });
});

describe('on-device reading', () => {
  const readable = Object.entries(manifest).filter(([n, m]) => Object.keys(m.truth).length && !BAD[n]);
  it.each(readable.map(([n]) => n))('%s is read correctly', (name) => {
    const m = manifest[name];
    const pk = packFor(m.req);
    const req = pk.evidence.find((e) => e.id === m.req)!;
    const r = readOnDevice(fixture(name).gray, req, pk);
    expect(r.legible).toBe(true);
    for (const [field, truth] of Object.entries(m.truth)) {
      const got = r.readings.find((x) => x.field === field);
      expect(got, field).toBeDefined();
      if (typeof truth === 'number') expect(parseFloat(String(got!.value))).toBeCloseTo(truth, 5);
      else expect(String(got!.value)).toBe(truth);
    }
  });

  it('says so when a display cannot be read, instead of guessing', () => {
    const req = sm.evidence.find((e) => e.id === 'old_meter_display')!;
    const r = readOnDevice(fixture('sm_meter_board.jpg').gray, req, sm);
    expect(r.legible).toBe(false);
    expect(r.readings.every((x) => x.value === null || x.confidence < 0.5)).toBe(true);
  });

  it('reads the decimal point on the new meter', () => {
    const g = fixture('sm_new_meter.jpg').gray;
    const roi = sm.evidence.find((e) => e.id === 'new_meter_photo')!.display_roi;
    expect(readSevenSegment(g, roi)?.value).toBeCloseTo(0.2, 5);
  });
});

describe('photo reuse detection', () => {
  const variant = (name: string, quality: number, gain: number) => {
    const j = jpeg.decode(readFileSync(FIXTURES + name), { useTArray: true });
    for (let i = 0; i < j.data.length; i += 4) for (let k = 0; k < 3; k++) j.data[i + k] = Math.min(255, j.data[i + k] * gain);
    const bytes = new Uint8Array(jpeg.encode({ data: j.data, width: j.width, height: j.height }, quality).data);
    return prepare({ rgba: new Uint8Array(j.data), width: j.width, height: j.height, bytes });
  };

  it.each(['sm_old_label.jpg', 'sm_new_meter.jpg', 'rs_roof_overview.jpg', 'sm_ack.jpg'])('catches a re-saved, brightened copy of %s', (name) => {
    const v = variant(name, 55, 1.12);
    expect(v.sha256).not.toBe(fixture(name).sha256);
    expect(hamming(v.dhash, fixture(name).dhash)).toBeLessThanOrEqual(DUP_DISTANCE);
  });

  it.each<[string, string]>([
    ['rs_roof_overview.jpg', 'rs_roof_condition.jpg'],
    ['rs_roof_condition.jpg', 'sm_ack.jpg'],
    ['sm_old_label.jpg', 'sm_old_display.jpg'],
    ['sm_seal.jpg', 'sm_new_meter.jpg'],
  ])('does not confuse %s with %s', (a, b) => {
    expect(hamming(fixture(a).dhash, fixture(b).dhash)).toBeGreaterThan(DUP_DISTANCE);
  });
});
