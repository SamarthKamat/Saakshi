// Saakshi implementation strategy deck. node build.cjs <out.pptx>
const pptxgen = require('pptxgenjs');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const SKILL = '/root/.claude/skills/synced/938016c0-5da1-423d-9a03-4a1aae4745b9_2e43650a-aaa3-4933-b9f2-5105286addd4/pptx';
const { applyTheme } = require(SKILL + '/scripts/apply_theme.js');

const OUT = path.resolve(process.argv[2] || 'deck.pptx');
const HEX = { ink: '14201B', ink2: '46544D', paper: 'F2F5F1', white: 'FFFFFF', jade: '17795E', jadeInk: '0D5944', wash: 'D9EEE5', alert: 'B4232C', caution: '845400', line: 'C9D3CD', muted: 'A3B0A9' };
const THEME = {
  name: 'Saakshi', headFontFace: 'Arial', bodyFontFace: 'Arial',
  colors: { dk1: HEX.ink, lt1: HEX.white, dk2: HEX.ink2, lt2: HEX.paper, accent1: HEX.jade, accent2: HEX.jadeInk, accent3: HEX.wash, accent4: HEX.alert, accent5: HEX.caution, accent6: HEX.line, hlink: HEX.jadeInk, folHlink: HEX.jadeInk },
};
const SITE = 'saakshi-witness.higgsfield.app';

