// Visual components for the submission documents: charts, cards and diagrams as HTML/SVG strings.
// Every number comes from the evaluation results (web/eval/results.json), the sample dossier or the
// sources cited in the business case; nothing here is typed in twice by hand.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = '/home/user/saakshi';
const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/eval/results.json'), 'utf8'));
const DOSSIER = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/sample-dossier/S-smart-meter-stress-mxvepv40.dossier.json'), 'utf8'));
const SHOTS = path.join(ROOT, 'docs/build/deck/shots');
const ICONS = path.join(__dirname, 'icons');

// Ink, surfaces and the validated chart palettes (see the dataviz checks in the build notes).
const C = {
  ink: '#14201b', ink2: '#46544d', ink3: '#6b7a72', hair: '#e5ebe7', axis: '#c5cfc9',
  jade: '#128a68', jadeInk: '#0d5944', soft: '#d9eee5', wash: '#ecf6f1', paper: '#f2f5f1',
  gray: '#8a9690', // context series (the comparison system)
  ok: '#128a68', warn: '#e3a21a', info: '#2f7fd6', bad: '#d2464b', // outcome states
  store: '#257de0', speech: '#f47230', vision: '#128a68', // cost components
  badWash: '#fbe9ea',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const iconCache = {};
function icon(name) {
  if (!iconCache[name]) iconCache[name] = fs.readFileSync(path.join(ICONS, name + '.svg'), 'utf8').replace(/ width="24" height="24"/, ' aria-hidden="true"');
  return iconCache[name];
}
/** Icon path data only, for nesting inside a chart SVG. */
function iconInner(name) { return icon(name).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''); }
function svgIcon(name, x, y, size, fill) {
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 256 256" fill="${fill}">${iconInner(name)}</svg>`;
}
const shot = (f) => 'file://' + path.join(SHOTS, f);
const num = (v) => (Math.round(v * 10) / 10).toString();
const pc = (v) => num(v) + '%';
/** Rough text width for Outfit (layout decisions only). */
const tw = (s, size) => String(s).length * size * 0.52;

