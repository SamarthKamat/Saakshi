// Claude in the web app. Every call goes to the Saakshi Claude service (ai/ in the repository),
// which holds the API key; the browser never sees it. Built with VITE_AI_URL pointing at that
// service. Without it, every Claude feature stays hidden and the app works exactly as before.
import { useEffect, useSyncExternalStore } from 'react';
import type { EvidenceReq, FieldDef, Lang } from '../engine/types';
import type { ClaudePhotoAnswer } from '../vision/merge';

const BASE = String(import.meta.env.VITE_AI_URL ?? '').trim().replace(/\/+$/, '');

export type ClaudeState = 'off' | 'waking' | 'ready' | 'no_key' | 'down';
export interface ClaudeStatus { state: ClaudeState; model?: string }

let status: ClaudeStatus = { state: BASE ? 'waking' : 'off' };
let probing: Promise<ClaudeStatus> | null = null;
let probedAt = 0;
const listeners = new Set<() => void>();
const set = (s: ClaudeStatus) => { status = s; for (const f of listeners) f(); };

export const claudeBuilt = () => !!BASE;
export const claudeReady = () => status.state === 'ready';
export const claudeModelName = (id?: string) => (id ?? status.model ?? 'Claude').replace(/^claude-/, 'Claude ').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/-(\d+)$/, ' $1').replace(/\bopus\b/, 'Opus').replace(/\bsonnet\b/, 'Sonnet').replace(/\bhaiku\b/, 'Haiku');

export class ClaudeError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function timed(url: string, init: RequestInit, ms: number, outer?: AbortSignal): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  const stop = () => ctl.abort();
  outer?.addEventListener('abort', stop);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } catch (e) {
    if (outer?.aborted) throw new ClaudeError('aborted', 'Cancelled.');
    if (ctl.signal.aborted) throw new ClaudeError('timeout', 'Claude took too long to answer.');
    throw new ClaudeError('network', 'Could not reach the Claude service.');
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', stop);
  }
}

/** Ask the service whether Claude is set up. Render's free instances sleep, so the first call may take up to a minute. */
export function probeClaude(force = false): Promise<ClaudeStatus> {
  if (!BASE) return Promise.resolve(status);
  if (probing) return probing;
  if (!force && status.state !== 'waking' && Date.now() - probedAt < 60_000) return Promise.resolve(status);
  probing = (async () => {
    for (let i = 0; i < 5; i++) {
      try {
        const r = await timed(`${BASE}/health`, {}, 30_000);
        if (r.ok) {
          const j = (await r.json()) as { claude?: boolean; model?: string };
          set({ state: j.claude ? 'ready' : 'no_key', model: j.model });
          return status;
        }
      } catch { /* still waking up */ }
      if (status.state !== 'waking') set({ state: 'waking', model: status.model });
      await sleep(3000);
    }
    set({ state: 'down', model: status.model });
    return status;
  })().finally(() => { probing = null; probedAt = Date.now(); });
  return probing;
}

export function useClaude(): ClaudeStatus {
  const s = useSyncExternalStore(
    (f) => { listeners.add(f); return () => { listeners.delete(f); }; },
    () => status,
    () => status,
  );
  useEffect(() => { void probeClaude(); }, []);
  return s;
}

async function postJson<T>(path: string, body: unknown, ms: number, signal?: AbortSignal): Promise<T> {
  if (!BASE) throw new ClaudeError('off', 'Claude is not connected in this build.');
  const r = await timed(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, ms, signal);
  const j = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!r.ok) {
    if (j.error === 'claude_not_configured') set({ state: 'no_key', model: status.model });
    throw new ClaudeError(j.error ?? 'error', j.message ?? `The Claude service answered ${r.status}.`);
  }
  if (status.state !== 'ready') set({ state: 'ready', model: status.model });
  return j as T;
}

