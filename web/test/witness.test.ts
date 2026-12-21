// The hosted site's witness service: checkpoint comparison, parsing and the photo registry match.
import { describe, expect, it } from 'vitest';
import { auditFor } from '../src/engine/dossier';
import type { SessionEvent } from '../src/engine/types';
import {
  bestMatch, chainHeads, compareCheckpoints, parseEvents, parsePhoto, parseWitness, readBrowserId,
} from '../../site/app/src/lib/witness';

const T0 = 1_766_000_000_000;
const visit: SessionEvent[] = [
  { t: 'start', at: T0, sessionId: 'S-SM-TEST-0001', worker: { id: 'W-1', name: 'Ravi' }, lang: 'hi' },
  { t: 'utterance', at: T0 + 1000, text: 'purane meter ka number aath saat chhe do', source: 'voice', asrConfidence: 0.91 },
  { t: 'utterance', at: T0 + 2000, text: 'final reading 4521', source: 'voice', asrConfidence: 0.64 },
  { t: 'goto', at: T0 + 3000, stepId: 'install' },
  { t: 'utterance', at: T0 + 4000, text: 'naya meter laga diya', source: 'typed' },
  { t: 'escalate', at: T0 + 5000, reason: 'customer absent' },
  { t: 'exit', at: T0 + 6000 },
];

describe('witness checkpoints', () => {
  const heads = chainHeads(visit);

  it('recomputes the same chain as the device', () => {
    expect(heads).toEqual(auditFor(visit).map((e) => e.hash));
  });

  it('is unchanged by a JSON round trip and by photo previews', () => {
    const withThumb: SessionEvent[] = [...visit, {
      t: 'evidence', at: T0 + 7000,
      evidence: { id: 'ev1', reqId: 'r', stepId: 's', kind: 'photo', name: 'a.jpg', capturedAt: T0 + 7000, sha256: 'a'.repeat(64), thumb: 'data:image/jpeg;base64,AAAA' },
    } as SessionEvent];
    const sent = JSON.parse(JSON.stringify(withThumb.map((e) => (e.t === 'evidence' ? { ...e, evidence: { ...e.evidence, thumb: undefined } } : e))));
    expect(chainHeads(sent)).toEqual(auditFor(withThumb).map((e) => e.hash));
  });

  it('accepts a log that matches every checkpoint', () => {
    const rows = [3, 5, 7].map((n) => ({ n, head: heads[n - 1] }));
    const v = compareCheckpoints(heads, rows);
    expect(v).toMatchObject({ valid: true, witnessed: 3, lastCheckpoint: 7, matchedThrough: 7, head: heads[6] });
  });

  it('catches a rewrite even when every hash was recomputed', () => {
    const rows = [3, 5, 7].map((n) => ({ n, head: heads[n - 1] }));
    const forged = visit.map((e, i) => (i === 3 ? { ...e } : e)) as SessionEvent[];
    forged[4] = { ...(visit[4] as Extract<SessionEvent, { t: 'utterance' }>), text: 'naya meter nahi laga' };
    const local = auditFor(forged);
    // the forged chain is internally consistent ...
    expect(local.every((e, i) => e.prev === (i ? local[i - 1].hash : '0'.repeat(64)))).toBe(true);
    // ... but not with what the witness saw
    const v = compareCheckpoints(chainHeads(forged), rows);
    expect(v).toMatchObject({ valid: false, brokenAt: 5, matchedThrough: 3 });
  });

  it('catches a log cut short', () => {
    const rows = [3, 7].map((n) => ({ n, head: heads[n - 1] }));
    expect(compareCheckpoints(heads.slice(0, 5), rows)).toMatchObject({ valid: false, brokenAt: 7, matchedThrough: 3 });
  });

  it('reports no checkpoints as valid but unwitnessed', () => {
    expect(compareCheckpoints(heads, [])).toMatchObject({ valid: true, witnessed: 0, lastCheckpoint: 0 });
  });
});

describe('witness input', () => {
  const ok = { n: 7, head: 'b'.repeat(64), packId: 'smart-meter', source: 'live', job: 'WO-2026-118204', photos: [{ sha256: 'c'.repeat(64), dhash: 'ff00ff00ff00ff00' }] };

  it('parses a well-formed checkpoint', () => {
    expect(parseWitness(ok)).toEqual(ok);
  });

  it('rejects malformed checkpoints', () => {
    expect(parseWitness({ ...ok, head: 'xyz' })).toBeNull();
    expect(parseWitness({ ...ok, n: 0 })).toBeNull();
    expect(parseWitness({ ...ok, n: 2.5 })).toBeNull();
    expect(parseWitness({ ...ok, source: 'other' })).toBeNull();
    expect(parseWitness({ ...ok, photos: [{ sha256: 'nothex', dhash: '' }] })).toBeNull();
    expect(parseWitness({ ...ok, photos: Array.from({ length: 61 }, () => ok.photos[0]) })).toBeNull();
    expect(parseWitness(null)).toBeNull();
  });

  it('keeps labels from edited packs short and plain', () => {
    expect(parseWitness({ ...ok, job: 'नया <b>job</b>' })?.job).toBe('___ _b_job_/b_');
    expect(parseWitness({ ...ok, packId: '' })?.packId).toBe('unnamed');
  });

  it('parses event logs and rejects anything else', () => {
    expect(parseEvents({ events: visit })).toHaveLength(visit.length);
    expect(parseEvents({ events: 'no' })).toBeNull();
    expect(parseEvents({ events: [{ t: 'start' }] })).toBeNull();
    expect(parseEvents({ events: [[1, 2]] })).toBeNull();
  });
});

describe('photo registry', () => {
  const q = parsePhoto({ sha256: 'd'.repeat(64), dhash: '0f0f0f0f0f0f0f0f', sessionId: 'S-SM-NEW-1', sample: false })!;

  it('matches the same file on another job', () => {
    expect(bestMatch(q, [{ sha256: 'd'.repeat(64), dhash: '', job: 'WO-1', session_id: 'S-OLD' }])).toEqual({ job: 'WO-1', distance: 0 });
  });

  it('matches a near copy by its difference hash, never the same visit', () => {
    const near = { sha256: 'e'.repeat(64), dhash: '0f0f0f0f0f0f0f0e', job: 'WO-2', session_id: 'S-OLD' };
    expect(bestMatch(q, [near])).toEqual({ job: 'WO-2', distance: 1 });
    expect(bestMatch(q, [{ ...near, session_id: 'S-SM-NEW-1' }])).toBeNull();
    expect(bestMatch(q, [{ ...near, dhash: 'f0f0f0f0f0f0f0f0' }])).toBeNull();
  });

  it('reads only a well-formed browser id', () => {
    const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
    expect(readBrowserId(new Request('https://x.test', { headers: { cookie: `a=1; sk_browser=${id}; b=2` } }))).toBe(id);
    expect(readBrowserId(new Request('https://x.test', { headers: { cookie: 'sk_browser=1 OR 1=1' } }))).toBeNull();
    expect(readBrowserId(new Request('https://x.test'))).toBeNull();
  });
});
