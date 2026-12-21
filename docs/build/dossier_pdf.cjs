// node dossier_pdf.cjs <dossier.html> <out.pdf>
// Prints the self-contained dossier HTML to A4. The page sets its own size and margins (@page);
// the documents' typefaces are added at print time only, so the HTML file itself stays self-contained.
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const [, , html, pdf] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('requestfailed', (r) => errors.push('failed: ' + r.url()));
  await p.goto('file://' + path.resolve(html), { waitUntil: 'load' });
  await p.addStyleTag({ url: 'file://' + path.join(__dirname, 'fonts.css') });
  await p.evaluate(() => document.fonts.ready);
  if (errors.length) throw new Error(errors.join('; '));
  await p.pdf({ path: pdf, printBackground: true, preferCSSPageSize: true });
  await b.close();
})();