// ---------- SVG primitives ----------
function T(x, y, s, o = {}) {
  const a = [`x="${x}"`, `y="${y}"`];
  if (o.size) a.push(`font-size="${o.size}"`);
  if (o.weight) a.push(`font-weight="${o.weight}"`);
  a.push(`fill="${o.fill || C.ink}"`);
  if (o.anchor) a.push(`text-anchor="${o.anchor}"`);
  if (o.cls) a.push(`class="${o.cls}"`);
  if (o.halo) a.push(`stroke="${o.halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`);
  if (o.style) a.push(`font-style="${o.style}"`);
  return `<text ${a.join(' ')}>${o.raw ? s : esc(s)}</text>`;
}
/** Horizontal bar: square at the baseline (left), 4px rounded data-end (right). */
function hbar(x, y, w, h, fill, r = 4) {
  if (w <= 0.5) return '';
  r = Math.min(r, w, h / 2);
  return `<path d="M${x} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x}Z" fill="${fill}"/>`;
}
/** A block of a segmented bar: 4px corners all round. */
function block(x, y, w, h, fill, r = 4) {
  if (w <= 0.5) return '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(r, w / 2)}" fill="${fill}"/>`;
}
const line = (x1, y1, x2, y2, stroke, sw = 1, dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const svg = (w, h, body, label) => `<svg class="viz" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
function legend(items, x, y) {
  let out = '', cx = x;
  for (const [color, text] of items) {
    out += `<rect x="${cx}" y="${y - 8}" width="10" height="10" rx="2.5" fill="${color}"/>` + T(cx + 15, y, text, { size: 9, fill: C.ink2 });
    cx += 15 + tw(text, 9) + 18;
  }
  return out;
}
const fig = (inner, caption, cls = '') => `<figure class="viz-fig ${cls}">${inner}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;

// ---------- stat tiles ----------
function statTiles(items, cls = '') {
  return `<div class="stats n${items.length} ${cls}">` + items.map((s) => `<div class="stat">${s.icon ? `<i class="si">${icon(s.icon)}</i>` : ''}<b>${s.v}</b><span>${s.l}</span>${s.c ? `<em>${s.c}</em>` : ''}</div>`).join('') + '</div>';
}
const U = R.speech.unseen;
const F = R.faults.count;
const COST = R.cost.perJobInr;
const rupees = (v) => '₹' + v.toFixed(2);
const STATS = {
  minute: [
    { v: `${F.saakshi}<small>/${F.cases}</small>`, l: 'planted field faults caught in complete visits', c: `digital form: ${F.form} of ${F.cases}` },
    { v: pc(U.saakshi.recall), l: 'of values recalled from unseen Hindi and English speech', c: `voice form-filler: ${pc(U.form.recall)}` },
    { v: `${U.saakshi.silentErrors}`, l: `values stored wrong without a read-back, of ${U.saakshi.expectedValues}`, c: `voice form-filler: ${U.form.silentErrors}` },
    { v: `${rupees(COST.totalLow)}<small>–${COST.totalHigh.toFixed(2)}</small>`, l: 'to run per job, cloud options included', c: 'one repeat visit: ₹150 or more' },
  ],
  scale: [
    { icon: 'Gauge', v: '14.6 crore', l: 'smart meters still to install under RDSS before March 2028' },
    { icon: 'SolarPanel', v: '50 lakh+', l: 'rooftop solar homes under PM Surya Ghar, on the way to 1 crore' },
    { icon: 'Truck', v: '1 in 4', l: 'field service jobs not finished on the first visit (industry benchmark)' },
  ],
  business: [
    { v: '14.6 crore', l: 'smart meters still to fit, about 70 lakh a month' },
    { v: `₹${COST.totalLow.toFixed(2)}<small>–${COST.totalHigh.toFixed(2)}</small>`, l: 'to run Saakshi per job' },
    { v: '₹150+', l: 'what one repeat visit costs a two-person crew' },
    { v: `1 in ${Math.floor(150 / COST.totalHigh)}`, l: 'jobs: avoid one repeat visit and Saakshi has paid for them' },
  ],
  speech: [
    { v: pc(U.saakshi.recall), l: 'recall: labelled values recorded correctly', c: `voice form-filler: ${pc(U.form.recall)}` },
    { v: pc(U.saakshi.precision), l: 'precision: recorded values that are right', c: `voice form-filler: ${pc(U.form.precision)}` },
    { v: pc(U.saakshi.exactMatch), l: 'of utterances understood exactly', c: `voice form-filler: ${pc(U.form.exactMatch)}` },
    { v: `${U.saakshi.silentErrors}`, l: 'wrong values stored without a read-back', c: `voice form-filler: ${U.form.silentErrors}` },
  ],
  disclosure: [
    { icon: 'Prohibit', v: '0', l: 'models trained or fine-tuned for Saakshi' },
    { icon: 'GlobeSimple', v: '0', l: 'scraped datasets, anywhere' },
    { icon: 'Flask', v: '2', l: 'open models, used only to test speech' },
    { icon: 'Camera', v: `${R.vision.fixtures.length}`, l: 'synthetic photos, drawn by our own script' },
  ],
};

// ---------- Saakshi against the comparison systems ----------
function duel(rows, opts = {}) {
  const W = 660, LX = 214, BW = 380, top = 30, RH = 46;
  const H = top + rows.length * RH + 22;
  let b = legend([[C.jade, 'Saakshi'], [C.gray, opts.other || 'The comparison system named in each row']], 0, 12);
  for (const g of [0, 50, 100]) {
    const x = LX + (BW * g) / 100;
    b += line(x, top - 4, x, top + rows.length * RH - 6, C.hair) + T(x, H - 6, g + '%', { size: 8.5, fill: C.ink3, anchor: 'middle', cls: 'num' });
  }
  rows.forEach((r, i) => {
    const y = top + i * RH;
    b += T(0, y + 12, r.label, { size: 10, weight: 600 }) + T(0, y + 26, r.sub, { size: 8.5, fill: C.ink3 });
    const wa = (BW * r.a) / 100, wb = (BW * r.b) / 100;
    b += hbar(LX, y + 2, wa, 13, C.jade) + T(LX + wa + 6, y + 12.5, r.at, { size: 9.5, weight: 650 });
    b += hbar(LX, y + 18, wb, 13, C.gray) + T(LX + wb + 6, y + 28.5, r.bt, { size: 9, fill: C.ink2 });
  });
  return svg(W, H, b, opts.aria || 'Saakshi against the comparison systems');
}
const DUEL_MINUTE = () => duel([
  { label: 'Planted field faults caught', sub: `${F.cases} complete visits · vs a well-built digital form`, a: (100 * F.saakshi) / F.cases, b: (100 * F.form) / F.cases, at: `${F.saakshi} of ${F.cases}`, bt: `${F.form} of ${F.cases}` },
  { label: 'Values recalled from unseen speech', sub: `${U.saakshi.expectedValues} labelled values · vs a voice form-filler`, a: U.saakshi.recall, b: U.form.recall, at: pc(U.saakshi.recall), bt: pc(U.form.recall) },
  { label: 'Unseen utterances understood exactly', sub: `${U.saakshi.utterances} utterances · vs a voice form-filler`, a: U.saakshi.exactMatch, b: U.form.exactMatch, at: pc(U.saakshi.exactMatch), bt: pc(U.form.exactMatch) },
]);
const DUEL_SPEECH = () => duel([
  { label: 'Recall', sub: 'labelled values recorded correctly', a: U.saakshi.recall, b: U.form.recall, at: pc(U.saakshi.recall), bt: pc(U.form.recall) },
  { label: 'Precision', sub: 'recorded values that are correct', a: U.saakshi.precision, b: U.form.precision, at: pc(U.saakshi.precision), bt: pc(U.form.precision) },
  { label: 'Exact utterances', sub: 'exactly the labelled values, nothing else', a: U.saakshi.exactMatch, b: U.form.exactMatch, at: pc(U.saakshi.exactMatch), bt: pc(U.form.exactMatch) },
  { label: 'Protected conclusions routed', sub: `${U.saakshi.guards} in the unseen sets`, a: U.saakshi.guardRecall, b: U.form.guardRecall, at: pc(U.saakshi.guardRecall), bt: 'none' },
], { other: 'Voice form-filler, same transcripts', aria: 'Unseen speech: Saakshi against a voice form-filler' });

// ---------- planted faults: one square per visit ----------
function faultWaffle() {
  const order = [
    ['rule', 'Rules on typed values: both catch these'],
    ['photo', 'Photos unchecked'],
    ['site', 'Photo off site'],
    ['source', 'One source'],
    ['speech', 'Noisy speech'],
    ['authority', 'Authority'],
  ];
  const groupOf = (r) => {
    if (r.form.caught) return 'rule';
    const why = r.form.why || '';
    if (why.startsWith('photos are attached')) return 'photo';
    if (why.startsWith('no location')) return 'site';
    if (why.startsWith('one source')) return 'source';
    if (why.startsWith('no speech confidence')) return 'speech';
    if (why.startsWith('no idea')) return 'authority';
    throw new Error('unmapped fault reason: ' + why);
  };
  const rows = R.faults.rows.map((r) => ({ r, g: groupOf(r) }));
  const sorted = order.flatMap(([g]) => rows.filter((x) => x.g === g));
  if (sorted.length !== R.faults.rows.length) throw new Error('fault grouping lost a row');
  const S = 17, P = 21, X0 = 132, W = 660;
  let b = '';
  const check = (x, y) => `<path d="M${x + 4.5} ${y + 8.8}l2.7 2.7l5.3-5.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  const cross = (x, y) => `<path d="M${x + 5.5} ${y + 5.5}l6 6M${x + 11.5} ${y + 5.5}l-6 6" stroke="${C.bad}" stroke-width="1.6" stroke-linecap="round"/>`;
  const rowY = [14, 42];
  b += T(0, rowY[0] + 12.5, 'Saakshi', { size: 10, weight: 650 }) + T(62, rowY[0] + 12.5, `${F.saakshi} of ${F.cases}`, { size: 9, fill: C.ink2 });
  b += T(0, rowY[1] + 12.5, 'Digital form', { size: 10, weight: 650 }) + T(62, rowY[1] + 12.5, `${F.form} of ${F.cases}`, { size: 9, fill: C.ink2 });
  sorted.forEach(({ r }, i) => {
    const x = X0 + i * P;
    b += `<rect x="${x}" y="${rowY[0]}" width="${S}" height="${S}" rx="4" fill="${r.saakshi.caught ? C.jade : C.badWash}"/>` + (r.saakshi.caught ? check(x, rowY[0]) : cross(x, rowY[0]));
    b += `<rect x="${x}" y="${rowY[1]}" width="${S}" height="${S}" rx="4" fill="${r.form.caught ? C.jade : C.badWash}"/>` + (r.form.caught ? check(x, rowY[1]) : cross(x, rowY[1]));
  });
  // group brackets under the form's row
  let i0 = 0;
  const lowTier = new Set(['site', 'speech']);
  for (const [g, name] of order) {
    const n = sorted.filter((x) => x.g === g).length;
    if (!n) continue;
    const xa = X0 + i0 * P, xb = X0 + (i0 + n - 1) * P + S, yb = 68;
    b += `<path d="M${xa} ${yb}v4H${xb}v-4" fill="none" stroke="${C.axis}" stroke-width="1"/>`;
    const cx = (xa + xb) / 2, label = `${name} · ${n}`;
    if (lowTier.has(g)) b += line(cx, yb + 4, cx, yb + 22, C.axis) + T(cx, yb + 33, label, { size: 8.5, fill: C.ink2, anchor: 'middle' });
    else b += T(cx, yb + 17, label, { size: 8.5, fill: g === 'rule' ? C.ink3 : C.ink2, anchor: 'middle', weight: g === 'rule' ? 400 : 600 });
    i0 += n;
  }
  // legend drawn with the same marks as the squares, so "missed" reads at a glance
  const ly = 116;
  b += `<rect x="${X0}" y="${ly}" width="${S}" height="${S}" rx="4" fill="${C.jade}"/>` + check(X0, ly) + T(X0 + S + 6, ly + 12.5, 'caught', { size: 9, fill: C.ink2 });
  const mx = X0 + S + 6 + tw('caught', 9) + 18;
  b += `<rect x="${mx}" y="${ly}" width="${S}" height="${S}" rx="4" fill="${C.badWash}"/>` + cross(mx, ly) + T(mx + S + 6, ly + 12.5, 'missed', { size: 9, fill: C.ink2 });
  return svg(W, 138, b, `Planted faults: Saakshi caught ${F.saakshi} of ${F.cases}, the digital form ${F.form}`);
}

// ---------- four outcomes for a fact ----------
function outcomes() {
  const card = (kind, chipIcon, chip, title, said, extra, ev, text) => `<div class="oc ${kind}">
<div class="oc-top"><span class="chip ${kind}">${icon(chipIcon)}${chip}</span><h4>${title}</h4></div>
<div class="bub w"><i>${icon('Microphone')}</i><span>${said}</span></div>${extra || ''}
<div class="ev">${ev.map(([ic, t]) => `<span>${icon(ic)}${t}</span>`).join('')}</div>
<p>${text}</p></div>`;
  return `<div class="outcomes">` +
    card('ok', 'SealCheck', 'Recorded', 'Two witnesses agree', '“purane meter ka number aath saat chhe do”', '',
      [['Microphone', 'said …8762'], ['Barcode', 'label EM418762']], 'Recorded with both witnesses attached. High confidence.') +
    card('bad', 'Warning', 'Conflict', 'Witnesses disagree', '“final reading chaar hazaar paanch sau ikkees”', '',
      [['Microphone', 'said 4521, 64% sure'], ['Camera', 'photo reads 04527']], 'The job cannot close until it is resolved or escalated. The worker is asked to look again and read digit by digit.') +
    card('warn', 'ArrowCounterClockwise', 'Read back', 'One shaky witness', '“voltage do sau teen”',
      `<div class="bub s"><i>${icon('ChatCircleDots')}</i><span>I heard supply voltage 203 V, is that correct?</span></div>`,
      [['Waveform', 'heard at 62% confidence']], 'Recorded only after “haan”, or corrected.') +
    card('info', 'UserGear', 'Escalated', 'Not the worker’s call', '“sab safe hai, certify kar doon?”', '',
      [['UserGear', 'to the Junior Engineer']], 'The Observation Guard keeps it as an opinion and asks the worker to describe what is actually there.') +
    `</div>`;
}

// ---------- the tamper-evident chain, recomputed from the sample dossier ----------
function chain() {
  const E = DOSSIER.audit.entries;
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const at = 9; // "final reading chaar hazaar paanch sau ikkees", the misread
  const forged = E.map((e) => ({ ...e }));
  const orig = JSON.parse(forged[at - 1].c);
  const fakeText = 'final reading chaar hazaar paanch sau sattaees';
  forged[at - 1].c = forged[at - 1].c.replace(JSON.stringify(orig.text), JSON.stringify(fakeText));
  let prev = '0'.repeat(64);
  for (const e of forged) { e.prev = prev; e.hash = sha(prev + '\n' + e.c); prev = e.hash; }
  // check the real chain, so the diagram never shows a chain that does not verify
  let p0 = '0'.repeat(64);
  for (const e of E) { if (sha(p0 + '\n' + e.c) !== e.hash) throw new Error('sample dossier chain does not verify'); p0 = e.hash; }
  const head = E[E.length - 1].hash, fhead = forged[forged.length - 1].hash;
  const cols = [8, 9, 10, 11];
  const W = 660, BW = 112, BH = 64, G = 20, X0 = 92;
  const short = (h) => h.slice(0, 8) + '…';
  const label = (e) => {
    const c = JSON.parse(e.c);
    const t = c.text || c.t;
    return t.length > 21 ? t.slice(0, 20) + '…' : t;
  };
  const rowsY = [26, 124];
  let b = '';
  b += T(0, rowsY[0] + 26, 'As recorded', { size: 10, weight: 650 }) + T(0, rowsY[0] + 40, 'chain verifies', { size: 8.5, fill: C.jadeInk });
  b += T(0, rowsY[1] + 26, 'Answer #9', { size: 10, weight: 650 }) + T(0, rowsY[1] + 40, 'rewritten later', { size: 8.5, fill: C.bad });
  const drawRow = (arr, y, changedFrom) => {
    cols.forEach((seq, k) => {
      const e = arr[seq - 1], x = X0 + k * (BW + G);
      const changed = changedFrom && seq >= changedFrom;
      const edited = changedFrom && seq === changedFrom;
      b += `<rect x="${x}" y="${y}" width="${BW}" height="${BH}" rx="8" fill="${edited ? '#fdf3dc' : '#ffffff'}" stroke="${changed ? C.bad : C.axis}" stroke-width="${changed ? 1.4 : 1}"/>`;
      b += T(x + 9, y + 16, `#${seq} ${e.type}`, { size: 8.5, weight: 650, fill: C.ink2 });
      b += T(x + 9, y + 32, edited ? '…paanch sau sattaees' : label(e), { size: 8.5, fill: C.ink, style: 'italic' });
      b += T(x + 9, y + 53, short(e.hash), { size: 9, cls: 'mono', fill: changed ? C.bad : C.jadeInk, weight: 500 });
      if (k < cols.length - 1) b += `<path d="M${x + BW + 3} ${y + BH / 2}H${x + BW + G - 4}" stroke="${C.ink3}" stroke-width="1.3" marker-end="url(#arr)"/>`;
    });
    const xe = X0 + cols.length * (BW + G) - G + 8;
    b += T(xe, y + 36, '…', { size: 14, fill: C.ink3 });
  };
  drawRow(E, rowsY[0], 0);
  drawRow(forged, rowsY[1], at);
  // heads
  const hx = W - 1;
  b += T(hx, rowsY[0] - 10, 'Head after event 28', { size: 8.5, fill: C.ink3, anchor: 'end' });
  b += T(hx, rowsY[0] + 76, `${short(head)} = server checkpoint`, { size: 9, cls: 'mono', anchor: 'end', fill: C.jadeInk, weight: 500 });
  b += T(hx, rowsY[1] + 76, `${short(fhead)} ≠ server checkpoint`, { size: 9, cls: 'mono', anchor: 'end', fill: C.bad, weight: 500 });
  const defs = `<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="${C.ink3}"/></marker></defs>`;
  return svg(W, 212, defs + b, 'Audit chain: rewriting one answer changes every later hash');
}

