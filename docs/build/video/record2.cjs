// Narrated walkthrough recorder. Captures screencast frames (1920x1080) with timestamps and logs when
// each narration line starts, so assemble.py can lay the voice over the exact moments.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'cap');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'f'), { recursive: true });
const DUR = JSON.parse(fs.readFileSync(path.join(__dirname, 'narration/durations.json'), 'utf8'));
const BASE = process.env.BASE || 'http://127.0.0.1:5173/#';
const GAP = 0.6;
// The page is laid out at 1600x900 and drawn at 1.2x into a 1920x1080 viewport, so every frame is sharp.
const Z = 1.2;
const zoomScript = (z) => {
  const set = () => { if (!document.documentElement) return false; document.documentElement.style.zoom = String(z); return true; };
  if (!set()) new MutationObserver((m, o) => { if (set()) o.disconnect(); }).observe(document, { childList: true });
};

const cursorScript = () => {
  const install = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.innerHTML = '<svg width="36" height="36" viewBox="0 0 28 28"><path d="M5 3 L5 22 L10 17.5 L13.5 25 L17 23.5 L13.6 16.2 L20 16 Z" fill="#14201b" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '-100px', top: '-100px', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(-6px,-4px)', zoom: String(1 / 1.2) });
    const ring = document.createElement('div');
    ring.id = '__ring';
    Object.assign(ring.style, { position: 'fixed', left: '-100px', top: '-100px', width: '48px', height: '48px', borderRadius: '50%', border: '3.6px solid #17795e', zIndex: '2147483646', pointerEvents: 'none', opacity: '0', transform: 'translate(-50%,-50%) scale(.4)', zoom: String(1 / 1.2) });
    document.documentElement.append(ring, c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', (e) => {
      ring.style.transition = 'none'; ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
      ring.style.opacity = '1'; ring.style.transform = 'translate(-50%,-50%) scale(.4)';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        ring.style.transition = 'transform .45s ease-out, opacity .45s ease-out';
        ring.style.opacity = '0'; ring.style.transform = 'translate(-50%,-50%) scale(1.7)';
      }));
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(zoomScript, Z);
  await ctx.addInitScript(cursorScript);
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  const frames = [];
  let n = 0;
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const f = `f/${String(n++).padStart(6, '0')}.jpg`;
    fs.writeFileSync(path.join(OUT, f), Buffer.from(data, 'base64'));
    frames.push([f, metadata.timestamp || Date.now() / 1000]);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const now = () => Date.now() / 1000;
  const sleep = (s) => p.waitForTimeout(Math.max(0, s) * 1000);
  const marks = {};
  const cues = {};
  const clicks = [];
  const boxes = {};
  // where things sit on screen at a moment, in 1920x1080 frame pixels, so the editor can zoom to them
  const snap = (key) => p.evaluate(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); };
    const msgs = document.querySelectorAll('.sk-msg');
    return { last: r(msgs[msgs.length - 1]), prev: r(msgs[msgs.length - 2]), side: r(document.querySelector('.sk-demo-side')), cap: r(document.querySelector('.sk-caption')), firstPanel: r(document.querySelector('.sk-demo-side .sk-panel')) };
  }).then((v) => { boxes[key] = v; });
  async function say(id, during) {
    if (!(id in DUR)) throw new Error('no narration for ' + id);
    const t0 = now();
    cues[id] = t0;
    if (during) await during();
    await sleep(DUR[id] + GAP - (now() - t0));
  }
  async function clickOn(loc) {
    await loc.scrollIntoViewIfNeeded();
    const bb = await loc.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 22 });
    await sleep(0.18);
    clicks.push(now());
    await p.mouse.down(); await sleep(0.08); await p.mouse.up();
  }
  // eased scroll so a heading lands `off` px below the top
  async function scrollTo(where, off, secs) {
    await p.evaluate(async ([where, off, ms]) => {
      const el = where.startsWith('#') ? document.querySelector(where)
        : [...document.querySelectorAll('h2')].find((h) => h.textContent.trim().startsWith(where));
      if (!el) throw new Error('missing ' + where);
      const target = Math.min(el.getBoundingClientRect().top + scrollY - off, document.documentElement.scrollHeight - innerHeight);
      const start = scrollY; const t0 = performance.now();
      await new Promise((res) => {
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / ms);
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          window.scrollTo(0, start + (target - start) * e);
          if (k < 1) requestAnimationFrame(tick); else res();
        };
        requestAnimationFrame(tick);
      });
    }, [where, off * Z, secs * 1000]);
  }
  const nextEnabled = () => p.waitForFunction(() => {
    const btn = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Next step'));
    return btn && !btn.disabled;
  }, null, { timeout: 30000 });

  // ---- landing: captured from first paint; the lens reads by itself, then the visitor takes it
  await p.goto(BASE + '/');
  await p.evaluate(() => document.fonts.ready); // warm the caches so the real load is clean
  await p.goto('about:blank');
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
  await sleep(0.4);
  await p.goto(BASE + '/', { waitUntil: 'commit' });
  await p.waitForSelector('#hero-title');
  marks.start = now() - 0.05;
  await p.mouse.move(1500 * Z, 860 * Z);
  await sleep(0.6);
  await say('L1');
  const lens = await p.locator('.sk-lens').boundingBox();
  await say('L2', async () => {
    const pts = [[0.22, 0.48], [0.42, 0.5], [0.62, 0.47], [0.78, 0.49], [0.5, 0.49]];
    for (const [fx, fy] of pts) { await p.mouse.move(lens.x + lens.width * fx, lens.y + lens.height * fy, { steps: 26 }); await sleep(0.3); }
    await p.mouse.move(1540 * Z, 820 * Z, { steps: 20 });
    await scrollTo('The office cannot', 270, 3.4);
  });

  // ---- the stress test, one step per narration line
  await clickOn(p.getByRole('link', { name: 'Stress test', exact: true }).first());
  await p.getByRole('button', { name: 'Next step' }).waitFor();
  await sleep(1.0);
  const next = p.getByRole('button', { name: 'Next step' });
  await say('D0', async () => {
    const bb = await next.boundingBox();
    await sleep(1.5);
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 30 });
  });
  const HOLD = { 12: 2.4, 13: 2.8, 21: 2.8 };
  for (let k = 1; k <= 22; k++) {
    const id = 'D' + k;
    const t0 = now();
    if (id in DUR) cues[id] = t0;
    await clickOn(next);
    if (k < 22) {
      await p.waitForFunction((k) => (document.querySelector('.sk-caption-step')?.textContent || '').startsWith(`STEP ${k} OF`), k, { timeout: 30000 });
      await nextEnabled();
    } else {
      await p.getByText('Open the dossier').waitFor({ timeout: 30000 });
    }
    await sleep(0.5);
    await snap('D' + k);
    const hold = id in DUR ? DUR[id] + GAP : (HOLD[k] ?? 2.2);
    await sleep(hold - (now() - t0));
  }
  await sleep(1.0);

  // ---- the dossier
  await clickOn(p.getByText('Open the dossier'));
  await p.getByRole('heading', { name: 'At a glance' }).waitFor();
  await sleep(1.0);
  await say('X1', async () => { await sleep(2.6); await scrollTo('Facts and their witnesses', 96, 3.0); });
  await say('X2', async () => { await scrollTo('Rules', 96, 2.6); await sleep(1.6); await scrollTo('Decisions for qualified people', 96, 2.2); });
  await scrollTo('Audit chain', 260, 2.4);
  await sleep(0.4);
  boxes.X3 = { verify: await p.getByRole('button', { name: 'Verify the chain' }).boundingBox(), chain: await p.locator('h2', { hasText: 'Audit chain' }).boundingBox() };
  await say('X3', async () => { await sleep(2.4); await clickOn(p.getByRole('button', { name: 'Verify the chain' })); });
  await sleep(0.6);

  // ---- measured results
  await clickOn(p.getByRole('link', { name: 'Results', exact: true }).first());
  await p.locator('#r-speech').waitFor();
  await sleep(1.0);
  await say('R1', async () => { await sleep(1.2); await scrollTo('#r-speech', 96, 2.6); boxes.R1 = { speech: await p.locator('#r-speech').boundingBox() }; });
  await say('R2', async () => { await scrollTo('#r-faults', 96, 2.6); boxes.R2 = { faults: await p.locator('#r-faults').boundingBox() }; });
  await sleep(1.2);
  marks.end = now();
  await cdp.send('Page.stopScreencast');
  await sleep(0.3);
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ marks, cues, clicks, boxes, frames }, null, 0));
  console.log('frames', frames.length, 'span', (marks.end - marks.start).toFixed(1), 's');
  await ctx.close();
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
