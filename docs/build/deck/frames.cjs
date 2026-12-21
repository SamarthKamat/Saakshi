// Frames the product screenshots for the deck (browser window, phone, floating card) and renders the
// dark backgrounds, all as images. node frames.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const S = path.join(__dirname, 'shots');
const SITE = 'saakshi-witness.higgsfield.app';
const FONTS = fs.readFileSync(path.join(__dirname, '..', 'fonts.css'), 'utf8');
const M = 60;   // shadow margin around a window, css px
const BAR = 46; // browser top bar height, css px

const base = `${FONTS}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: transparent; font-family: 'Outfit', sans-serif; -webkit-font-smoothing: antialiased; }
#x { display: inline-block; padding: ${M}px; }
.win { width: 1600px; border-radius: 16px; overflow: hidden; background: #fff;
  box-shadow: 0 38px 80px rgba(8, 20, 14, 0.34), 0 8px 22px rgba(8, 20, 14, 0.16), 0 0 0 1px rgba(20, 32, 27, 0.10); }
.bar { height: ${BAR}px; display: flex; align-items: center; gap: 9px; padding: 0 18px; background: #e8eeea; border-bottom: 1px solid #d3ddd7; }
.bar i { width: 13px; height: 13px; border-radius: 50%; background: #c7d1cb; }
.bar i:nth-child(1) { background: #ee8f7c; } .bar i:nth-child(2) { background: #f0c76a; } .bar i:nth-child(3) { background: #7fcf9f; }
.url { margin-left: 26px; flex: 0 1 560px; height: 30px; border-radius: 9px; background: #fff; border: 1px solid #d3ddd7;
  display: flex; align-items: center; gap: 8px; padding: 0 14px; font-size: 15px; color: #46544d; }
.url svg { width: 13px; height: 13px; }
.shot { display: block; width: 1600px; }
.card { display: block; width: 543px; border-radius: 16px; box-shadow: 0 34px 70px rgba(4, 12, 8, 0.5), 0 0 0 1px rgba(255,255,255,0.06); }
.phone { width: 418px; padding: 14px; border-radius: 64px; background: #0d1411;
  box-shadow: 0 40px 80px rgba(8, 20, 14, 0.36), 0 0 0 2px #26332d inset, 0 0 0 1px rgba(0,0,0,0.3); }
.screen { width: 390px; border-radius: 50px; overflow: hidden; background: #f2f5f1; }
.status { height: 46px; display: flex; align-items: center; justify-content: space-between; padding: 0 30px 0 34px; font-weight: 600; font-size: 16px; color: #14201b; }
.island { width: 112px; height: 32px; border-radius: 20px; background: #0d1411; }
.icons { display: flex; align-items: center; gap: 6px; }
.sig { display: flex; align-items: flex-end; gap: 2px; height: 12px; }
.sig b { width: 3px; background: #14201b; border-radius: 1px; }
.bat { width: 25px; height: 12px; border: 1.5px solid #14201b; border-radius: 4px; padding: 1.5px; }
.bat b { display: block; height: 100%; width: 72%; background: #14201b; border-radius: 1.5px; }
.pshot { display: block; width: 390px; }
`;
const lock = '<svg viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.6" fill="#46544d"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="#46544d" stroke-width="1.6"/></svg>';
const browser = (img, route) => `<div class="win"><div class="bar"><i></i><i></i><i></i><div class="url">${lock}${SITE}${route}</div></div><img class="shot" src="file://${S}/${img}"></div>`;
const phone = (img) => `<div class="phone"><div class="screen"><div class="status"><span>9:41</span><span class="island"></span><span class="icons"><span class="sig"><b style="height:4px"></b><b style="height:7px"></b><b style="height:10px"></b><b style="height:12px"></b></span><span class="bat"><b></b></span></span></div><img class="pshot" src="file://${S}/${img}"></div></div>`;

