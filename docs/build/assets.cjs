// Renders the A4 cover background for the documents (dark jade, the double-ring lens motif, grain).
// node assets.cjs  ->  assets/cover_bg.jpg
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'assets');
fs.mkdirSync(OUT, { recursive: true });

const W = 794, H = 1123; // A4 in CSS px
const rings = (cx, cy, radii, alpha) => radii.map((r, i) => {
  const a = (alpha - i * (alpha / (radii.length + 1))).toFixed(3);
  return `<circle cx="${cx - 0.16 * r}" cy="${cy}" r="${r}" fill="none" stroke="rgba(127,224,189,${a})" stroke-width="1.3"/>` +
         `<circle cx="${cx + 0.16 * r}" cy="${cy}" r="${r}" fill="none" stroke="rgba(127,224,189,${a})" stroke-width="1.3"/>`;
}).join('');

const html = `<!doctype html><html><head><style>
* { margin: 0; padding: 0; } html, body { width: ${W}px; height: ${H}px; overflow: hidden; }
body { background: #0f1914; position: relative; }
.g { position: absolute; border-radius: 50%; }
.g1 { width: 900px; height: 820px; left: -330px; top: -360px; background: radial-gradient(closest-side, rgba(23,121,94,0.55), transparent 72%); }
.g2 { width: 1050px; height: 1000px; left: 160px; top: 330px; background: radial-gradient(closest-side, rgba(47,163,127,0.30), transparent 70%); }
.g3 { width: 700px; height: 600px; left: -260px; top: 820px; background: radial-gradient(closest-side, rgba(23,121,94,0.28), transparent 70%); }
.shade { position: absolute; left: 0; right: 0; bottom: 0; height: 330px; background: linear-gradient(to bottom, rgba(15,25,20,0), rgba(11,19,15,0.78) 62%, rgba(11,19,15,0.92)); }
svg { position: absolute; left: 0; top: 0; }
.grain { position: absolute; inset: 0; opacity: 0.06; background-image: radial-gradient(rgba(255,255,255,.9) 0.5px, transparent 0.7px); background-size: 4px 4px; }
</style></head><body>
<div class="g g1"></div><div class="g g2"></div><div class="g g3"></div>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${rings(600, 640, [150, 225, 300, 375, 450], 0.10)}</svg>
<div class="shade"></div><div class="grain"></div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2.5 });
  await p.setContent(html);
  await p.screenshot({ path: path.join(OUT, 'cover_bg.jpg'), type: 'jpeg', quality: 88 });
  await b.close();
  console.log('wrote', path.join(OUT, 'cover_bg.jpg'));
})();
