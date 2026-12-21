// Service checks that need no Claude key and make no network calls.
import { strict as assert } from 'node:assert';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { configFromEnv, createApp } from '../src/app.js';
import { MODEL } from '../src/claude.js';
import { DailyBudget, RateLimiter } from '../src/limits.js';
import { referencePack } from '../src/prompts.js';

const ORIGIN = 'https://saakshi.example';
let base = '';
const server = createApp({ origins: [ORIGIN], ratePer10Min: 40, dailyLimit: 600, effort: { interpret: 'low', photo: 'low', ask: 'medium', draft: 'medium' } });

before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => { server.close(); });

const post = (path: string, body: unknown, origin = ORIGIN) =>
  fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: typeof body === 'string' ? body : JSON.stringify(body) });

const interpretBody = {
  lang: 'hi', text: 'meter mein chaar hazaar paanch sau ikkees likha hai',
  step: { title: 'Old meter', prompt: 'Read the old meter' },
  fields: [{ id: 'old_meter_final_reading', label: 'Old meter final reading', type: 'number', unit: 'kWh', min: 0, max: 999999, decimals: 1 }],
};

describe('saakshi-ai', () => {
  it('reports health and whether a key is set', async () => {
    const r = await fetch(base + '/health', { headers: { Origin: ORIGIN } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
    const j = await r.json() as { ok: boolean; claude: boolean; model: string };
    assert.equal(j.ok, true);
    assert.equal(j.claude, false);
    assert.equal(j.model, MODEL);
  });

  it('answers CORS preflight only for allowed origins', async () => {
    const ok = await fetch(base + '/api/interpret', { method: 'OPTIONS', headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' } });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
    const bad = await fetch(base + '/api/interpret', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } });
    assert.equal(bad.status, 403);
  });

  it('refuses other origins', async () => {
    const r = await post('/api/interpret', interpretBody, 'https://evil.example');
    assert.equal(r.status, 403);
  });

  it('rejects malformed requests before anything else', async () => {
    assert.equal((await post('/api/interpret', '{not json')).status, 400);
    const r = await post('/api/interpret', { ...interpretBody, fields: [] });
    assert.equal(r.status, 400);
    assert.match(((await r.json()) as { message: string }).message, /fields/);
    assert.equal((await post('/api/read-photo', { lang: 'en', image: { media_type: 'image/gif', data: 'x' }, evidence: { label: 'a', instructions: 'b' }, reads: [], checks: [] })).status, 400);
  });

  it('says plainly when the key is missing', async () => {
    const r = await post('/api/interpret', interpretBody);
    assert.equal(r.status, 503);
    assert.equal(((await r.json()) as { error: string }).error, 'claude_not_configured');
  });

  it('caps request size and knows only its routes', async () => {
    const big = await post('/api/interpret', { ...interpretBody, text: 'x'.repeat(70_000) });
    assert.equal(big.status, 413);
    assert.equal((await post('/api/nope', {})).status, 404);
  });

  it('limits each caller and the whole day', () => {
    const rl = new RateLimiter(2, 1000);
    assert.equal(rl.take('a', 0), true);
    assert.equal(rl.take('a', 10), true);
    assert.equal(rl.take('a', 20), false);
    assert.equal(rl.take('b', 20), true);
    assert.equal(rl.take('a', 1500), true);
    const day = new DailyBudget(1);
    assert.equal(day.take(new Date('2026-12-21T10:00:00Z')), true);
    assert.equal(day.take(new Date('2026-12-21T11:00:00Z')), false);
    assert.equal(day.take(new Date('2026-12-22T00:01:00Z')), true);
  });

  it('reads allowed origins the way people type them', () => {
    const cfg = configFromEnv({ ALLOWED_ORIGINS: 'saakshi.onrender.com/, https://Demo.Example.org ,http://localhost:4173' });
    assert.deepEqual(cfg.origins, ['https://saakshi.onrender.com', 'https://demo.example.org', 'http://localhost:4173']);
    assert.deepEqual(configFromEnv({ ALLOWED_ORIGINS: '*' }).origins, ['*']);
    assert.ok(configFromEnv({}).origins.includes('http://localhost:5173'));
  });

  it('finds the reference pack for drafting', () => {
    const ref = referencePack();
    assert.ok(ref && JSON.parse(ref).schema === 'saakshi.taskpack/v1');
  });
});
