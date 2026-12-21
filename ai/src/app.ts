// HTTP layer: CORS, limits, request checks, and the four Claude endpoints.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import { callJson, describeError, hasKey, MODEL, streamText, type Effort } from './claude.js';
import { DailyBudget, RateLimiter } from './limits.js';
import {
  ASK_SYSTEM, DRAFT_SCHEMA, DRAFT_SYSTEM, INTERPRET_SCHEMA, INTERPRET_SYSTEM, PHOTO_SCHEMA, PHOTO_SYSTEM, referencePack,
  type DraftAnswer, type InterpretAnswer, type PhotoAnswer,
} from './prompts.js';

export interface AppConfig {
  /** exact origins allowed to call the service; "*" allows any */
  origins: string[];
  ratePer10Min: number;
  dailyLimit: number;
  effort: { interpret: Effort; photo: Effort; ask: Effort; draft: Effort };
}

/** "saakshi.onrender.com/" and "https://saakshi.onrender.com" name the same origin; "*" stays as it is */
function origin(s: string): string {
  const v = s.trim().replace(/\/+$/, '');
  if (!v || v === '*') return v;
  return /^https?:\/\//i.test(v) ? v.toLowerCase() : `https://${v.toLowerCase()}`;
}

export function configFromEnv(env = process.env): AppConfig {
  const eff = (v: string | undefined, d: Effort): Effort => (v === 'low' || v === 'medium' || v === 'high' ? v : d);
  return {
    origins: (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173').split(/[,\s]+/).map(origin).filter(Boolean),
    ratePer10Min: Number(env.RATE_PER_10_MIN) || 40,
    dailyLimit: Number(env.DAILY_LIMIT) || 600,
    effort: {
      interpret: eff(env.INTERPRET_EFFORT, 'low'),
      photo: eff(env.PHOTO_EFFORT, 'low'),
      ask: eff(env.ASK_EFFORT, 'medium'),
      draft: eff(env.DRAFT_EFFORT, 'medium'),
    },
  };
}

// ---------------------------------------------------------------------------
// Request shapes
// ---------------------------------------------------------------------------

const Id = z.string().regex(/^[a-z0-9_]{1,64}$/);
const Lang = z.enum(['hi', 'en']);
const FieldIn = z.object({
  id: Id,
  label: z.string().max(160),
  label_hi: z.string().max(160).optional(),
  type: z.enum(['number', 'enum', 'boolean', 'text', 'id']),
  unit: z.string().max(24).optional(),
  options: z.array(z.object({ value: z.string().max(64), label: z.string().max(160) })).max(24).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  pattern: z.string().max(200).optional(),
  spoken_suffix: z.number().int().min(1).max(24).optional(),
});

const InterpretIn = z.object({
  lang: Lang,
  text: z.string().trim().min(1).max(600),
  step: z.object({ title: z.string().max(200), prompt: z.string().max(800) }),
  fields: z.array(FieldIn).min(1).max(16),
});

const PhotoIn = z.object({
  lang: Lang,
  image: z.object({
    media_type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z.string().min(100).max(7_000_000).regex(/^[A-Za-z0-9+/]+=*$/),
  }),
  evidence: z.object({ label: z.string().max(200), instructions: z.string().max(1000) }),
  reads: z.array(FieldIn).max(8),
  checks: z.array(z.object({ id: Id, question: z.string().max(300) })).max(10),
});

const AskIn = z.object({
  lang: Lang,
  dossier: z.record(z.string(), z.unknown()),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(4000) })).min(1).max(16),
});

const DraftIn = z.object({
  sop: z.string().trim().min(40).max(30_000),
  previous: z.string().max(150_000).optional(),
  problems: z.array(z.string().max(400)).max(60).optional(),
});

// ---------------------------------------------------------------------------
// Plumbing
// ---------------------------------------------------------------------------

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

function readBody(req: IncomingMessage, limit: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) { reject(new HttpError(413, 'too_large', 'The request is too large.')); req.resume(); return; }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'too_large', 'The request is too large.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null')); } catch { reject(new HttpError(400, 'bad_json', 'The request body is not valid JSON.')); }
    });
    req.on('error', reject);
  });
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new HttpError(400, 'invalid', `Invalid request: ${i?.path.join('.') || 'body'} ${i?.message ?? ''}`.trim());
  }
  return r.data;
}

function clientKey(req: IncomingMessage): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

