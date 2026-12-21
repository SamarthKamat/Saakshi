// node shot.cjs <html> <png> <width> <height> [scale]
const { chromium } = require('playwright');
(async () => {
  const [, , html, png, w, h, s] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(s || 2) });
  await p.goto('file://' + require('path').resolve(html));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: png, clip: { x: 0, y: 0, width: +w, height: +h } });
  await b.close();
})();
