// The only place that talks to the Claude API. The key comes from ANTHROPIC_API_KEY on the
// server (Render's environment settings) and never reaches the browser.
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
// Server-side fallbacks: if the model declines on policy grounds, the API re-runs the same
// request on a fallback model it picks by refusal category, inside the same call.
const BETAS = ['server-side-fallback-2026-07-01'];

export type Effort = 'low' | 'medium' | 'high';

let client: Anthropic | null = null;

export const hasKey = () => !!process.env.ANTHROPIC_API_KEY;

function api(): Anthropic {
  if (!client) {
    client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      // explicit, so a stray ANTHROPIC_BASE_URL or ANTHROPIC_AUTH_TOKEN in the host environment is never used
      authToken: null,
      baseURL: process.env.CLAUDE_API_BASE_URL || 'https://api.anthropic.com',
      maxRetries: 2,
      timeout: 180_000,
    });
  }
  return client;
}

/** Claude (and its fallback) declined the request. */
export class ClaudeDeclined extends Error {
  constructor(readonly category: string | null) {
    super('Claude declined to answer this request.');
  }
}

export interface JsonCall {
  system: string | Anthropic.Beta.BetaTextBlockParam[];
  content: string | Anthropic.Beta.BetaContentBlockParam[];
  schema: Record<string, unknown>;
  effort: Effort;
  maxTokens: number;
  signal?: AbortSignal;
}

export interface Served { model: string; ms: number; usage: { input: number; output: number; cacheRead: number } }

function usageOf(u: Anthropic.Beta.BetaUsage | undefined) {
  return { input: u?.input_tokens ?? 0, output: u?.output_tokens ?? 0, cacheRead: u?.cache_read_input_tokens ?? 0 };
}

/** One request whose answer must match `schema` (structured outputs). */
export async function callJson<T>(c: JsonCall): Promise<{ data: T } & Served> {
  const t0 = Date.now();
  const res = await api().beta.messages.create(
    {
      model: MODEL,
      max_tokens: c.maxTokens,
      betas: BETAS,
      fallbacks: 'default',
      system: c.system,
      output_config: { effort: c.effort, format: { type: 'json_schema', schema: c.schema } },
      messages: [{ role: 'user', content: c.content }],
    },
    { signal: c.signal },
  );
  if (res.stop_reason === 'refusal') throw new ClaudeDeclined(res.stop_details?.category ?? null);
  if (res.stop_reason === 'max_tokens') throw new Error('The answer was longer than the space allowed for it.');
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { data: JSON.parse(text) as T, model: res.model, ms: Date.now() - t0, usage: usageOf(res.usage) };
}

export type StreamPart =
  | { t: 'text'; v: string }
  /** the first model declined part-way; what was shown so far is replaced by the fallback's answer */
  | { t: 'reset'; to: string }
  | { t: 'done'; model: string; stop: string | null; ms: number; usage: Served['usage'] };

export interface StreamCall {
  system: string | Anthropic.Beta.BetaTextBlockParam[];
  messages: Anthropic.Beta.BetaMessageParam[];
  effort: Effort;
  maxTokens: number;
  schema?: Record<string, unknown>;
  signal?: AbortSignal;
}

/** Streamed request: yields text as it is written, then a `done` part. */
export async function* streamText(c: StreamCall): AsyncGenerator<StreamPart> {
  const t0 = Date.now();
  const stream = await api().beta.messages.create(
    {
      model: MODEL,
      max_tokens: c.maxTokens,
      betas: BETAS,
      fallbacks: 'default',
      system: c.system,
      output_config: c.schema ? { effort: c.effort, format: { type: 'json_schema', schema: c.schema } } : { effort: c.effort },
      messages: c.messages,
      stream: true,
    },
    { signal: c.signal },
  );
  let model = MODEL;
  let stop: string | null = null;
  let usage = usageOf(undefined);
  for await (const ev of stream) {
    if (ev.type === 'message_start') { model = ev.message.model; usage = usageOf(ev.message.usage); }
    else if (ev.type === 'content_block_start' && ev.content_block.type === 'fallback') {
      model = ev.content_block.to.model;
      yield { t: 'reset', to: model };
    } else if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') yield { t: 'text', v: ev.delta.text };
    else if (ev.type === 'message_delta') {
      stop = ev.delta.stop_reason ?? stop;
      usage = { ...usage, output: ev.usage?.output_tokens ?? usage.output };
    }
  }
  if (stop === 'refusal') throw new ClaudeDeclined(null);
  yield { t: 'done', model, stop, ms: Date.now() - t0, usage };
}

/** A short, safe description of an API failure for the browser (never the raw error body). */
export function describeError(e: unknown): { status: number; code: string; message: string } {
  if (e instanceof ClaudeDeclined) return { status: 422, code: 'declined', message: e.message };
  if (e instanceof Anthropic.AuthenticationError) return { status: 503, code: 'bad_key', message: 'The Claude API key on the server was not accepted.' };
  if (e instanceof Anthropic.PermissionDeniedError) return { status: 503, code: 'key_not_allowed', message: 'The Claude API key on the server is not allowed to use this model.' };
  if (e instanceof Anthropic.RateLimitError) return { status: 429, code: 'claude_busy', message: 'Claude is rate limited right now. Try again in a minute.' };
  if (e instanceof Anthropic.BadRequestError) return { status: 502, code: 'claude_rejected', message: 'Claude could not process this request.' };
  if (e instanceof Anthropic.APIConnectionTimeoutError) return { status: 504, code: 'claude_timeout', message: 'Claude took too long to answer.' };
  if (e instanceof Anthropic.APIError) return { status: 502, code: 'claude_error', message: 'Claude is unavailable right now.' };
  if (e instanceof SyntaxError) return { status: 502, code: 'bad_answer', message: 'Claude returned an answer that could not be read.' };
  if (e instanceof Error && e.name === 'AbortError') return { status: 499, code: 'aborted', message: 'The request was cancelled.' };
  return { status: 500, code: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' };
}
