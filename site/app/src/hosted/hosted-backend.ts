// The hosted site keeps every visit in this browser, exactly like the standalone build, and adds an
// outside witness. Each save sends only the visit's event count and head hash (no words, photos or
// locations), which the server keeps as a checkpoint. Photo fingerprints go to a registry so a photo
// reused on another job is caught. Verifying sends the log once; the server recomputes the chain,
// compares it with every checkpoint and keeps nothing.
import type { SessionEvent } from '../engine/types';
import type { Backend, PhotoQuery, PriorMatch, SessionRecord, SessionSummary, VerifyResult } from '../ui/backend';
import { deviceBackend } from '../ui/device-backend';

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return (await res.json()) as T;
}

/** Previews never leave the browser; they are not part of the hash either. */
const withoutPreviews = (events: SessionEvent[]): SessionEvent[] =>
  events.map((e) => (e.t === 'evidence' && e.evidence.thumb ? { ...e, evidence: { ...e.evidence, thumb: undefined } } : e));

export const hostedBackend: Backend = {
  kind: 'server',

  async save(rec: SessionRecord, summary: SessionSummary) {
    await deviceBackend.save(rec, summary);
    const photos = rec.source === 'live'
      ? rec.events.flatMap((e) => (e.t === 'evidence' && !e.evidence.fixture ? [{ sha256: e.evidence.sha256, dhash: e.evidence.dhash ?? '' }] : []))
      : [];
    // the visit is already safe in the browser: a missed checkpoint must never block the worker
    await post('/api/witness/' + encodeURIComponent(rec.id), {
      n: rec.events.length,
      head: summary.head,
      packId: rec.packId,
      source: rec.source,
      job: summary.workOrder ?? summary.id,
      photos,
    }).catch(() => undefined);
  },

  list: () => deviceBackend.list(),
  load: (id: string) => deviceBackend.load(id),
  remove: (id: string) => deviceBackend.remove(id),

  async photoSeen(q: PhotoQuery): Promise<PriorMatch | null> {
    try {
      return (await post<{ match: PriorMatch | null }>('/api/photos/seen', q)).match;
    } catch {
      return deviceBackend.photoSeen(q);
    }
  },

  async verify(id: string, events?: SessionEvent[]): Promise<VerifyResult> {
    const log = events ?? (await deviceBackend.load(id))?.events ?? [];
    return post<VerifyResult>('/api/verify/' + encodeURIComponent(id), { events: withoutPreviews(log) });
  },
};