const bg = (variant) => `<!doctype html><html><head><style>
* { margin: 0; padding: 0; } html, body { width: 1333px; height: 750px; overflow: hidden; }
body { background: #111c17; position: relative; }
.g { position: absolute; border-radius: 50%; }
.g1 { width: 1000px; height: 820px; left: ${variant === 'title' ? -260 : 520}px; top: ${variant === 'title' ? -300 : -340}px; background: radial-gradient(closest-side, rgba(23, 121, 94, 0.62), transparent 72%); }
.g2 { width: 1100px; height: 900px; left: ${variant === 'title' ? 620 : -380}px; top: ${variant === 'title' ? 140 : 210}px; background: radial-gradient(closest-side, rgba(47, 163, 127, 0.30), transparent 70%); }
.rings { position: absolute; left: ${variant === 'title' ? 860 : -170}px; top: ${variant === 'title' ? 330 : 300}px; }
.grain { position: absolute; inset: 0; opacity: 0.05; background-image: radial-gradient(rgba(255,255,255,.9) 0.6px, transparent 0.8px); background-size: 5px 5px; }
</style></head><body><div class="g g1"></div><div class="g g2"></div>
<svg class="rings" width="760" height="760" viewBox="0 0 760 760">${[120, 190, 260, 330].map((r, i) => `<circle cx="${380 - 50}" cy="380" r="${r}" fill="none" stroke="rgba(127,224,189,${0.07 - i * 0.012})" stroke-width="1.4"/><circle cx="${380 + 50}" cy="380" r="${r}" fill="none" stroke="rgba(127,224,189,${0.07 - i * 0.012})" stroke-width="1.4"/>`).join('')}</svg>
<div class="grain"></div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2000, height: 1400 }, deviceScaleFactor: 1.25 });
  const shoot = async (name, inner, dpr) => {
    const file = path.join(S, '_frame.html');
    fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${base}</style></head><body><div id="x">${inner}</div></body></html>`);
    if (dpr) await p.setViewportSize({ width: 2000, height: 1400 });
    await p.goto('file://' + file);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(150);
    await p.locator('#x').screenshot({ path: path.join(S, name), omitBackground: true });
  };
  await shoot('f_hero.png', browser('hero.png', '/'));
  await shoot('f_stress.png', browser('stress.png', '/#/demo'));
  await shoot('f_dossier.png', browser('dossier.png', '/#/dossier'));
  // the lens card from the landing page, floating on its own
  const sharp = require('sharp');
  await sharp(path.join(S, 'hero.png')).extract({ left: 1666, top: 248, width: 1086, height: 1150 }).toFile(path.join(S, 'lens_crop.png'));
  await shoot('f_lens.png', `<img class="card" src="file://${S}/lens_crop.png">`);
  // phone at a higher scale: the screenshot is 3x
  const pp = await b.newPage({ viewport: { width: 700, height: 1100 }, deviceScaleFactor: 2.5 });
  const pf = path.join(S, '_phone.html');
  fs.writeFileSync(pf, `<!doctype html><html><head><meta charset="utf-8"><style>${base}</style></head><body><div id="x">${phone('phone_copilot.png')}</div></body></html>`);
  await pp.goto('file://' + pf);
  await pp.evaluate(() => document.fonts.ready);
  await pp.locator('#x').screenshot({ path: path.join(S, 'f_phone.png'), omitBackground: true });
  // dark backgrounds, 2x the slide in css px
  const bgp = await b.newPage({ viewport: { width: 1333, height: 750 }, deviceScaleFactor: 2 });
  for (const v of ['title', 'close']) {
    await bgp.setContent(bg(v));
    await bgp.screenshot({ path: path.join(S, `bg_${v}.jpg`), type: 'jpeg', quality: 90 });
  }
  fs.rmSync(path.join(S, '_frame.html'), { force: true });
  fs.rmSync(pf, { force: true });
  fs.writeFileSync(path.join(S, 'geometry.json'), JSON.stringify({ M, BAR, W: 1600, H: 900 }));
  await b.close();
  console.log('frames done');
})().catch((e) => { console.error(e); process.exit(1); });