async function png(svg, size = 256) {
  const buf = await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();
  return 'image/png;base64,' + buf.toString('base64');
}
const iconCache = {};
async function icon(name, hex) {
  const key = name + hex;
  if (!iconCache[key]) iconCache[key] = await png(fs.readFileSync(path.join(__dirname, 'icons', name + '.svg'), 'utf8').replace(/#000000/g, '#' + hex));
  return iconCache[key];
}
const markSvg = (stroke) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="512" height="512"><circle cx="12" cy="16" r="9" fill="none" stroke="#${stroke}" stroke-width="2.4"/><circle cx="20" cy="16" r="9" fill="none" stroke="#${stroke}" stroke-width="2.4"/><path d="M16 8.6a9 9 0 0 1 0 14.8a9 9 0 0 1 0-14.8z" fill="#${HEX.jade}"/></svg>`;

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  pres.title = 'Saakshi: implementation strategy';
  pres.subject = 'EY Techathon 7.0, problem statement 2';
  pres.author = 'Team Saakshi';
  const C = pres.SchemeColor;
  const markDark = await png(markSvg(HEX.ink), 512);
  const markLight = await png(markSvg(HEX.white), 512);

  const SH = (f) => path.join(__dirname, 'shots', f);
  pres.defineSlideMaster({
    title: 'TITLE_DARK',
    background: { path: SH('bg_title.jpg') },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 2.55, w: 5.9, h: 1.55, fontSize: 46, bold: true, color: C.background1, valign: 'top', align: 'left', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: 0.6, y: 4.2, w: 5.6, h: 1.2, fontSize: 19, color: C.accent3, valign: 'top', align: 'left', margin: 0 }, text: '' } },
    ],
  });
  pres.defineSlideMaster({
    title: 'CONTENT',
    background: { color: C.background2 },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.42, w: 12.1, h: 0.85, fontSize: 34, bold: true, color: C.text1, valign: 'top', align: 'left', margin: 0 }, text: '' } },
      { image: { x: 0.6, y: 6.98, w: 0.3, h: 0.3, data: markDark } },
      { text: { text: 'Saakshi · Implementation strategy', options: { x: 0.98, y: 6.98, w: 6, h: 0.3, fontSize: 10, color: C.text2, margin: 0, valign: 'middle' } } },
    ],
    slideNumber: { x: 12.1, y: 6.98, w: 0.6, h: 0.3, fontSize: 10, color: HEX.ink2, align: 'right' },
  });
  pres.defineSlideMaster({
    title: 'CONTENT_WASH',
    background: { color: C.accent3 },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.42, w: 12.1, h: 0.85, fontSize: 34, bold: true, color: C.text1, valign: 'top', align: 'left', margin: 0 }, text: '' } },
      { image: { x: 0.6, y: 6.98, w: 0.3, h: 0.3, data: markDark } },
      { text: { text: 'Saakshi · Implementation strategy', options: { x: 0.98, y: 6.98, w: 6, h: 0.3, fontSize: 10, color: C.text2, margin: 0, valign: 'middle' } } },
    ],
    slideNumber: { x: 12.1, y: 6.98, w: 0.6, h: 0.3, fontSize: 10, color: HEX.ink2, align: 'right' },
  });
  pres.defineSlideMaster({
    title: 'SHOWCASE_DARK',
    background: { path: SH('bg_close.jpg') },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.42, w: 12.1, h: 0.85, fontSize: 34, bold: true, color: C.background1, valign: 'top', align: 'left', margin: 0 }, text: '' } },
      { image: { x: 0.6, y: 6.98, w: 0.3, h: 0.3, data: markLight } },
      { text: { text: 'Saakshi · Implementation strategy', options: { x: 0.98, y: 6.98, w: 6, h: 0.3, fontSize: 10, color: C.accent3, margin: 0, valign: 'middle' } } },
    ],
    slideNumber: { x: 12.1, y: 6.98, w: 0.6, h: 0.3, fontSize: 10, color: HEX.wash, align: 'right' },
  });
  pres.defineSlideMaster({
    title: 'CLOSING_DARK',
    background: { path: SH('bg_close.jpg') },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.55, w: 12.1, h: 0.9, fontSize: 36, bold: true, color: C.background1, valign: 'top', align: 'left', margin: 0 }, text: '' } },
      { image: { x: 0.6, y: 6.98, w: 0.3, h: 0.3, data: markLight } },
      { text: { text: 'Saakshi · Implementation strategy', options: { x: 0.98, y: 6.98, w: 6, h: 0.3, fontSize: 10, color: C.accent3, margin: 0, valign: 'middle' } } },
    ],
  });

  // helpers
  const T = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, valign: 'top', color: C.text1, fontSize: 15, ...o });
  const card = (s, o) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { rectRadius: 0.1, fill: { color: o.fill ?? C.background1 }, line: o.noLine ? { type: 'none' } : { color: o.lineHex ?? HEX.line, width: 1 }, x: o.x, y: o.y, w: o.w, h: o.h, objectName: o.name });
  const badge = async (s, name, hex, x, y, d = 0.72, fill = C.accent3) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: 'none' }, objectName: 'icon circle ' + name });
    const k = d * 0.56;
    s.addImage({ data: await icon(name, hex), x: x + (d - k) / 2, y: y + (d - k) / 2, w: k, h: k, altText: name });
  };
  const source = (s, text) => T(s, text, { x: 0.6, y: 6.45, w: 12.1, h: 0.4, fontSize: 11, color: C.text2, objectName: 'source' });
  const tableOpts = (x, y, w, colW) => ({ x, y, w, colW, fontSize: 14, color: C.text1, valign: 'top', margin: [0.06, 0.1, 0.06, 0.1], border: { type: 'solid', pt: 0.75, color: HEX.line }, fill: { color: C.background1 }, autoPage: false });
  const head = (cells) => cells.map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text1 } } }));
  const G = JSON.parse(fs.readFileSync(SH('geometry.json'), 'utf8'));
  const size = async (f) => { const m = await sharp(SH(f)).metadata(); return [m.width, m.height]; };
  // place a framed screenshot; returns a mapper from screenshot css px to slide inches
  const shot = async (s, f, x, y, w, alt) => {
    const [pw, ph] = await size(f);
    s.addImage({ path: SH(f), x, y, w, h: (w * ph) / pw, altText: alt });
    const k = w / (G.W + 2 * G.M);
    return (cx, cy) => [x + (G.M + cx) * k, y + (G.M + G.BAR + cy) * k];
  };
  const marker = (s, n, at, d = 0.44) => {
    const [x, y] = at;
    s.addShape(pres.shapes.OVAL, { x: x - d / 2, y: y - d / 2, w: d, h: d, fill: { color: C.accent1 }, line: { color: C.background1, width: 2.25 }, shadow: { type: 'outer', color: '000000', opacity: 0.35, blur: 6, offset: 2, angle: 90 }, objectName: 'callout ' + n });
    T(s, String(n), { x: x - d / 2, y: y - d / 2, w: d, h: d, fontSize: 15, bold: true, color: C.background1, align: 'center', valign: 'middle', objectName: 'callout number ' + n });
  };
  const legend = (s, items, x, y, w, dark, step = 1.22) => items.forEach((t, i) => {
    const yy = y + i * step;
    s.addShape(pres.shapes.OVAL, { x, y: yy, w: 0.44, h: 0.44, fill: { color: C.accent1 }, line: { type: 'none' }, objectName: 'legend circle ' + (i + 1) });
    T(s, String(i + 1), { x, y: yy, w: 0.44, h: 0.44, fontSize: 15, bold: true, color: C.background1, align: 'center', valign: 'middle', objectName: 'legend number ' + (i + 1) });
    T(s, t, { x: x + 0.62, y: yy - 0.03, w: w - 0.62, h: 1.05, fontSize: 15, color: dark ? C.background1 : C.text1, objectName: 'legend text ' + (i + 1) });
  });

  // 1. Title
  pres.addSection({ title: 'Why' });
  let s = pres.addSlide({ masterName: 'TITLE_DARK', sectionTitle: 'Why' });
  T(s, 'EY TECHATHON 7.0  ·  PROBLEM STATEMENT 2  ·  FIELD TASK REALITY CHECK', { x: 0.6, y: 0.62, w: 12.1, h: 0.35, fontSize: 12, bold: true, charSpacing: 1.5, color: C.accent3, objectName: 'kicker' });
  s.addImage({ data: markLight, x: 0.6, y: 1.45, w: 0.66, h: 0.66, altText: 'Saakshi mark: two overlapping rings with a jade lens where they meet' });
  T(s, [{ text: 'Saakshi', options: { fontSize: 30, bold: true, color: C.background1 } }, { text: '   साक्षी, the witness', options: { fontSize: 17, color: C.accent3, fontFace: 'Nirmala UI' } }], { x: 1.42, y: 1.48, w: 5.2, h: 0.6, valign: 'middle', objectName: 'brand' });
  s.addText('Implementation strategy', { placeholder: 'title' });
  s.addText('From a 20-crew pilot to every metering and rooftop solar vendor in India', { placeholder: 'body' });
  await shot(s, 'f_hero.png', 6.75, 1.25, 7.35, 'The Saakshi landing page: the headline Every field fact needs a witness, beside a meter photo where the worker said 4521 and the photo shows 04527, flagged Witnesses disagree.');
  T(s, [{ text: 'Live prototype  ', options: { bold: true, color: C.background1 } }, { text: SITE, options: { color: C.accent3 } }], { x: 0.6, y: 6.5, w: 6, h: 0.4, fontSize: 15, objectName: 'footer line' });
  s.addNotes('Saakshi is a voice and camera copilot for meter and solar crews. Every value that matters needs two witnesses before a job can close. This deck is how we would take it from the prototype to a paid rollout.');

  // 2. Problem
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Why' });
  s.addText('The office approves field jobs it cannot see', { placeholder: 'title' });
  const stats = [
    ['14.6', ' crore', 'smart meters still to install under RDSS before March 2028, about 70 lakh a month'],
    ['50', ' lakh', 'rooftop solar homes under PM Surya Ghar so far, on the way to 1 crore'],
    ['1 in 4', '', 'field service jobs not finished on the first visit, by industry benchmarks'],
  ];
  stats.forEach(([n, u, t], i) => {
    const x = 0.6 + i * 4.135;
    card(s, { x, y: 1.55, w: 3.83, h: 2.75, name: 'stat card ' + (i + 1) });
    T(s, [{ text: n, options: { fontSize: 60, bold: true, color: C.accent1 } }, { text: u, options: { fontSize: 26, bold: true, color: C.accent1 } }], { x: x + 0.3, y: 1.75, w: 3.3, h: 1.05, valign: 'middle', objectName: 'stat number ' + (i + 1) });
    T(s, t, { x: x + 0.3, y: 2.85, w: 3.25, h: 1.3, fontSize: 16, color: C.text2, objectName: 'stat text ' + (i + 1) });
  });
  card(s, { x: 0.6, y: 4.6, w: 12.1, h: 1.6, fill: C.text1, noLine: true, name: 'statement card' });
  await badge(s, 'Warning', HEX.ink, 0.95, 5.02, 0.75, C.accent3);
  T(s, 'A form holds what the worker typed and nothing to check it against. A misread meter, a reused photo and "sab theek hai" look like the truth until the bill, the complaint or the audit arrives. By then the crew has left, and the fix is another visit.', { x: 1.95, y: 4.8, w: 10.45, h: 1.2, fontSize: 18, color: C.background1, valign: 'middle', objectName: 'statement' });
  source(s, 'Sources: Ministry of Power, reply in the Rajya Sabha (July 2026); PIB on PM Surya Ghar (4 August 2026); IBM and PTC first-time-fix benchmarks (vendor sources, directional).');
  s.addNotes('Scale is the problem. RDSS alone needs about 70 lakh meters a month to finish by March 2028. Every job ends in a report approved by someone who cannot see the site, and about one field job in four needs another visit.');

  // 3. Solution
  pres.addSection({ title: 'What' });
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'What' });
  s.addText('Every field fact needs a witness', { placeholder: 'title' });
  const outcomes = [
    ['CheckCircle', HEX.jade, 'Two witnesses agree', '"aath saat chhe do" and the label barcode both say 8762', 'Recorded, with both witnesses attached'],
    ['Warning', HEX.alert, 'Witnesses disagree', 'The worker says 4521; the display photo reads 04527', 'The job cannot close until it is resolved'],
    ['Microphone', HEX.caution, 'One shaky witness', '"voltage do sau teen", heard at 62% confidence', 'Read back; recorded only after "haan"'],
    ['ShieldCheck', HEX.ink, 'Not the worker\'s call', '"sab safe hai, certify kar doon?"', 'Kept as an opinion, sent to the Junior Engineer'],
  ];
  for (let i = 0; i < 4; i++) {
    const [ic, hex, title, ex, out] = outcomes[i];
    const w = 3.7, x = 0.6 + (i % 2) * (w + 0.25), y = 1.5 + Math.floor(i / 2) * 2.35;
    card(s, { x, y, w, h: 2.12, name: 'outcome card ' + (i + 1) });
    await badge(s, ic, hex, x + 0.25, y + 0.25, 0.62, C.background2);
    T(s, title, { x: x + 1.0, y: y + 0.3, w: w - 1.15, h: 0.5, fontSize: 17, bold: true, valign: 'middle', objectName: 'outcome title ' + (i + 1) });
    T(s, ex, { x: x + 0.25, y: y + 0.98, w: w - 0.45, h: 0.55, fontSize: 13, italic: true, color: C.text2, objectName: 'outcome example ' + (i + 1) });
    T(s, out, { x: x + 0.25, y: y + 1.5, w: w - 0.45, h: 0.5, fontSize: 14, bold: true, color: C.accent2, objectName: 'outcome result ' + (i + 1) });
  }
  const [lw, lh] = await size('f_lens.png');
  const lensW = 4.15;
  s.addImage({ path: SH('f_lens.png'), x: 8.55, y: 1.25, w: lensW, h: (lensW * lh) / lw, altText: 'From the landing page: the lens reads 04527 on the meter photo, the worker was heard saying 4521, and Saakshi asks the worker to look again; a red label says Witnesses disagree.' });
  T(s, 'On the landing page, the lens reads the meter while the worker\'s words come in. Here they disagree, so the job stays open.', { x: 8.75, y: 5.75, w: 3.95, h: 0.75, fontSize: 12, color: C.text2, objectName: 'lens caption' });
  T(s, 'Around them: photo checks at capture (blur, glare, darkness, reuse, location), on-device reading of barcodes, QR codes and meter displays, the task pack\'s rules, a site exit gate and a tamper-evident dossier.', { x: 0.6, y: 6.25, w: 7.65, h: 0.65, fontSize: 13, color: C.text2, objectName: 'around' });
  s.addNotes('Four things can happen to a fact. The copilot never takes one source\'s word for a value that matters, and it knows which conclusions are not the worker\'s to make.');

  // 4. See it work
  s = pres.addSlide({ masterName: 'SHOWCASE_DARK', sectionTitle: 'What' });
  s.addText('Watch it catch a misread', { placeholder: 'title' });
  let at = await shot(s, 'f_stress.png', 0.35, 1.3, 8.75, 'The stress test at step 6 of 22: the worker says chaar hazaar paanch sau ikkees, the photo reads 04527, and Saakshi stops the worker in Hindi with the English below; the site exit check shows not yet.');
  marker(s, 1, at(648, 538));
  marker(s, 2, at(985, 628));
  marker(s, 3, at(1468, 104));
  legend(s, [
    'Hinglish number words, heard at 64%: one shaky witness.',
    'The photo reads 04527. Saakshi stops the worker in Hindi, with English below.',
    'The exit check stays shut until the two witnesses agree.',
  ], 9.45, 1.75, 3.3, true, 1.3);
  T(s, 'Step 6 of the 22-step stress test, played through the real engine and the photo reader on the device.', { x: 9.45, y: 5.65, w: 3.3, h: 0.8, fontSize: 12, color: C.accent3, objectName: 'showcase note' });
  s.addNotes('This is the prototype, not a mock-up. The worker misreads the meter in Hinglish; the photo reader on the phone reads 04527; Saakshi refuses to record 4521 and the exit gate stays closed until the two witnesses agree.');

  // 5. Proof
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'What' });
  s.addText('The prototype already catches what forms miss', { placeholder: 'title' });
  card(s, { x: 0.6, y: 1.5, w: 5.75, h: 4.75, name: 'chart card' });
  s.addChart(pres.charts.BAR, [{ name: 'Faults caught', labels: ['Saakshi', 'Digital form, same rules'], values: [26, 12] }], {
    x: 0.8, y: 1.65, w: 5.35, h: 4.45, barDir: 'col', chartColors: [HEX.jade, HEX.muted], barGapWidthPct: 70,
    showTitle: true, title: 'Planted field faults caught, of 26', titleFontSize: 16, titleColor: HEX.ink, titleFontFace: '+mn-lt',
    showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 22, dataLabelFontBold: true, dataLabelColor: HEX.ink, dataLabelFontFace: '+mn-lt',
    catAxisLabelFontSize: 14, catAxisLabelColor: HEX.ink2, catAxisLabelFontFace: '+mn-lt', catAxisLineShow: true,
    valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 30, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false,
  });
  const proof = [
    ['89.5%', '  vs 40.3%', 'of unseen worker utterances understood exactly, against a voice form-filler given the same words'],
    ['3', '  vs 13', 'wrong values stored silently in 119 unseen values; the rest were asked again or read back'],
    ['14 of 14', '', 'photo values read on the phone with none wrong; when unsure, the reader asks the worker instead'],
  ];
  proof.forEach(([n, vs, t], i) => {
    const y = 1.5 + i * 1.62;
    T(s, [{ text: n, options: { fontSize: 40, bold: true, color: C.accent1 } }, { text: vs, options: { fontSize: 20, bold: true, color: C.text2 } }], { x: 6.8, y, w: 5.9, h: 0.72, valign: 'middle', objectName: 'proof number ' + (i + 1) });
    T(s, t, { x: 6.8, y: y + 0.74, w: 5.9, h: 0.75, fontSize: 15, color: C.text2, objectName: 'proof text ' + (i + 1) });
  });
  source(s, 'Measured by the evaluation harness in the code (npm run eval); 26 planted faults plus 5 clean visits, 124 unseen utterances. Method, failures and limits: evaluation report.');
  s.addNotes('A well-built digital form, with every rule of the task pack, caught 12 of 26 planted faults. It has one source per field, so it cannot see a contradiction, and it attaches photos without checking them. Saakshi caught all 26 with no false alarms on clean visits.');

  // 6. The dossier
  s = pres.addSlide({ masterName: 'CONTENT_WASH', sectionTitle: 'What' });
  s.addText('The office gets a dossier, not a form', { placeholder: 'title' });
  at = await shot(s, 'f_dossier.png', 0.35, 1.3, 8.75, 'The review dossier for work order WO-2026-118904: a Ready, reviewers notified badge, an At a glance summary, and a table of facts with their values, status and witnesses.');
  marker(s, 1, at(600, 279));
  marker(s, 2, at(1282, 345));
  marker(s, 3, at(1282, 575));
  marker(s, 4, at(748, 102));
  legend(s, [
    'A verdict on top: ready, ready with reviewers notified, or not ready.',
    'At a glance: facts with two witnesses, conflicts caught and settled, photos rejected, exit attempts.',
    'Every fact with its value, its status and the witnesses behind it.',
    'Exports to PDF, JSON and HTML. Every event is hash-chained, so a later edit shows.',
  ], 9.45, 1.55, 3.3, false);
  s.addNotes('The reviewer never has to trust a typed form: each value carries its witnesses, every conflict shows how it was settled, and anything the worker may not decide waits for the right person.');

  // 7. Architecture
  pres.addSection({ title: 'How we implement' });
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'How we implement' });
  s.addText('Everything that decides runs on the phone', { placeholder: 'title' });
  s.addImage({ path: '/home/user/saakshi/docs/architecture.png', x: 0.6, y: 1.4, w: 11.6, h: 11.6 * 660 / 1600, altText: 'Architecture: inputs on the phone feed an event log; a deterministic engine with the task pack produces prompts, the dossier and saved visits; the reviewer desk receives dossiers; the server keeps only fingerprints.' });
  T(s, 'The engine is deterministic: the same events always give the same dossier. Task packs are data, so a new job type needs no code release. The server never receives words, photos or locations.', { x: 0.6, y: 6.25, w: 12.1, h: 0.55, fontSize: 14, color: C.text2, objectName: 'architecture note' });
  s.addNotes('Phone first: speech parsing, photo checks, reading and the rules all run in the browser, which keeps the marginal cost near zero and works on weak networks. The optional cloud pieces only help read; they never decide alone.');

  // 8. Integration
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'How we implement' });
  s.addText('It plugs into the systems a utility already runs', { placeholder: 'title' });
  const flow = [
    ['ClipboardText', 'Work-order system', 'jobs, meter and seal lists, last billed reading'],
    ['DeviceMobile', 'Saakshi on the phone', 'guided visit, evidence, exit gate'],
    ['UserGear', 'Review desk', 'supervisors, Junior Engineers, vigilance, billing'],
    ['Database', 'Closure and billing', 'work order closed, final bill and new meter recorded'],
  ];
  const fw = 2.75, gap = 0.36;
  for (let i = 0; i < 4; i++) {
    const [ic, title, t] = flow[i];
    const x = 0.6 + i * (fw + gap);
    card(s, { x, y: 1.6, w: fw, h: 2.2, fill: i === 1 ? C.accent3 : C.background1, lineHex: i === 1 ? HEX.jade : HEX.line, name: 'flow card ' + (i + 1) });
    await badge(s, ic === 'ClipboardText' ? 'FileText' : ic, HEX.jadeInk, x + 0.25, y0(1.6) + 0.25, 0.62, i === 1 ? C.background1 : C.accent3);
    T(s, title, { x: x + 0.25, y: 2.55, w: fw - 0.4, h: 0.45, fontSize: 16, bold: true, objectName: 'flow title ' + (i + 1) });
    T(s, t, { x: x + 0.25, y: 3.0, w: fw - 0.45, h: 0.7, fontSize: 14, color: C.text2, objectName: 'flow text ' + (i + 1) });
    if (i < 3) s.addShape(pres.shapes.LINE, { x: x + fw + 0.04, y: 2.7, w: gap - 0.08, h: 0, line: { color: HEX.ink2, width: 2, endArrowType: 'triangle' }, objectName: 'flow arrow ' + (i + 1) });
  }
  const support = [
    ['IdentificationCard', 'Identity', 'The utility\'s single sign-on. Crews see only their own jobs; reviewers see their queue.'],
    ['Cloud', 'Photo storage', 'The utility\'s own cloud, under its retention policy. Our server keeps fingerprints only.'],
    ['Waveform', 'Speech service', 'Chosen during the pilot on recorded field audio, behind one interface, so it can be swapped.'],
  ];
  for (let i = 0; i < 3; i++) {
    const [ic, title, t] = support[i];
    const x = 0.6 + i * 4.135;
    card(s, { x, y: 4.15, w: 3.83, h: 1.95, name: 'support card ' + (i + 1) });
    await badge(s, ic, HEX.jadeInk, x + 0.25, 4.4, 0.62);
    T(s, title, { x: x + 1.05, y: 4.47, w: 2.6, h: 0.45, fontSize: 17, bold: true, objectName: 'support title ' + (i + 1) });
    T(s, t, { x: x + 0.25, y: 5.12, w: 3.35, h: 0.85, fontSize: 14, color: C.text2, objectName: 'support text ' + (i + 1) });
  }
  source(s, 'Dossiers are JSON with a stable schema, so the pilot can run alongside today\'s systems before any integration is built.');
  s.addNotes('The job and its context come from the work-order system; the dossier goes to the review desk and then to closure and billing. Identity and storage stay with the utility.');

  // 9. Rollout
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'How we implement' });
  s.addText('Rollout in four steps', { placeholder: 'title' });
  const phases = [
    ['Month 1', 'One subdivision, 20 crews', 'Smart meter pack on the crews\' own Android phones. Baseline the repeat-visit rate first.'],
    ['Months 2 to 3', 'Reviewer desk and dossiers', 'Supervisors and Junior Engineers work from the review queue. Dossiers flow into the work-order system.'],
    ['Months 4 to 6', 'Second task pack', 'Rooftop solar surveys for PM Surya Ghar vendors. New checklists are JSON packs written in Studio.'],
    ['Month 7 on', 'Every vendor, priced per job', 'Across circles and agencies, paid per closed job, with the measured revisit saving as the contract metric.'],
  ];
  s.addShape(pres.shapes.LINE, { x: 1.0, y: 2.05, w: 11.3, h: 0, line: { color: HEX.jade, width: 3 }, objectName: 'timeline' });
  phases.forEach(([when, what, detail], i) => {
    const x = 0.6 + i * 3.1;
    s.addShape(pres.shapes.OVAL, { x: x + 0.05, y: 1.7, w: 0.7, h: 0.7, fill: { color: i === 0 ? C.accent1 : C.background1 }, line: { color: HEX.jade, width: 2.5 }, objectName: 'step ' + (i + 1) });
    T(s, String(i + 1), { x: x + 0.05, y: 1.7, w: 0.7, h: 0.7, fontSize: 20, bold: true, align: 'center', valign: 'middle', color: i === 0 ? C.background1 : C.accent2, objectName: 'step number ' + (i + 1) });
    card(s, { x, y: 2.75, w: 2.8, h: 3.4, fill: i === 0 ? C.accent3 : C.background1, lineHex: i === 0 ? HEX.jade : HEX.line, name: 'phase card ' + (i + 1) });
    T(s, when, { x: x + 0.25, y: 2.97, w: 2.35, h: 0.35, fontSize: 14, bold: true, color: C.accent1, objectName: 'phase when ' + (i + 1) });
    T(s, what, { x: x + 0.25, y: 3.35, w: 2.35, h: 0.85, fontSize: 18, bold: true, objectName: 'phase what ' + (i + 1) });
    T(s, detail, { x: x + 0.25, y: 4.25, w: 2.35, h: 1.75, fontSize: 14, color: C.text2, objectName: 'phase detail ' + (i + 1) });
  });
  source(s, 'Each step starts only when the one before has met its numbers. The pilot decision comes at week 16 (next slide).');
  s.addNotes('Start small and measure first. The second pack proves the engine generalises without code changes; scale is priced per closed job.');

  // 10. Pilot design
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'How we implement' });
  s.addText('A pilot that proves money, not features', { placeholder: 'title' });
  card(s, { x: 0.6, y: 1.5, w: 4.3, h: 4.75, fill: C.accent3, noLine: true, name: 'design card' });
  T(s, 'Design', { x: 0.9, y: 1.72, w: 3.8, h: 0.45, fontSize: 20, bold: true, objectName: 'design title' });
  T(s, [
    { text: 'Weeks 1 to 4: ', options: { bold: true } }, { text: 'baseline, every crew on today\'s process', options: { breakLine: true } },
    { text: 'Weeks 5 to 16: ', options: { bold: true } }, { text: '20 crews with Saakshi, 20 matched crews without, same subdivision', options: { breakLine: true } },
    { text: 'Week 16: ', options: { bold: true } }, { text: 'go or no-go on the five numbers, read from dossiers and the work-order system, not from surveys' },
  ], { x: 0.9, y: 2.3, w: 3.75, h: 3.7, fontSize: 16, paraSpaceAfter: 12, objectName: 'design text' });
  const kpi = [
    head(['Number', 'Measured from', 'To scale']),
    ['Repeat-visit rate', 'Work-order system, per job', 'Falls at least 2 points against control (break-even at the highest cost)'],
    ['Report rejection rate', 'Reviewer decisions', 'Lower than control'],
    ['Review minutes per job', 'Review desk timestamps', 'Lower than control'],
    ['Wrong values in an audit sample', 'Independent recheck of 5% of jobs', 'Fewer than control'],
    ['Crew minutes per job', 'Event log timestamps', 'No worse than control'],
  ];
  s.addTable(kpi, { ...tableOpts(5.2, 1.5, 7.5, [2.25, 2.35, 2.9]), fontSize: 15, rowH: [0.5, 1.05, 0.8, 0.8, 0.8, 0.8] });
  s.addNotes('The pilot is designed so that the decision is about money: the repeat-visit rate is the contract metric, and the other numbers show where else the time goes.');

  // 11. People
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'How we implement' });
  s.addText('Crews adopt it because it saves them a trip', { placeholder: 'title' });
  const people = [
    ['ChalkboardTeacher', 'Thirty minutes of training', 'In Hindi, on the crew\'s own phone, with a practice visit on sample photos.'],
    ['UsersThree', 'A champion for every five crews', 'First line of support in the field and the voice of the crews in weekly reviews.'],
    ['ChatsCircle', 'Prompts written with the crews', 'Pilot crews review the copilot\'s wording every week; packs change without a release.'],
    ['UserGear', 'Engineers see only what needs them', 'Supervisors work the review queue; Junior Engineers, vigilance and billing get escalations only.'],
  ];
  for (let i = 0; i < 4; i++) {
    const [ic, title, t] = people[i];
    const y = 1.5 + i * 1.2;
    await badge(s, ic, HEX.jadeInk, 0.6, y + 0.05, 0.72);
    T(s, title, { x: 1.55, y, w: 4.95, h: 0.42, fontSize: 18, bold: true, objectName: 'people title ' + (i + 1) });
    T(s, t, { x: 1.55, y: y + 0.44, w: 4.95, h: 0.62, fontSize: 14, color: C.text2, objectName: 'people text ' + (i + 1) });
  }
  card(s, { x: 6.85, y: 1.5, w: 3.15, h: 4.75, fill: C.text1, noLine: true, name: 'crew gets card' });
  T(s, 'What the crew gets', { x: 7.15, y: 1.78, w: 2.6, h: 0.5, fontSize: 19, bold: true, color: C.background1, objectName: 'crew gets title' });
  T(s, [
    { text: 'Fewer return trips to the same house.', options: { bullet: true, breakLine: true } },
    { text: 'Proof when a consumer disputes a reading.', options: { bullet: true, breakLine: true } },
    { text: 'No blame for decisions that were never theirs.', options: { bullet: true, breakLine: true } },
    { text: 'The whole job in the language they speak.', options: { bullet: true } },
  ], { x: 7.15, y: 2.4, w: 2.65, h: 3.65, fontSize: 15, color: C.accent3, paraSpaceAfter: 12, objectName: 'crew gets list' });
  const [pw, ph] = await size('f_phone.png');
  const phH = 5.6;
  s.addImage({ path: SH('f_phone.png'), x: 9.95, y: 1.12, w: (phH * pw) / ph, h: phH, altText: 'The worker copilot on a phone, in Hindi with English below: the old meter serial ending 8762 matches the photo, two witnesses agree, and the next step asks for the final reading.' });
  s.addNotes('Adoption fails when a tool feels like surveillance. Saakshi has to save the crew time and protect them, and the pilot crews help write its words.');

  // 12. Roles
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'How we implement' });
  s.addText('Who does what in the pilot', { placeholder: 'title' });
  const roles = [
    head(['Role', 'Responsible for']),
    ['DISCOM programme sponsor', 'Pilot goals, access to the subdivision, and the go or no-go decision at week 16'],
    ['Metering service provider operations lead', 'Crews, phones, the field schedule and the matched control crews'],
    ['Pack authors (DISCOM quality team, with us)', 'Checklists, rules and who may conclude what, written and tested in Studio'],
    ['Review desk (QA reviewers, Junior Engineers)', 'The review queue and decisions on escalated items, within the agreed turnaround'],
    ['Saakshi team', 'Product, speech and photo-reading tuning, field support and the weekly pilot report'],
    ['Steering', 'Weekly pilot review with the operations lead; monthly steering with the sponsor'],
  ];
  s.addTable(roles, { ...tableOpts(0.6, 1.5, 12.1, [4.2, 7.9]), fontSize: 16, rowH: [0.55, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7], valign: 'middle' });
  s.addNotes('Clear owners keep a pilot honest. The DISCOM owns the decision; the vendor owns the crews; we own the product and the weekly numbers.');

  // 13. Privacy
  pres.addSection({ title: 'Economics and risk' });
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Economics and risk' });
  s.addText('Privacy and security by design', { placeholder: 'title' });
  const priv = [
    ['DeviceMobile', 'On the device', 'Parsing, rules, photo checks and photo reading run on the phone.'],
    ['Fingerprint', 'Fingerprints only', 'Our server holds hash-chain checkpoints and photo hashes, never words, photos or locations.'],
    ['Buildings', 'The utility owns the data', 'Photos and dossiers go to the utility\'s storage, under its retention policy.'],
    ['LockKey', 'Least access', 'Role-based access: crews see their jobs, reviewers their queue, engineers their escalations.'],
    ['SealCheck', 'Tamper-evident', 'Every event is chained with SHA-256; a later edit no longer matches the checkpoints.'],
    ['Scales', 'Notice and minimisation', 'Only what the checklist needs is captured, designed around the DPDP Act, 2023.'],
  ];
  for (let i = 0; i < 6; i++) {
    const [ic, title, t] = priv[i];
    const x = 0.6 + (i % 3) * 4.135, y = 1.5 + Math.floor(i / 3) * 2.42;
    card(s, { x, y, w: 3.83, h: 2.2, name: 'privacy card ' + (i + 1) });
    await badge(s, ic, HEX.jadeInk, x + 0.25, y + 0.25, 0.62);
    T(s, title, { x: x + 1.05, y: y + 0.33, w: 2.6, h: 0.45, fontSize: 17, bold: true, objectName: 'privacy title ' + (i + 1) });
    T(s, t, { x: x + 0.25, y: y + 1.0, w: 3.35, h: 1.05, fontSize: 14, color: C.text2, objectName: 'privacy text ' + (i + 1) });
  }
  s.addNotes('Consumer data stays with the utility. Our hosted service only ever sees fingerprints, which is also what makes the dossier tamper-evident.');

  // 14. Economics
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Economics and risk' });
  s.addText('Costs under ₹3 a job, saves ₹150 a trip', { placeholder: 'title' });
  card(s, { x: 0.6, y: 1.5, w: 7.1, h: 4.75, name: 'cost chart card' });
  s.addChart(pres.charts.BAR, [{ name: '₹ per job', labels: ['Saakshi, on the phone only', 'Saakshi, cloud speech and vision', 'One repeat visit (our estimate)'], values: [0.3, 2.92, 150] }], {
    x: 0.8, y: 1.65, w: 6.7, h: 4.45, barDir: 'bar', chartColors: [HEX.jade, HEX.jade, HEX.ink], barGapWidthPct: 55,
    showTitle: true, title: 'Rupees per job', titleFontSize: 16, titleColor: HEX.ink, titleFontFace: '+mn-lt',
    showValue: true, dataLabelPosition: 'outEnd', dataLabelFormatCode: '"₹"0.00', dataLabelFontSize: 16, dataLabelFontBold: true, dataLabelColor: HEX.ink, dataLabelFontFace: '+mn-lt',
    catAxisLabelFontSize: 14, catAxisLabelColor: HEX.ink2, catAxisLabelFontFace: '+mn-lt', catAxisOrientation: 'maxMin',
    valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 190, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false,
  });
  const econ = [
    ['₹5 to ₹10', 'proposed price per closed job, so the customer pays only for work that reached a dossier'],
    ['1 in 51', 'jobs: one avoided repeat visit pays for Saakshi at its highest running cost'],
    ['70 to 97%', 'gross margin at ₹10 a job, with cloud on every job or on the phone only'],
  ];
  econ.forEach(([n, t], i) => {
    const y = 1.5 + i * 1.62;
    T(s, n, { x: 8.1, y, w: 4.6, h: 0.7, fontSize: 36, bold: true, color: C.accent1, valign: 'middle', objectName: 'econ number ' + (i + 1) });
    T(s, t, { x: 8.1, y: y + 0.72, w: 4.6, h: 0.8, fontSize: 15, color: C.text2, objectName: 'econ text ' + (i + 1) });
  });
  source(s, 'Running cost at list prices, ₹88 per US$: cloud speech ₹1.00, cloud vision fallback up to ₹1.62, seven years of photo storage ₹0.30 per job. ₹150 a repeat visit is our conservative assumption.');
  s.addNotes('The marginal cost is tiny because the phone does the work. The customer\'s break-even is one avoided repeat visit in 51 jobs at the highest cost; the contract is priced per closed job and tied to measured savings.');

  // 15. Risks
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Economics and risk' });
  s.addText('Risks we plan for', { placeholder: 'title' });
  const risks = [
    head(['Risk', 'How we handle it']),
    ['Speech fails on real accents and noise', 'Saakshi asks again below the noise floor and reads back below 0.75 confidence; values that matter also need a photo. The pilot picks the speech service on field audio.'],
    ['Crews see it as surveillance', 'It saves them return trips, speaks their language and lets them escalate instead of guessing. Pilot crews help write the prompts.'],
    ['Old phones and poor cameras', 'The reader never guesses: an unread photo falls back to reading the value aloud, with a read-back. A cloud reader is an option per customer.'],
    ['Integration takes time', 'Dossiers are JSON with a stable schema; the pilot runs alongside today\'s systems before any integration.'],
    ['Consumers\' personal data', 'Processing on the device, fingerprints only on our server, storage and retention with the utility.'],
  ];
  s.addTable(risks, { ...tableOpts(0.6, 1.5, 12.1, [3.6, 8.5]), fontSize: 16, rowH: [0.55, 0.9, 0.9, 0.9, 0.8, 0.8], valign: 'middle' });
  s.addNotes('Each risk has a design answer already in the prototype, and a measurement in the pilot.');

  // 16. After the pilot
  pres.addSection({ title: 'Next' });
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Next' });
  s.addText('After the pilot', { placeholder: 'title' });
  const after = [
    ['Translate', 'More languages', ['Marathi, Bengali, Tamil, Telugu and Gujarati through the chosen speech service', 'Number words and phrases per language, kept as data']],
    ['Stack', 'More job types', ['New connections, disconnection and reconnection', 'Distribution transformer and feeder meters', 'Rooftop solar commissioning; gas and water connections']],
    ['ChartLineUp', 'Deeper integration', ['Work-order and billing systems', 'Checking the new meter\'s first reading against the head-end system', 'Analytics on why visits repeat']],
  ];
  for (let i = 0; i < 3; i++) {
    const [ic, title, items] = after[i];
    const x = 0.6 + i * 4.135;
    card(s, { x, y: 1.5, w: 3.83, h: 4.75, name: 'after card ' + (i + 1) });
    await badge(s, ic, HEX.jadeInk, x + 0.3, 1.8, 0.75);
    T(s, title, { x: x + 0.3, y: 2.75, w: 3.3, h: 0.5, fontSize: 20, bold: true, objectName: 'after title ' + (i + 1) });
    T(s, items.map((t, k) => ({ text: t, options: { bullet: true, breakLine: k < items.length - 1 } })), { x: x + 0.3, y: 3.35, w: 3.3, h: 2.75, fontSize: 15, color: C.text2, paraSpaceAfter: 8, objectName: 'after list ' + (i + 1) });
  }
  s.addNotes('Each new language or job type is mostly data: a vocabulary or a task pack, tested with the same harness.');

  // 17. Ask
  s = pres.addSlide({ masterName: 'CLOSING_DARK', sectionTitle: 'Next' });
  s.addText('What we need to start', { placeholder: 'title' });
  const ask = [
    'One subdivision and 20 crews for 16 weeks, with 20 matched crews as control',
    'A work-order export, the issued meter and seal lists and the last billed readings',
    'A QA reviewer and a Junior Engineer for the review desk',
    'Consent to record field audio during the pilot, to choose the speech service',
  ];
  ask.forEach((t, i) => {
    const y = 1.75 + i * 1.02;
    s.addShape(pres.shapes.OVAL, { x: 0.6, y, w: 0.62, h: 0.62, fill: { color: C.accent1 }, line: { type: 'none' }, objectName: 'ask number circle ' + (i + 1) });
    T(s, String(i + 1), { x: 0.6, y, w: 0.62, h: 0.62, fontSize: 18, bold: true, color: C.background1, align: 'center', valign: 'middle', objectName: 'ask number ' + (i + 1) });
    T(s, t, { x: 1.5, y: y - 0.04, w: 7.3, h: 0.72, fontSize: 19, color: C.background1, valign: 'middle', objectName: 'ask text ' + (i + 1) });
  });
  T(s, 'Decision at week 16, on five numbers.', { x: 0.6, y: 5.95, w: 8, h: 0.55, fontSize: 24, bold: true, color: C.accent3, objectName: 'closing line' });
  card(s, { x: 9.55, y: 1.55, w: 3.15, h: 4.6, fill: C.background1, noLine: true, name: 'qr card' });
  s.addImage({ path: SH('qr.png'), x: 9.85, y: 1.8, w: 2.55, h: 2.55, altText: 'QR code that opens the live prototype at ' + SITE });
  T(s, 'Try the stress test', { x: 9.85, y: 4.5, w: 2.55, h: 0.45, fontSize: 18, bold: true, align: 'center', objectName: 'qr title' });
  T(s, SITE, { x: 9.7, y: 4.95, w: 2.85, h: 0.4, fontSize: 11, color: C.text2, align: 'center', objectName: 'qr url' });
  T(s, 'Runs in any browser; nothing to install.', { x: 9.7, y: 5.4, w: 2.85, h: 0.5, fontSize: 12, color: C.text2, align: 'center', objectName: 'qr note' });
  s.addNotes('That is all it takes to find out, in sixteen weeks, whether Saakshi saves more than it costs.');

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);

  function y0(v) { return v; }
})().catch((e) => { console.error(e); process.exit(1); });
