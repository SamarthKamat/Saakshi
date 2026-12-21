const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await p.goto((process.env.BASE || 'http://127.0.0.1:5173/#') + '/demo');
  await p.getByRole('button', { name: 'Jump to step 7' }).click();
  await p.waitForFunction(() => (document.querySelector('.sk-caption-step')?.textContent || '').startsWith('STEP 7 OF'), null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const top = await p.evaluate(() => { const c = document.querySelector('.sk-caption'); const card = c.closest('section, .sk-panel, div'); return c.getBoundingClientRect().top + scrollY; });
  await p.evaluate((y) => scrollTo(0, y - 150), top);
  await p.waitForTimeout(500);
  await p.screenshot({ path: __dirname + '/shots/phone.png' });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
