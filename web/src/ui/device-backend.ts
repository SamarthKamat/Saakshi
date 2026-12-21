// On-device storage for the standalone build (no server). Same contract as the hosted API.
import { hamming } from '../engine/quality';
import { DUP_DISTANCE } from '../engine/session';
import type { Backend, PhotoQuery, PriorMatch, SessionRecord, SessionSummary } from './backend';
import { SEEDED_PRIOR_PHOTOS } from './prior-photos';

const IDX = 'saakshi.index.v1';
const REC = (id: string) => `saakshi.session.v1.${id}`;
const PHOTOS = 'saakshi.photos.v1';

interface PhotoRow { sha256: string; dhash: string; job: string; sessionId: string }

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; }
}

export const deviceBackend: Backend = {
  kind: 'device',
  async save(rec: SessionRecord, summary: SessionSummary) {
    if (!write(REC(rec.id), rec)) {
      // storage full: keep the session, drop photo thumbnails (hashes stay in the audit chain)
      const slim = { ...rec, events: rec.events.map((e) => (e.t === 'evidence' ? { ...e, evidence: { ...e.evidence, thumb: undefined } } : e)) };
      write(REC(rec.id), slim);
    }
    const idx = read<SessionSummary[]>(IDX, []).filter((s) => s.id !== summary.id);
    idx.unshift(summary);
    write(IDX, idx.slice(0, 60));
    if (rec.source === 'live') {
      const rows = read<PhotoRow[]>(PHOTOS, []);
      for (const e of rec.events) {
        if (e.t !== 'evidence' || e.evidence.fixture) continue;
        if (!rows.some((r) => r.sha256 === e.evidence.sha256)) rows.push({ sha256: e.evidence.sha256, dhash: e.evidence.dhash ?? '', job: summary.workOrder ?? summary.id, sessionId: rec.id });
      }
      write(PHOTOS, rows.slice(-400));
    }
  },
  async list() {
    return read<SessionSummary[]>(IDX, []);
  },
  async load(id: string) {
    return read<SessionRecord | null>(REC(id), null);
  },
  async remove(id: string) {
    try { localStorage.removeItem(REC(id)); } catch { /* ignore */ }
    write(IDX, read<SessionSummary[]>(IDX, []).filter((s) => s.id !== id));
  },
  async photoSeen(q: PhotoQuery): Promise<PriorMatch | null> {
    const rows: PhotoRow[] = [...SEEDED_PRIOR_PHOTOS, ...(q.sample ? [] : read<PhotoRow[]>(PHOTOS, []))];
    let best: PriorMatch | null = null;
    for (const r of rows) {
      if (r.sessionId === q.sessionId) continue;
      const d = r.sha256 === q.sha256 ? 0 : r.dhash && q.dhash ? hamming(r.dhash, q.dhash) : 99;
      if (d <= DUP_DISTANCE && (!best || d < best.distance)) best = { job: r.job, distance: d };
    }
    return best;
  },
};
