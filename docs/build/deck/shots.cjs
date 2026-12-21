// Product screenshots for the deck, from the running prototype.
const { chromium } = require('playwright');
const OUT = __dirname + '/shots/';
const BASE = process.env.BASE || 'http://127.0.0.1:5173/#';
(async () => {
  const b = await chromium.launch();
  const desk = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  let p = await desk.newPage();
  // 1. landing hero, as first painted (the complete exchange)
  await p.goto(BASE + '/');
  await p.waitForSelector('#hero-title');
  await p.waitForTimeout(1100);
  await p.screenshot({ path: OUT + 'hero.png' });
  // 2. the stress test at step 6, the misread
  await p.goto(BASE + '/demo');
  await p.getByRole('button', { name: 'Jump to step 6' }).click();
  await p.waitForFunction(() => (document.querySelector('.sk-caption-step')?.textContent || '').startsWith('STEP 6 OF'), null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const el = document.querySelector('.sk-demo'); scrollTo(0, el.getBoundingClientRect().top + scrollY - 84); });
  await p.waitForTimeout(600);
  await p.screenshot({ path: OUT + 'stress.png' });
  // 3. the dossier after the whole visit
  await p.getByRole('button', { name: 'To the end' }).click();
  await p.getByText('Open the dossier').waitFor({ timeout: 60000 });
  await p.getByText('Open the dossier').click();
  await p.getByRole('heading', { name: 'At a glance' }).waitFor();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + 'dossier.png' });
  // 4. the same visit on a phone
  const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  p = await phone.newPage();
  await p.goto(BASE + '/demo');
  await p.getByRole('button', { name: 'Jump to step 6' }).click();
  await p.waitForFunction(() => (document.querySelector('.sk-caption-step')?.textContent || '').startsWith('STEP 6 OF'), null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + 'phone_full.png', fullPage: true });
  await b.close();
  console.log('shots done');
})().catch((e) => { console.error(e); process.exit(1); });
