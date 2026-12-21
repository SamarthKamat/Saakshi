// Renders the on-screen cards (stress pills and chapter titles) as transparent PNGs.
// usage: node overlays.cjs  -> reads overlays.json, writes ov/<id>.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const items = JSON.parse(fs.readFileSync(path.join(__dirname, 'overlays.json'), 'utf8'));
const OUT = path.join(__dirname, 'ov');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const css = `
@import url('../fonts.css');
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: transparent; }
body { font-family: 'Outfit', sans-serif; color: #f2f5f1; -webkit-font-smoothing: antialiased; padding: 40px; }
.pad { display: inline-block; padding: 34px 44px 54px 34px; }
.card { position: relative; display: inline-block; border-radius: 22px; background: rgba(16, 27, 22, 0.92);
  border: 1.5px solid rgba(127, 224, 189, 0.30); box-shadow: 0 22px 54px rgba(6, 14, 10, 0.38), 0 2px 0 rgba(255, 255, 255, 0.04) inset; }
.stress { padding: 20px 30px 22px 26px; min-width: 470px; }
.kick { display: flex; align-items: center; gap: 12px; font-family: 'IBM Plex Mono', monospace; font-size: 19px; font-weight: 600; letter-spacing: 0.14em; color: #7fe0bd; }
.kick i { width: 12px; height: 12px; border-radius: 50%; background: #ff8f70; box-shadow: 0 0 0 6px rgba(255, 143, 112, 0.2); }
.segs { display: flex; gap: 5px; margin-left: auto; padding-left: 22px; }
.segs b { width: 20px; height: 6px; border-radius: 3px; background: rgba(242, 245, 241, 0.16); }
.segs b.done { background: #2fa37f; }
.segs b.now { background: #ff8f70; }
.title { margin-top: 9px; font-size: 42px; font-weight: 620; letter-spacing: -0.015em; line-height: 1.05; }
.sub { margin-top: 8px; font-size: 25px; color: #bcd0c5; line-height: 1.3; }
.sub b { color: #f2f5f1; font-weight: 560; }
.chapter { padding: 24px 34px 26px 30px; min-width: 560px; }
.chapter .kick i { background: #2fa37f; box-shadow: 0 0 0 6px rgba(47, 163, 127, 0.22); }
.chapter .title { font-size: 54px; margin-top: 10px; }
.chapter .sub { font-size: 27px; }
`;

function cardHtml(it) {
  if (it.kind === 'stress') {
    const segs = Array.from({ length: it.of }, (_, i) => `<b class="${i + 1 < it.n ? 'done' : i + 1 === it.n ? 'now' : ''}"></b>`).join('');
    return `<div class="card stress"><div class="kick"><i></i>STRESS ${it.n} OF ${it.of}<span class="segs">${segs}</span></div>` +
      `<div class="title">${esc(it.title)}</div><div class="sub">${it.sub}</div></div>`;
  }
  return `<div class="card chapter"><div class="kick"><i></i>${esc(it.kicker)}</div><div class="title">${esc(it.title)}</div><div class="sub">${esc(it.sub)}</div></div>`;
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  for (const it of items) {
    // a real file page, so the fonts load over file:// like the other cards
    const page = path.join(__dirname, '_overlay.html');
    fs.writeFileSync(page, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="pad" id="x">${cardHtml(it)}</div></body></html>`);
    await p.goto('file://' + page);
    await p.evaluate(() => document.fonts.ready);
    await p.locator('#x').screenshot({ path: path.join(OUT, `${it.id}.png`), omitBackground: true });
  }
  fs.rmSync(path.join(__dirname, '_overlay.html'), { force: true });
  await b.close();
  console.log('overlays', items.length);
})().catch((e) => { console.error(e); process.exit(1); });