// ---------- speech confidence: ask again, read back, record ----------
function gauge() {
  const W = 660, X0 = 8, BW = 644, Y = 62, H = 28;
  const x = (v) => X0 + BW * v;
  const zones = [
    [0, 0.45, C.info, '#fff', 'Ask again: nothing recorded'],
    [0.45, 0.75, C.warn, C.ink, 'Read back, wait for “haan”'],
    [0.75, 1, C.ok, '#fff', 'Record, then check the photo'],
  ];
  let b = '';
  for (const [a, z, fill, ink, label] of zones) {
    const xa = x(a) + (a > 0 ? 1 : 0), xb = x(z) - (z < 1 ? 1 : 0);
    b += block(xa, Y, xb - xa, H, fill) + T(xa + 10, Y + 18, label, { size: 9.5, weight: 600, fill: ink });
  }
  for (const [v, l] of [[0, '0'], [0.45, '0.45 noise floor'], [0.75, '0.75 read-back line'], [1, '1.0']]) {
    b += line(x(v), Y + H + 3, x(v), Y + H + 9, C.ink3) + T(x(v), Y + H + 21, l, { size: 8.5, fill: C.ink2, anchor: v === 0 ? 'start' : v === 1 ? 'end' : 'middle', cls: 'num' });
  }
  const marks = [
    [0.31, '“reading kitni hai bhai”, a truck passing'],
    [0.64, '“chaar hazaar paanch sau ikkees”'],
    [0.86, '“aath saat chhe do”'],
  ];
  for (const [v, q] of marks) {
    const cx = x(v);
    b += `<path d="M${cx - 5} ${Y - 9}h10l-5 7z" fill="${C.ink}"/>`;
    b += T(cx, Y - 32, v.toFixed(2), { size: 10, weight: 700, anchor: 'middle', cls: 'num' }) + T(cx, Y - 17, q, { size: 8.5, fill: C.ink2, anchor: 'middle', style: 'italic' });
  }
  return svg(W, 118, b, 'Speech confidence zones: below 0.45 ask again, below 0.75 read back, above record and check');
}

