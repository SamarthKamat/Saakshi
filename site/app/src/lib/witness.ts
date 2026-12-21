// Pure parts of the witness service: parsing, chain recomputation and checkpoint comparison.
// No bindings here, so they run in tests as they run in the Worker.
import { appendAudit, GENESIS, type AuditEntry } from "../engine/audit";
import { hamming } from "../engine/quality";
import { DUP_DISTANCE } from "../engine/session";

export const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const DHASH = /^[0-9a-f]{0,64}$/;
export const LIMITS = {
  witnessBytes: 32_000,
  photoBytes: 4_000,
  verifyBytes: 1_500_000,
  events: 5_000,
  photosPerSave: 60,
  checkpointsPerBrowser: 20_000,
  printsPerBrowser: 2_000,
};

export interface Checkpoint { n: number; head: string }
export interface WitnessVerdict {
  valid: boolean;
  head: string;
  storedHead?: string;
  brokenAt?: number;
  matchedThrough?: number;
  witnessed: number;
  lastCheckpoint: number;
  where: "server";
}

/** Compare the heads of a presented log with the checkpoints taken while it was written. */
export function compareCheckpoints(heads: string[], rows: Checkpoint[]): WitnessVerdict {
  const head = heads.length ? heads[heads.length - 1] : GENESIS;
  const sorted = [...rows].sort((a, b) => a.n - b.n);
  const last = sorted[sorted.length - 1];
  const base = { head, storedHead: last?.head, witnessed: sorted.length, lastCheckpoint: last?.n ?? 0, where: "server" as const };
  let matchedThrough = 0;
  for (const r of sorted) {
    const h = r.n >= 1 && r.n <= heads.length ? heads[r.n - 1] : null;
    if (h !== r.head) return { ...base, valid: false, brokenAt: r.n, matchedThrough };
    matchedThrough = r.n;
  }
  return { ...base, valid: true, matchedThrough };
}

export function chainHeads(events: { t: string; at: number }[]): string[] {
  const chain: AuditEntry[] = [];
  for (const e of events) appendAudit(chain, e);
  return chain.map((c) => c.hash);
}

export interface WitnessInput {
  n: number;
  head: string;
  packId: string;
  source: "live" | "demo";
  job: string;
  photos: { sha256: string; dhash: string }[];
}

export function parseWitness(v: unknown): WitnessInput | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!Number.isInteger(o.n) || (o.n as number) < 1 || (o.n as number) > LIMITS.events) return null;
  if (typeof o.head !== "string" || !HEX64.test(o.head)) return null;
  if (typeof o.packId !== "string" || o.packId.length > 200) return null;
  if (o.source !== "live" && o.source !== "demo") return null;
  if (typeof o.job !== "string" || o.job.length > 200) return null;
  const photos = Array.isArray(o.photos) ? o.photos : [];
  if (photos.length > LIMITS.photosPerSave) return null;
  const out: WitnessInput["photos"] = [];
  for (const p of photos) {
    if (!p || typeof p !== "object") return null;
    const { sha256, dhash } = p as Record<string, unknown>;
    if (typeof sha256 !== "string" || !HEX64.test(sha256)) return null;
    if (typeof dhash !== "string" || !DHASH.test(dhash)) return null;
    out.push({ sha256, dhash });
  }
  return { n: o.n as number, head: o.head, packId: label(o.packId), source: o.source, job: label(o.job), photos: out };
}

/** Pack ids and job numbers come from editable task packs: keep them short and plain. */
function label(v: string): string {
  const clean = v.replace(/[^A-Za-z0-9 ._:/()-]/g, "_").trim().slice(0, 80);
  return clean || "unnamed";
}

export function parseEvents(v: unknown): { t: string; at: number }[] | null {
  if (!v || typeof v !== "object") return null;
  const events = (v as Record<string, unknown>).events;
  if (!Array.isArray(events) || events.length > LIMITS.events) return null;
  for (const e of events) {
    if (!e || typeof e !== "object" || Array.isArray(e)) return null;
    const { t, at } = e as Record<string, unknown>;
    if (typeof t !== "string" || t.length > 40 || typeof at !== "number" || !Number.isFinite(at)) return null;
  }
  return events as { t: string; at: number }[];
}

export interface PhotoInput { sha256: string; dhash: string; sessionId: string; sample: boolean }

export function parsePhoto(v: unknown): PhotoInput | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.sha256 !== "string" || !HEX64.test(o.sha256)) return null;
  if (typeof o.dhash !== "string" || !DHASH.test(o.dhash)) return null;
  if (typeof o.sessionId !== "string" || !ID_RE.test(o.sessionId)) return null;
  return { sha256: o.sha256, dhash: o.dhash, sessionId: o.sessionId, sample: o.sample === true };
}

export interface PrintRow { sha256: string; dhash: string; job: string; session_id: string }

export function bestMatch(q: PhotoInput, rows: PrintRow[]): { job: string; distance: number } | null {
  let best: { job: string; distance: number } | null = null;
  for (const r of rows) {
    if (r.session_id === q.sessionId) continue;
    const d = r.sha256 === q.sha256 ? 0 : r.dhash && q.dhash ? hamming(r.dhash, q.dhash) : 99;
    if (d <= DUP_DISTANCE && (!best || d < best.distance)) best = { job: r.job, distance: d };
  }
  return best;
}

export function readBrowserId(request: Request): string | null {
  const raw = request.headers.get("cookie") ?? "";
  const m = raw.match(/(?:^|;\s*)sk_browser=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:;|$)/);
  return m ? m[1] : null;
}
