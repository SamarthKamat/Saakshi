// Renders an animated HTML card frame by frame: every CSS animation is paused and seeked to the
// frame's time, so the result is perfectly smooth whatever the machine's speed.
// usage: node render_anim.cjs <html> <outdir> <seconds> [fps]
const { chromium } = require('playwright');
const fs = require('fs');
const [html, outdir, secs, fpsArg] = process.argv.slice(2);
const fps = Number(fpsArg || 30);
(async () => {
  fs.rmSync(outdir, { recursive: true, force: true }); fs.mkdirSync(outdir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto('file://' + require('path').resolve(html));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  const n = Math.round(Number(secs) * fps);
  for (let i = 0; i < n; i++) {
    const t = i / fps;
    await p.evaluate((t) => {
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
      if (window.seekExtra) window.seekExtra(t);
    }, t);
    await p.screenshot({ path: `${outdir}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 });
  }
  await b.close();
  console.log('frames', n);
})().catch((e) => { console.error(e); process.exit(1); });