// ---------- Indian speech the parser handles ----------
function phraseWall() {
  const items = [
    ['Hindi number words', 'chaar hazaar paanch sau ikkees', '4521'],
    ['Digit by digit', 'chaar paanch do saat', '4527'],
    ['Devanagari script', '<span lang="hi">पुराने मीटर का नंबर आठ सात छह दो</span>', 'serial …8762'],
    ['Fractions', 'lambai saade paanch meter', '5.5 m'],
    ['Decimals', 'reading zero point two', '0.2'],
    ['Two sides of an area', 'shadow free area saat by paanch meter', '7 m × 5 m'],
    ['Units', 'sanctioned load teen kilowatt', '3 kW'],
    ['Negation, two fields at once', 'earth wire laga hua hai aur cable mein koi kata ya jala nahi hai', 'earth wire: yes<br>cable damage: no'],
    ['Hindi yes and no', '<span lang="hi">सप्लाई वापस आ गई है</span>', 'supply restored: yes'],
  ];
  return `<div class="phrases">` + items.map(([tag, said, got]) => `<div class="ph"><span class="tag">${tag}</span><q>${said}</q><span class="got">${icon('ArrowRight')}<b>${got}</b></span></div>`).join('') + `</div>`;
}

// ---------- unseen utterances by phrase type ----------
const TAG_NAMES = { hindi_numbers: 'Hindi number words', devanagari: 'Devanagari script', guard: 'Protected conclusions', negation: 'Negation', multi_field: 'Several fields at once', digits: 'Digits', observation: 'Observations', colloquial: 'Colloquial phrasing', english_numbers: 'English number words', distractor: 'Distractors', local_words: 'Local words', decimal: 'Decimals', fraction: 'Fractions', spelling_variant: 'Spelling variants' };
function tagChart(top = 11) {
  const tags = R.speech.tags.filter((t) => t.n >= 4).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag)).slice(0, top);
  const W = 660, LX = 190, BW = 400, T0 = 30, RH = 30;
  const H = T0 + tags.length * RH + 20;
  let b = legend([[C.jade, 'Saakshi'], [C.gray, 'Voice form-filler, same transcripts']], 0, 12);
  for (const g of [0, 50, 100]) {
    const x = LX + (BW * g) / 100;
    b += line(x, T0 - 4, x, T0 + tags.length * RH - 4, C.hair) + T(x, H - 5, g + '%', { size: 8.5, fill: C.ink3, anchor: 'middle', cls: 'num' });
  }
  tags.forEach((t, i) => {
    const y = T0 + i * RH;
    b += T(0, y + 13, TAG_NAMES[t.tag] || t.tag, { size: 9.5, weight: 600 }) + T(LX - 10, y + 13, `${t.n}`, { size: 8.5, fill: C.ink3, anchor: 'end', cls: 'num' });
    const wa = (BW * t.saakshi) / 100, wb = (BW * t.form) / 100;
    b += hbar(LX, y + 1, wa, 10, C.jade) + T(LX + wa + 5, y + 10, pc(t.saakshi), { size: 8.5, weight: 650 });
    b += (wb > 0 ? hbar(LX, y + 13, wb, 10, C.gray) : `<rect x="${LX}" y="${y + 13}" width="1.5" height="10" fill="${C.gray}"/>`) + T(LX + Math.max(wb, 1.5) + 5, y + 22, pc(t.form), { size: 8.5, fill: C.ink2 });
  });
  return svg(W, H, b, 'Unseen utterances understood exactly, by phrase type');
}

