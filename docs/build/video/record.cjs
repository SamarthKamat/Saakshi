// Records the walkthrough from the local app: lens, stress test, dossier, results. Prints segment marks.
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:5173/#';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: __dirname + '/raw', size: { width: 1600, height: 900 } } });
  const p = await ctx.newPage();
  const t0 = Date.now(); const marks = {}; const mark = (n) => { marks[n] = (Date.now() - t0) / 1000; };
  const wait = (ms) => p.waitForTimeout(ms);
  const scroll = async (dy, ms) => p.evaluate(async ([dy, ms]) => { const n = Math.max(1, Math.round(ms / 40)); for (let i = 0; i < n; i++) { window.scrollBy(0, dy / n); await new Promise((r) => setTimeout(r, 40)); } }, [dy, ms]);

  await p.goto(BASE + '/'); await p.evaluate(() => document.fonts.ready); await wait(1200);
  mark('landing');
  const lens = await p.locator('.sk-lens').boundingBox();
  const path = [[0.25, 0.4], [0.4, 0.45], [0.55, 0.5], [0.7, 0.48], [0.62, 0.42], [0.48, 0.47]];
  await p.mouse.move(lens.x + lens.width * 0.1, lens.y + lens.height * 0.3);
  for (const [fx, fy] of path) { await p.mouse.move(lens.x + lens.width * fx, lens.y + lens.height * fy, { steps: 25 }); await wait(350); }
  await wait(800);
  await scroll(1150, 5000); await wait(1800);
  mark('landing_end');

  await p.goto(BASE + '/demo/smart-meter-stress'); await wait(1500);
  mark('demo');
  await p.getByRole('button', { name: 'Play the visit' }).click();
  await p.getByText('Open the dossier').waitFor({ timeout: 240000 });
  await wait(3500);
  mark('demo_end');
  await p.getByText('Open the dossier').click(); await wait(1800);
  mark('dossier');
  await wait(1500);
  await scroll(1300, 7000); await wait(1200); await scroll(1300, 6000); await wait(1500);
  mark('dossier_end');

  await p.goto(BASE + '/results'); await wait(1500);
  mark('results');
  await wait(1500); await scroll(900, 5000); await wait(1500); await scroll(900, 5000); await wait(1500);
  mark('results_end');
  await ctx.close(); await b.close();
  require('fs').writeFileSync(__dirname + '/marks.json', JSON.stringify(marks, null, 1));
  console.log(JSON.stringify(marks));
})().catch((e) => { console.error(e); process.exit(1); });