/** Server-sent events from the service: one JSON object per event. */
async function* postStream(path: string, body: unknown, signal?: AbortSignal): AsyncGenerator<Record<string, unknown>> {
  if (!BASE) throw new ClaudeError('off', 'Claude is not connected in this build.');
  const r = await timed(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 120_000, signal);
  if (!r.ok || !r.body) {
    const j = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
    if (j.error === 'claude_not_configured') set({ state: 'no_key', model: status.model });
    throw new ClaudeError(j.error ?? 'error', j.message ?? `The Claude service answered ${r.status}.`);
  }
  if (status.state !== 'ready') set({ state: 'ready', model: status.model });
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  // The service sends a heartbeat every 15 s, so a minute of silence means the connection is gone.
  let stalled = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const watch = () => { clearTimeout(idle); idle = setTimeout(() => { stalled = true; void reader.cancel().catch(() => {}); }, 60_000); };
  const stop = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', stop);
  watch();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      watch();
      buf += dec.decode(value, { stream: true });
      let cut: number;
      while ((cut = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        for (const line of chunk.split('\n')) if (line.startsWith('data: ')) yield JSON.parse(line.slice(6)) as Record<string, unknown>;
      }
    }
  } finally {
    clearTimeout(idle);
    signal?.removeEventListener('abort', stop);
    reader.releaseLock();
  }
  if (signal?.aborted) throw new ClaudeError('aborted', 'Cancelled.');
  if (stalled) throw new ClaudeError('timeout', 'The connection to Claude went quiet.');
}

// ---------------------------------------------------------------------------
// What the app asks Claude
// ---------------------------------------------------------------------------

export function fieldForClaude(f: FieldDef) {
  return {
    id: f.id, label: f.label.en, label_hi: f.label.hi, type: f.type, unit: f.unit,
    options: f.options?.map((o) => ({ value: o.value, label: o.label.en })),
    min: f.min, max: f.max, decimals: f.decimals, pattern: f.pattern, spoken_suffix: f.spoken_suffix,
  };
}

export interface InterpretAnswer { values: { field: string; value: string; quote: string }[]; unclear: boolean; model: string; ms: number }

export function interpretSpeech(q: { lang: Lang; text: string; step: { title: string; prompt: string }; fields: FieldDef[] }, signal?: AbortSignal) {
  return postJson<InterpretAnswer>('/api/interpret', { ...q, fields: q.fields.map(fieldForClaude) }, 40_000, signal);
}

export async function readPhotoWithClaude(blob: Blob, req: EvidenceReq, fields: FieldDef[], lang: Lang, signal?: AbortSignal) {
  const image = await imageForClaude(blob);
  return postJson<ClaudePhotoAnswer>('/api/read-photo', {
    lang, image,
    evidence: { label: req.label.en, instructions: req.instructions.en },
    reads: fields.map(fieldForClaude),
    checks: (req.checks ?? []).map((c) => ({ id: c.id, question: c.question })),
  }, 45_000, signal);
}

export type AskPart = { t: 'text'; v: string } | { t: 'reset' } | { t: 'done'; model: string } | { t: 'error'; message: string };

export async function* askClaude(q: { lang: Lang; dossier: unknown; messages: { role: 'user' | 'assistant'; content: string }[] }, signal?: AbortSignal): AsyncGenerator<AskPart> {
  for await (const ev of postStream('/api/ask', q, signal)) {
    if (ev.t === 'text') yield { t: 'text', v: String(ev.v ?? '') };
    else if (ev.t === 'reset') yield { t: 'reset' };
    else if (ev.t === 'done') yield { t: 'done', model: String(ev.model ?? '') };
    else if (ev.t === 'error') yield { t: 'error', message: String(ev.message ?? 'Claude could not answer.') };
  }
}

export interface DraftResult { pack_json: string; summary: string; assumptions: string[]; model: string; ms: number }

export async function draftPackWithClaude(q: { sop: string; previous?: string; problems?: string[] }, onProgress: (chars: number) => void, signal?: AbortSignal): Promise<DraftResult> {
  for await (const ev of postStream('/api/draft-pack', q, signal)) {
    if (ev.t === 'progress') onProgress(Number(ev.chars) || 0);
    else if (ev.t === 'result') return ev as unknown as DraftResult;
    else if (ev.t === 'error') throw new ClaudeError(String(ev.code ?? 'error'), String(ev.message ?? 'Claude could not draft the pack.'));
  }
  throw new ClaudeError('incomplete', 'The draft stopped before it was finished.');
}

/** Claude reads images up to about 1568 px on the long side; larger ones are only slower. */
async function imageForClaude(blob: Blob): Promise<{ media_type: 'image/jpeg'; data: string }> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new ClaudeError('canvas', 'Canvas is not available.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const jpeg = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new ClaudeError('encode', 'Could not prepare the photo.'))), 'image/jpeg', 0.86));
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { media_type: 'image/jpeg', data: btoa(bin) };
}