/** Server-sent events: one JSON object per event, with a heartbeat while Claude thinks. */
function openSse(res: ServerResponse, headers: Record<string, string>) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    ...headers,
  });
  res.write(': ok\n\n');
  const beat = setInterval(() => res.write(': ping\n\n'), 15_000);
  return {
    send: (obj: unknown) => { res.write(`data: ${JSON.stringify(obj)}\n\n`); },
    end: () => { clearInterval(beat); res.end(); },
  };
}

// ---------------------------------------------------------------------------
// The app
// ---------------------------------------------------------------------------

export function createApp(cfg: AppConfig = configFromEnv()): Server {
  const limiter = new RateLimiter(cfg.ratePer10Min, 10 * 60_000);
  const budget = new DailyBudget(cfg.dailyLimit);
  const anyOrigin = cfg.origins.includes('*');

  const corsFor = (req: IncomingMessage): Record<string, string> | null => {
    const origin = String(req.headers.origin || '').replace(/\/$/, '');
    if (!origin) return {};
    if (!anyOrigin && !cfg.origins.includes(origin)) return null;
    return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  };

  return createServer(async (req, res) => {
    const t0 = Date.now();
    const url = new URL(req.url || '/', 'http://local');
    const path = url.pathname.replace(/\/+$/, '') || '/';
    res.on('finish', () => {
      if (path !== '/health') console.log(`${req.method} ${path} ${res.statusCode} ${Date.now() - t0}ms`);
    });

    const cors = corsFor(req);
    if (req.method === 'OPTIONS') {
      if (!cors) { res.writeHead(403); res.end(); return; }
      res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' });
      res.end();
      return;
    }
    if (!cors) { sendJson(res, 403, { error: 'origin_not_allowed', message: 'This site is not allowed to use the Claude service.' }); return; }

    try {
      if (req.method === 'GET' && (path === '/health' || path === '/')) {
        sendJson(res, 200, { ok: true, service: 'saakshi-ai', claude: hasKey(), model: MODEL, left_today: budget.remaining() }, cors);
        return;
      }
      if (req.method !== 'POST' || !path.startsWith('/api/')) throw new HttpError(404, 'not_found', 'Not found.');

      const route = path.slice(5);
      const limits: Record<string, number> = { interpret: 64_000, 'read-photo': 9_000_000, ask: 600_000, 'draft-pack': 400_000 };
      if (!(route in limits)) throw new HttpError(404, 'not_found', 'Not found.');
      const body = await readBody(req, limits[route]);
      const schemas: Record<string, z.ZodType<unknown>> = { interpret: InterpretIn, 'read-photo': PhotoIn, ask: AskIn, 'draft-pack': DraftIn };
      const input = parse(schemas[route], body);
      if (!hasKey()) throw new HttpError(503, 'claude_not_configured', 'Claude is not set up on this server yet: ANTHROPIC_API_KEY is missing.');
      if (!limiter.take(clientKey(req))) throw new HttpError(429, 'slow_down', 'Too many Claude requests from this device. Try again in a few minutes.');
      if (!budget.take()) throw new HttpError(503, 'daily_limit', 'The daily Claude allowance for this demo is used up. It resets at midnight UTC.');

      const abort = new AbortController();
      res.on('close', () => { if (!res.writableFinished) abort.abort(); });

      if (route === 'interpret') {
        const q = input as z.infer<typeof InterpretIn>;
        const allowed = new Set(q.fields.map((f) => f.id));
        const r = await callJson<InterpretAnswer>({
          system: INTERPRET_SYSTEM,
          content: JSON.stringify({ language: q.lang, step: q.step, fields: q.fields, utterance: q.text }),
          schema: INTERPRET_SCHEMA, effort: cfg.effort.interpret, maxTokens: 4000, signal: abort.signal,
        });
        const values = r.data.values
          .filter((v) => allowed.has(v.field) && typeof v.value === 'string' && v.value.trim())
          .slice(0, 8)
          .map((v) => ({ field: v.field, value: v.value.trim().slice(0, 80), quote: String(v.quote || '').slice(0, 200) }));
        sendJson(res, 200, { values, unclear: !!r.data.unclear, model: r.model, ms: r.ms }, cors);
        return;
      }

      if (route === 'read-photo') {
        const q = input as z.infer<typeof PhotoIn>;
        if (!q.reads.length && !q.checks.length) throw new HttpError(400, 'invalid', 'Nothing to read: no fields and no checks.');
        const fields = new Set(q.reads.map((f) => f.id));
        const checks = new Set(q.checks.map((c) => c.id));
        const r = await callJson<PhotoAnswer>({
          system: PHOTO_SYSTEM,
          content: [
            { type: 'image', source: { type: 'base64', media_type: q.image.media_type, data: q.image.data } },
            { type: 'text', text: JSON.stringify({ photo_of: q.evidence.label, capture_instructions: q.evidence.instructions, read_these_fields: q.reads, answer_these_checks: q.checks }) },
          ],
          schema: PHOTO_SCHEMA, effort: cfg.effort.photo, maxTokens: 4000, signal: abort.signal,
        });
        const clamp = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
        sendJson(res, 200, {
          subject_matches: r.data.subject_matches !== false,
          subject_note: String(r.data.subject_note || '').slice(0, 300),
          legible: !!r.data.legible,
          readings: r.data.readings.filter((x) => fields.has(x.field)).map((x) => ({
            field: x.field, value: x.value === null ? null : String(x.value).trim().slice(0, 80), confidence: clamp(x.confidence), seen_text: String(x.seen_text || '').slice(0, 200),
          })),
          checks: r.data.checks.filter((x) => checks.has(x.id)).map((x) => ({ id: x.id, result: x.result, note: String(x.note || '').slice(0, 300) })),
          issues: r.data.issues.map((s) => String(s).slice(0, 200)).slice(0, 8),
          model: r.model, ms: r.ms,
        }, cors);
        return;
      }

      if (route === 'ask') {
        const q = input as z.infer<typeof AskIn>;
        const dossier = JSON.stringify(q.dossier);
        if (dossier.length > 500_000) throw new HttpError(413, 'too_large', 'This dossier is too large to send to Claude.');
        if (q.messages[q.messages.length - 1].role !== 'user') throw new HttpError(400, 'invalid', 'The last message must be the reviewer\'s question.');
        const sse = openSse(res, cors);
        try {
          for await (const part of streamText({
            system: [
              { type: 'text', text: ASK_SYSTEM },
              { type: 'text', text: `Reviewer's preferred language: ${q.lang === 'hi' ? 'Hindi' : 'English'}.\n\nDossier:\n${dossier}`, cache_control: { type: 'ephemeral' } },
            ],
            messages: q.messages,
            effort: cfg.effort.ask, maxTokens: 8000, signal: abort.signal,
          })) sse.send(part);
        } catch (e) {
          const d = describeError(e);
          sse.send({ t: 'error', code: d.code, message: d.message });
        }
        sse.end();
        return;
      }

      if (route === 'draft-pack') {
        const q = input as z.infer<typeof DraftIn>;
        const ref = referencePack();
        const repairing = !!(q.previous && q.problems?.length);
        const ask = repairing
          ? `The checker found these problems in your previous draft. Fix them and change nothing else.\n\nProblems:\n${q.problems!.map((p) => `- ${p}`).join('\n')}\n\nPrevious draft:\n${q.previous}\n\nSOP:\n${q.sop}`
          : `Draft a task pack for this SOP.\n\nSOP:\n${q.sop}`;
        const sse = openSse(res, cors);
        try {
          let text = '';
          let chars = 0;
          for await (const part of streamText({
            system: [
              { type: 'text', text: DRAFT_SYSTEM },
              { type: 'text', text: ref ? `Reference pack (smart meter replacement):\n${ref}` : 'Reference pack unavailable: follow the schema described above.', cache_control: { type: 'ephemeral' } },
            ],
            messages: [{ role: 'user', content: ask }],
            effort: cfg.effort.draft, maxTokens: 64_000, schema: DRAFT_SCHEMA, signal: abort.signal,
          })) {
            if (part.t === 'text') {
              text += part.v;
              if (text.length - chars > 800) { chars = text.length; sse.send({ t: 'progress', chars }); }
            } else if (part.t === 'reset') { text = ''; chars = 0; sse.send({ t: 'progress', chars: 0 }); }
            else if (part.t === 'done') {
              if (part.stop === 'max_tokens') throw new Error('The draft was longer than the space allowed for it.');
              const out = JSON.parse(text) as DraftAnswer;
              sse.send({ t: 'result', pack_json: out.pack_json, summary: out.summary, assumptions: (out.assumptions || []).slice(0, 20), model: part.model, ms: part.ms });
            }
          }
        } catch (e) {
          const d = describeError(e);
          sse.send({ t: 'error', code: d.code, message: d.message });
        }
        sse.end();
        return;
      }
    } catch (e) {
      if (res.headersSent) { res.end(); return; }
      if (e instanceof HttpError) { sendJson(res, e.status, { error: e.code, message: e.message }, cors); return; }
      const d = describeError(e);
      if (d.status >= 500 && d.code === 'error') console.error(e);
      sendJson(res, d.status, { error: d.code, message: d.message }, cors);
    }
  });
}