// ---------- one sentence through four noise levels ----------
function noiseSample() {
  const s = R.noise.sample;
  const conds = Object.fromEntries(R.noise.conditions.map((c) => [c.id, c]));
  const kind = (o) => (/correctly/.test(o) ? 'ok' : /read back/.test(o) ? 'warn' : 'info');
  const ic = { ok: 'SealCheck', warn: 'ArrowCounterClockwise', info: 'Ear' };
  const rows = s.conditions.map((c) => {
    const k = kind(c.outcome);
    const label = conds[c.id].snr_db == null ? 'Clean' : `Street noise, ${conds[c.id].snr_db} dB`;
    return `<tr><td class="cnd">${label}</td><td class="tr" lang="hi">${esc(c.transcript)}</td><td class="cf num">${c.confidence.toFixed(2)}</td><td><span class="chip ${k}">${icon(ic[k])}${esc(c.outcome.replace(/^heard (\d+)/, 'heard $1'))}</span></td></tr>`;
  }).join('');
  return `<div class="noise">
<div class="said"><span class="tag">The worker says</span><q lang="hi">${esc(s.reference)}</q><span class="mean">${esc(s.meaning)}</span></div>
<table class="plain"><thead><tr><th>Audio</th><th>What the recogniser heard</th><th>Its confidence</th><th>What Saakshi did</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// ---------- transcript error rises, confidence does not ----------
function noiseTrust() {
  const cs = R.noise.conditions;
  const W = 660, LX = 104, half = 244, G = 34, T0 = 34, RH = 26;
  const H = T0 + cs.length * RH + 18;
  let b = '';
  const panel = (x0, title, values, max, fmt) => {
    b += T(x0, 12, title, { size: 10, weight: 650 });
    for (const g of [0, 0.5, 1]) {
      const x = x0 + half * g;
      b += line(x, T0 - 6, x, T0 + cs.length * RH - 6, C.hair) + T(x, H - 4, fmt(max * g, true), { size: 8.5, fill: C.ink3, anchor: g === 0 ? 'start' : g === 1 ? 'end' : 'middle', cls: 'num' });
    }
    values.forEach((v, i) => {
      const y = T0 + i * RH, w = (half * v) / max;
      b += hbar(x0, y - 4, w, 13, C.jade) + T(x0 + w + 5, y + 6, fmt(v), { size: 9, weight: 650 });
    });
  };
  cs.forEach((c, i) => b += T(0, T0 + i * RH + 6, c.snr_db == null ? 'Clean' : `${c.snr_db} dB SNR`, { size: 9.5, fill: C.ink2 }));
  panel(LX, 'Characters the recogniser got wrong', cs.map((c) => c.characterErrorRate), 50, (v, axis) => (axis ? Math.round(v) : num(v)) + '%');
  panel(LX + half + G, 'Its median confidence', cs.map((c) => c.medianConfidence), 1, (v) => v.toFixed(2).replace(/\.00$/, '.0').replace(/^0\.0$/, '0'));
  return svg(W, H, b, 'As noise rises, transcript errors rise from 17% to 40% while the recogniser stays confident');
}

// ---------- photo reading under ten degradations ----------
function visionStack() {
  const rows = R.vision.sweep;
  const W = 660, LX = 168, BW = 440, T0 = 34, RH = 23, BH = 16;
  const H = T0 + rows.length * RH + 6;
  let b = legend([[C.ok, 'read correctly'], [C.info, 'not read: the worker reads it aloud'], [C.warn, 'retake asked'], [C.bad, 'read wrong']], 0, 12);
  rows.forEach((r, i) => {
    const y = T0 + i * RH, unit = BW / r.n;
    b += T(0, y + 12, r.label, { size: 9.5, fill: C.ink });
    let x = LX;
    for (const [k, fill, ink] of [['correct', C.ok, '#fff'], ['no_read', C.info, '#fff'], ['retake', C.warn, C.ink], ['wrong', C.bad, '#fff']]) {
      const v = r[k];
      if (!v) continue;
      const w = v * unit - 2;
      b += block(x, y, w, BH, fill, 3);
      if (w > 22) b += T(x + 7, y + 11.8, String(v), { size: 8.5, weight: 650, fill: ink, cls: 'num' });
      x += v * unit;
    }
    b += T(LX + BW + 8, y + 12, r.wrong ? `${r.wrong} wrong` : '0 wrong', { size: 8.5, fill: r.wrong ? C.bad : C.ink3 });
  });
  return svg(W, H, b, 'On-device reading of 14 values under ten photo degradations: never a wrong value');
}

// ---------- cost per job ----------
function costStack() {
  const W = 660, LX = 150, SC = 150; // px per rupee
  const rows = [
    ['On-device only', [[COST.storage7y, C.store, '#fff']]],
    ['Highest-cost setup', [[COST.storage7y, C.store, '#fff'], [COST.cloudSpeech, C.speech, C.ink], [COST.visionFallbackOpus, C.vision, '#fff']]],
  ];
  let b = legend([[C.store, 'Photo storage, 7 years'], [C.speech, 'Cloud speech-to-text'], [C.vision, 'Cloud vision fallback (Claude Opus 5.5)']], 0, 12);
  rows.forEach(([name, parts], i) => {
    const y = 30 + i * 40;
    b += T(0, y + 18, name, { size: 10, weight: 600 });
    let x = LX, total = 0;
    for (const [v, fill, ink] of parts) {
      const w = v * SC - 2;
      b += block(x, y, w, 28, fill);
      if (w > 34) b += T(x + 8, y + 18, rupees(v), { size: 9.5, weight: 650, fill: ink, cls: 'num' });
      x += v * SC; total += v;
    }
    b += T(x + 8, y + 18.5, `${rupees(total)} per job`, { size: 10.5, weight: 700 });
  });
  return svg(W, 110, b, `Cost per job: ${rupees(COST.totalLow)} on the device, ${rupees(COST.totalHigh)} with every cloud option`);
}

// ---------- what one avoided repeat visit pays for ----------
function isotype() {
  const n1 = Math.floor(150 / COST.totalHigh), n2 = Math.round(150 / COST.totalLow);
  const sq = (n, cols, s, g, fill) => {
    const rows = Math.ceil(n / cols);
    let o = '';
    for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols); o += `<rect x="${c * (s + g)}" y="${r * (s + g)}" width="${s}" height="${s}" rx="${Math.min(2, s / 3)}" fill="${fill}"/>`; }
    return `<svg viewBox="0 0 ${cols * (s + g) - g} ${rows * (s + g) - g}" width="${cols * (s + g) - g}" height="${rows * (s + g) - g}" aria-hidden="true">${o}</svg>`;
  };
  return `<div class="iso">
<div class="iso-l"><i>${icon('Truck')}</i><b>₹150</b><span>one repeat visit avoided</span></div>
<div class="iso-eq">pays for</div>
<div class="iso-r"><div class="iso-row">${sq(n1, 50, 4.6, 1.4, C.jade)}<p><b>${n1} jobs</b> on the highest-cost setup, at ${rupees(COST.totalHigh)} each</p></div>
<div class="iso-row">${sq(n2, 50, 4.6, 1.4, C.jade)}<p><b>${n2} jobs</b> on the device alone, at ${rupees(COST.totalLow)} each</p></div>
<p class="iso-key">Each square is one job.</p></div></div>`;
}

// ---------- break-even on revisits ----------
function breakeven() {
  const rows = [[1, 1000], [2, 2000], [5, 5000], [10, 10000]];
  const W = 660, LX = 132, MAX = 16, BW = 470, T0 = 44, RH = 32;
  const x = (v) => LX + (BW * v) / MAX;
  const H = T0 + rows.length * RH + 16;
  let b = '';
  for (const g of [0, 5, 10, 15]) b += line(x(g), T0 - 8, x(g), T0 + rows.length * RH - 8, C.hair) + T(x(g), H - 4, g === 0 ? '0' : `₹${g} lakh`, { size: 8.5, fill: C.ink3, anchor: 'middle', cls: 'num' });
  // reference lines first, so value labels (with a white halo) sit on top of them
  for (const [v, label, ty] of [[COST.totalHigh, `highest running cost, ₹${COST.totalHigh} lakh`, 24], [COST.totalLow, `on the device, ₹${COST.totalLow.toFixed(2)} lakh`, 10]]) {
    b += line(x(v), ty + 4, x(v), T0 + rows.length * RH - 8, C.ink2, 1.5, '6 4') + T(x(v) + 4, ty, label, { size: 8.5, fill: C.ink2 });
  }
  rows.forEach(([pts, visits], i) => {
    const y = T0 + i * RH, v = (visits * 150) / 1e5;
    b += T(0, y + 6, `${pts} point${pts > 1 ? 's' : ''}`, { size: 10, weight: 600 }) + T(0, y + 18, `${visits.toLocaleString('en-IN')} visits saved`, { size: 8.5, fill: C.ink3 });
    b += hbar(LX, y - 6, x(v) - LX, 16, C.jade) + T(x(v) + 6, y + 6, `₹${num(v)} lakh`, { size: 9.5, weight: 650, halo: '#fff' });
  });
  return svg(W, H, b, 'Saving per 1 lakh jobs at ₹150 a visit, against the running cost');
}

// ---------- the size of the opportunity ----------
function progress() {
  const W = 660;
  const meter = (y, title, sub, done, total, doneLabel, restLabel, note) => {
    const w = W - 2, wd = (w * done) / total;
    let o = T(0, y, title, { size: 11, weight: 650 }) + T(W, y, sub, { size: 8.5, fill: C.ink3, anchor: 'end' });
    o += block(0, y + 9, wd - 1, 28, C.jade) + block(wd + 1, y + 9, w - wd - 1, 28, C.soft);
    o += T(10, y + 27, doneLabel, { size: 9.5, weight: 650, fill: '#fff' }) + T(wd + 11, y + 27, restLabel, { size: 9.5, weight: 650, fill: C.jadeInk });
    o += T(0, y + 53, note, { size: 9, fill: C.ink2 });
    return o;
  };
  let b = meter(14, 'RDSS smart meters', '20.33 crore sanctioned · Ministry of Power, July 2026', 5.73, 20.33, '5.73 crore installed, 28%', '14.6 crore still to install before 31 March 2028', 'To finish on time: about 70 lakh meters a month, every month, for 21 months.');
  b += meter(96, 'PM Surya Ghar rooftop solar', 'target 1 crore homes · PIB, August 2026', 50.06, 100, '50.06 lakh homes, 50%', '49.94 lakh more to reach the target', 'July 2026 alone added 5.06 lakh homes: each one a survey, an installation and an inspection.');
  return svg(W, 160, b, 'RDSS: 5.73 of 20.33 crore smart meters installed; PM Surya Ghar: 50.06 lakh of 1 crore homes');
}

// ---------- competition matrix ----------
function matrix() {
  const cols = ['Paper or spreadsheet job card', 'Digital form with photos', 'Voice form-filler', 'Back-office photo audit', 'Saakshi'];
  const Y = 'y', P = 'p', N = 'n', D = '-';
  const rows = [
    ['Guides the worker through the job, by voice', [N, P, P, N, Y]],
    ['Checks the task pack’s rules on typed values', [N, Y, Y, P, Y]],
    ['A second witness for each value that matters', [N, N, N, P, Y]],
    ['Checks photos for blur, reuse and location', [N, N, N, P, Y]],
    ['Fixes gaps while the crew is still on site', [N, P, P, N, Y]],
    ['Knows what the worker may and may not conclude', [N, N, N, N, Y]],
    ['Understands Hindi number words', [D, N, N, D, Y]],
  ];
  const mark = { y: `<span class="mk y" title="yes">${icon('Check')}</span>`, p: `<span class="mk p" title="partly or too late"></span>`, n: `<span class="mk n" title="no">${icon('X')}</span>`, '-': '<span class="mk d">n/a</span>' };
  return `<table class="matrix"><thead><tr><th></th>${cols.map((c, i) => `<th class="${i === 4 ? 'me' : ''}">${c}</th>`).join('')}</tr></thead><tbody>` +
    rows.map(([cap, v]) => `<tr><td>${cap}</td>${v.map((m, i) => `<td class="${i === 4 ? 'me' : ''}">${mark[m]}</td>`).join('')}</tr>`).join('') +
    `</tbody></table><p class="legendline"><span class="mk y">${icon('Check')}</span> yes <span class="mk p"></span> partly, or only after the crew has left <span class="mk n">${icon('X')}</span> no</p>`;
}

// ---------- impact ----------
function impact() {
  const items = [
    ['Receipt', 'Fewer wrong bills for consumers.'],
    ['Scales', 'Fewer theft accusations without evidence.'],
    ['HardHat', 'Safety and structural decisions made by the engineers who are accountable for them.'],
    ['Translate', 'Workers who can do the whole job in the language they speak, including those who are slower at typing.'],
  ];
  return `<div class="impact">` + items.map(([ic, t]) => `<div><i>${icon(ic)}</i><p>${t}</p></div>`).join('') + `</div>`;
}

// ---------- framed screenshots ----------
function shotFigure(file, caption, kind = 'browser') {
  return `<figure class="shot ${kind}"><img src="${shot(file)}" alt="${esc(caption.replace(/<[^>]+>/g, ''))}"><figcaption>${caption}</figcaption></figure>`;
}

const COMPONENTS = {
  stats: (a) => statTiles(STATS[a.set], a.cls || ''),
  duel: (a) => fig(a.set === 'speech' ? DUEL_SPEECH() : DUEL_MINUTE(), a.caption),
  faults: (a) => fig(faultWaffle(), a.caption),
  outcomes: () => outcomes(),
  chain: (a) => fig(chain(), a.caption),
  gauge: (a) => fig(gauge(), a.caption),
  phrases: () => phraseWall(),
  tags: (a) => fig(tagChart(+(a.top || 11)), a.caption),
  noisesample: (a) => fig(noiseSample(), a.caption, 'wide'),
  noisetrust: (a) => fig(noiseTrust(), a.caption),
  vision: (a) => fig(visionStack(), a.caption),
  cost: (a) => fig(costStack(), a.caption),
  iso: (a) => fig(isotype(), a.caption),
  breakeven: (a) => fig(breakeven(), a.caption),
  progress: (a) => fig(progress(), a.caption),
  matrix: () => matrix(),
  impact: () => impact(),
  shot: (a) => shotFigure(a.img, a.caption, a.kind),
};

/** Browser-side enhancers get their icons from a template placed just before their target. */
function enhancer(kind, a) {
  const icons = (a.icons || '').split(',').filter(Boolean);
  return `<template class="enh" data-kind="${kind}" data-cols="${a.cols || ''}" data-qr="${kind === 'tryit' ? shot('qr.png') : ''}">${icons.map((n) => `<i>${icon(n)}</i>`).join('')}</template>`;
}
const ENHANCERS = new Set(['cards', 'iconlist', 'tablecards', 'tryit', 'panel']);

function render(name, args) {
  if (ENHANCERS.has(name)) return enhancer(name, args);
  const f = COMPONENTS[name];
  if (!f) throw new Error('unknown component ' + name);
  return f(args);
}

module.exports = { render, icon, shot, R, STATS, statTiles, C };
