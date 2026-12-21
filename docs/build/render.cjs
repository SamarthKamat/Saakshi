// Renders the submission documents: Markdown -> HTML (pandoc + components) -> A4 PDF (Chromium).
// node render.cjs [outdir] [only-substring]
// Markers in the Markdown, invisible on GitHub, place components: <!-- viz:NAME key=value key="a value" -->.
// replace=table|list|para drops the block that follows (the component shows the same content).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const viz = require('./viz.cjs');

const DOCS = '/home/user/saakshi/docs';
const BUILD = __dirname;
const OUT = path.resolve(process.argv[2] || path.join(BUILD, 'out'));
const ONLY = process.argv[3] || '';
fs.mkdirSync(OUT, { recursive: true });
const R = viz.R, U = R.speech.unseen, F = R.faults.count, COST = R.cost.perJobInr;
const KICK = 'EY Techathon 7.0 · Problem statement 2 · Field Task Reality Check';
const SITE = 'saakshi-witness.higgsfield.app';
const rs = (v) => '₹' + v.toFixed(2);
const range = `₹${COST.totalLow.toFixed(2)}<small>–${COST.totalHigh.toFixed(2)}</small>`;

const jobs = [
  {
    md: path.join(DOCS, '00-start-here.md'), pdf: '00 Saakshi - Start here.pdf', short: 'Start here', num: '00',
    css: 'main table td:first-child code { white-space: nowrap; }',
    title: 'Start <em>here</em>',
    sub: 'What is in this folder, how to try the live prototype in two minutes, and where each part of the brief is answered.',
    art: ['browser:f_hero.png', 'phone:f_phone.png'],
    stats: [
      { v: `${F.saakshi} of ${F.cases}`, l: 'planted field faults caught in complete visits', e: `well-built digital form: ${F.form} of ${F.cases}` },
      { v: `${U.saakshi.recall}%`, l: 'of values recalled from unseen Hindi and English speech', e: `voice form-filler: ${U.form.recall}%` },
      { v: range, l: 'to run per job, cloud options included', e: 'one repeat visit: ₹150 or more' },
    ],
  },
  {
    md: path.join(DOCS, '01-prototype-explanation.md'), pdf: '01 Saakshi - Prototype explanation.pdf', short: 'Prototype explanation', num: '01',
    title: 'A field copilot where every fact needs a <em>witness</em>',
    sub: 'How the prototype works, what it was tested on, and how to try it in two minutes.',
    art: ['browser:f_hero.png', 'phone:f_phone.png'],
    stats: [
      { v: `${F.saakshi} of ${F.cases}`, l: 'planted field faults caught in complete visits', e: `well-built digital form: ${F.form} of ${F.cases}` },
      { v: `${U.saakshi.recall}%`, l: 'of values recalled from unseen Hindi and English speech', e: `voice form-filler: ${U.form.recall}%` },
      { v: range, l: 'to run per job, cloud options included', e: 'one repeat visit: ₹150 or more' },
    ],
  },
  {
    md: path.join(DOCS, '02-business-case.md'), pdf: '02 Saakshi - Business case.pdf', short: 'Business case', num: '02',
    title: 'Why utilities would pay for a <em>witness</em> on every field job',
    sub: 'Who pays for a bad field fact today, what Saakshi costs to run, and how a 20-crew pilot proves the saving before any scale contract.',
    art: ['browser:f_dossier.png', 'lens:f_lens.png'],
    stats: [
      { v: '14.6 crore', l: 'smart meters still to install before March 2028', e: 'about 70 lakh a month' },
      { v: range, l: 'to run Saakshi per job', e: 'decisions on the phone; cloud optional' },
      { v: `1 in ${Math.floor(150 / COST.totalHigh)}`, l: 'jobs: avoid one repeat visit and they are paid for', e: `at the highest running cost, ${rs(COST.totalHigh)} a job` },
    ],
  },
  {
    md: '/home/user/saakshi/web/eval/REPORT.md', pdf: '04 Saakshi - Evaluation report.pdf', short: 'Evaluation report', num: '04', report: true,
    title: 'Saakshi, <em>measured</em>',
    sub: 'Speech, field faults, photo reading, latency, cost and street noise, measured by the harness in the code. Every number comes from one run of npm run eval.',
    art: ['browser:f_stress.png', 'phone:f_phone.png'],
    stats: [
      { v: `${U.saakshi.recall}%`, l: 'of values recalled from unseen speech', e: `voice form-filler: ${U.form.recall}%` },
      { v: `${F.saakshi} of ${F.cases}`, l: 'planted field faults caught', e: `well-built digital form: ${F.form} of ${F.cases}` },
      { v: `${R.vision.reads.correct} of ${R.vision.reads.fields}`, l: 'photo values read on the phone', e: 'none read wrong, even when degraded' },
    ],
    inject: [
      { heading: /^## 1\. Speech/, paras: 3, marker: 'viz:stats set=speech' },
      { heading: /^## 1\. Speech/, paras: 3, marker: 'viz:duel set=speech caption="Both held-out sets, first runs: 124 utterances and 119 labelled values the parser had never seen. The voice form-filler gets the same transcripts."' },
      { heading: /^### Unseen utterances by phrase type/, paras: 0, marker: 'viz:tags caption="Share of unseen utterances understood exactly, by what makes them hard. The number after each name is how many utterances carry that tag; one utterance can carry several."' },
      { heading: /^## 2\. Field faults/, paras: 3, marker: 'viz:faults caption="One square per planted fault. The digital form catches the faults its rules can see in typed values; the rest need a second witness, a photo check or a sense of authority."' },
      { heading: /^## 3\. Vision/, paras: 2, marker: 'viz:vision caption="Each row: the 14 printed or displayed values in the fixture photos, after one degradation. When the reader is unsure it reads nothing, and the worker reads the value aloud."' },
      { heading: /^## 5\. Cost per job/, paras: 1, marker: `viz:cost caption="With Claude Haiku 5.5 as the vision fallback instead, the highest-cost setup falls to ${rs(COST.storage7y + COST.cloudSpeech + COST.visionFallbackHaiku)} a job."` },
      { heading: /^## 6\. Speech in street noise/, paras: 2, marker: 'viz:noisetrust caption="As the street gets louder, the recogniser gets more characters wrong but stays just as sure of itself. That is why confidence alone never decides a value."' },
      { heading: /^## 6\. Speech in street noise/, paras: 2, marker: 'viz:noisesample caption="One test sentence from the run, through all four conditions. The recogniser was most confident when it heard least; Saakshi asked again instead of guessing."' },
    ],
  },
  {
    md: path.join(DOCS, '03-model-and-data-disclosure.md'), pdf: '05 Saakshi - Models and data disclosure.pdf', short: 'Models and data disclosure', num: '05',
    title: 'What Saakshi is <em>built from</em>',
    sub: 'Every model, library and dataset used to build, run and test the prototype, and to make the demo video.',
    art: ['browser:f_dossier.png', 'phone:f_phone.png'],
    stats: [
      { v: '0', l: 'models trained or fine-tuned for Saakshi' },
      { v: '0', l: 'scraped datasets, anywhere' },
      { v: '100%', l: 'synthetic job data, names and photos' },
    ],
  },
];

const MARK = `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="12" cy="16" r="9" fill="none" stroke="#ffffff" stroke-width="2.4"/><circle cx="20" cy="16" r="9" fill="none" stroke="#ffffff" stroke-width="2.4"/><path d="M16 8.6a9 9 0 0 1 0 14.8a9 9 0 0 1 0-14.8z" fill="#2fa37f"/></svg>`;

function cover(j) {
  const art = j.art.map((a) => { const [cls, f] = a.split(':'); return `<img class="${cls}" src="${viz.shot(f)}" alt="">`; }).join('');
  return `<section class="cover">
<img class="bg" src="file://${path.join(BUILD, 'assets', 'cover_bg.jpg')}" alt="">
<div class="c-top"><div class="c-brand">${MARK}<span>Saakshi</span><span class="hi" lang="hi">साक्षी</span></div><div class="c-doc"><span>${j.num}</span>${j.short}</div></div>
<div class="c-head"><p class="c-kicker">${KICK}</p><h1 class="c-title">${j.title}</h1><p class="c-sub">${j.sub}</p></div>
<div class="c-art">${art}</div>
<div class="c-stats">${j.stats.map((s) => `<div><b>${s.v}</b><span>${s.l}</span>${s.e ? `<em>${s.e}</em>` : ''}</div>`).join('')}</div>
<div class="c-foot"><img class="qr" src="${viz.shot('qr.png')}" alt=""><div><b>Try the live prototype</b><span class="url">${SITE}</span></div><div class="date">Saakshi (साक्षी), the witness<br>December 2026</div></div>
</section>`;
}

/** Parses `name key=value key="quoted value"` from a marker. */
function parseMarker(s) {
  const m = s.match(/^viz:(\S+)\s*(.*)$/s);
  const args = {};
  const re = /(\w+)=("([^"]*)"|\S+)/g;
  let a;
  while ((a = re.exec(m[2]))) args[a[1]] = a[3] !== undefined ? a[3] : a[2];
  return { name: m[1], args };
}

/** Drops the block after line i (table, list or paragraph); returns the index after it. */
function skipBlock(lines, i, kind) {
  while (i < lines.length && !lines[i].trim()) i++;
  const start = i;
  const isTable = (l) => /^\s*\|/.test(l);
  if (kind === 'table') { while (i < lines.length && isTable(lines[i])) i++; }
  else { while (i < lines.length && lines[i].trim()) i++; }
  if (i === start) throw new Error(`replace=${kind}: nothing to replace at line ${start + 1}`);
  return i;
}

function preprocess(src, j) {
  let lines = src.split('\n');
  let meta = {};
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    for (const l of lines.slice(1, end)) { const m = l.match(/^(\w+):\s*"?(.*?)"?\s*$/); if (m) meta[m[1]] = m[2]; }
    lines = lines.slice(end + 1);
  }
  if (j.report) {
    // The generated report starts with its own '# ' title and uses '##' sections: drop the title, promote one level.
    lines = lines.slice(lines.findIndex((l) => l.startsWith('# ')) + 1);
    for (const inj of [...(j.inject || [])].reverse()) {
      const h = lines.findIndex((l) => inj.heading.test(l));
      if (h < 0) throw new Error('inject: heading not found ' + inj.heading);
      let i = h + 1, paras = 0;
      while (i < lines.length && paras < inj.paras) {
        while (i < lines.length && !lines[i].trim()) i++;
        if (/^\s*\|/.test(lines[i]) || /^#/.test(lines[i])) break;
        while (i < lines.length && lines[i].trim()) i++;
        paras++;
      }
      lines.splice(i, 0, '', `<!-- ${inj.marker} -->`, '');
    }
    lines = lines.map((l) => l.replace(/^## /, '# ').replace(/^### /, '## '));
  }
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^<!--\s*(viz:[\s\S]*?)\s*-->\s*$/);
    if (!m) { out.push(lines[i]); continue; }
    const { name, args } = parseMarker(m[1]);
    out.push('', '```{=html}', viz.render(name, args), '```', '');
    if (args.replace) i = skipBlock(lines, i + 1, args.replace) - 1;
  }
  return { meta, md: out.join('\n') };
}

const ENHANCE = `(() => {
  const q = (s, r = document) => [...r.querySelectorAll(s)];
  for (const table of q('main table:not(.matrix):not(.plain)')) {
    const heads = q('thead th', table).map((th) => th.textContent.trim());
    const rows = q('tbody tr', table);
    heads.forEach((h, ci) => {
      for (const tr of rows) {
        const td = tr.children[ci]; if (!td) continue;
        const t = td.textContent.trim();
        if ((h === 'Saakshi' || h === 'Digital form') && (t === 'caught' || t === 'missed')) td.innerHTML = '<span class="chip ' + (t === 'caught' ? 'ok' : 'bad') + '">' + t + '</span>';
        else if (h === 'Stress' && t) td.innerHTML = '<span class="chip warn">' + td.innerHTML + '</span>';
        else if (h === '#' && /^\\d+$/.test(t)) { td.innerHTML = '<span class="badge">' + t + '</span>'; td.classList.add('badge-cell'); }
        else if (h === 'Expected' && t) td.innerHTML = '<span class="chip mono">' + t + '</span>';
      }
    });
    for (const tr of rows) { const c = tr.children[0], s = c && c.querySelector('strong'); if (s && s.textContent.trim() === c.textContent.trim()) tr.classList.add('hl'); }
  }
  const lead = (li) => {
    let host = li;
    if (li.children.length === 1 && li.firstElementChild.tagName === 'P') host = li.firstElementChild;
    const s = host.firstChild;
    if (s && s.nodeType === 1 && s.tagName === 'STRONG') {
      const title = s.textContent.replace(/[.:]\\s*$/, '');
      s.remove();
      return { title, body: host.innerHTML.trim().replace(/^[:.]\\s*/, '') };
    }
    return { title: null, body: host.innerHTML };
  };
  for (const tpl of q('template.enh')) {
    const kind = tpl.dataset.kind, cols = tpl.dataset.cols;
    const icons = q('i', tpl.content).map((i) => i.innerHTML);
    const target = tpl.nextElementSibling;
    if (!target) throw new Error('enhancer ' + kind + ' has no target');
    if (kind === 'cards' || kind === 'tablecards') {
      const grid = document.createElement('div');
      grid.className = 'cards' + (tpl.dataset.cols === '3' ? ' three' : '');
      if (cols) grid.style.setProperty('--cols', cols);
      const items = kind === 'cards'
        ? q(':scope > li', target).map(lead)
        : q('tbody tr', target).map((tr) => ({ title: tr.children[0].textContent.trim(), body: tr.children[1].innerHTML }));
      items.forEach((it, k) => {
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = (icons[k] ? '<span class="ci">' + icons[k] + '</span>' : '') + (it.title ? '<h4>' + it.title + '</h4>' : '') + '<p>' + it.body + '</p>';
        grid.appendChild(card);
      });
      target.replaceWith(grid);
    } else if (kind === 'iconlist') {
      target.classList.add('iconlist');
      q(':scope > li', target).forEach((li, k) => {
        const body = document.createElement('div'); body.className = 'li-body';
        while (li.firstChild) body.appendChild(li.firstChild);
        const ic = document.createElement('span'); ic.className = 'li-ic'; ic.innerHTML = icons[k] || '';
        li.appendChild(ic); li.appendChild(body);
      });
    } else if (kind === 'tryit') {
      const box = document.createElement('div'); box.className = 'tryit';
      target.replaceWith(box); box.appendChild(target);
      const card = document.createElement('div'); card.className = 'qrcard';
      card.innerHTML = '<img src="' + tpl.dataset.qr + '" alt="QR code for the live prototype"><b>Scan to open</b><span>${SITE}</span>';
      box.appendChild(card);
    } else if (kind === 'panel') {
      const box = document.createElement('div'); box.className = 'panel';
      target.replaceWith(box); box.appendChild(target);
    }
    tpl.remove();
  }
})();`;

(async () => {
  const browser = await chromium.launch();
  for (const j of jobs) {
    if (ONLY && !j.pdf.includes(ONLY)) continue;
    const { meta, md } = preprocess(fs.readFileSync(j.md, 'utf8'), j);
    const tmpMd = path.join(DOCS, `.render-${j.num}.md`);
    fs.writeFileSync(tmpMd, md);
    const body = execFileSync('pandoc', [tmpMd, '-f', 'markdown+raw_attribute-auto_identifiers', '-t', 'html5'], { cwd: DOCS, maxBuffer: 64 << 20 }).toString();
    fs.rmSync(tmpMd);
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Saakshi: ${j.short}</title>
<link rel="stylesheet" href="file://${BUILD}/fonts.css"><link rel="stylesheet" href="file://${BUILD}/doc.css">
<style>@page { @bottom-left { content: "Saakshi  ·  ${j.short}"; font-family: 'Outfit', sans-serif; font-size: 8pt; color: #6b7a72; vertical-align: top; padding-top: 5mm; } }${j.css || ''}</style>
</head><body>${cover(j)}<main>${body}</main><script>${ENHANCE}</script></body></html>`;
    const tmpHtml = path.join(DOCS, `.render-${j.num}.html`);
    fs.writeFileSync(tmpHtml, html);
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (r) => errors.push('failed: ' + r.url()));
    await page.goto('file://' + tmpHtml, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    // Measure tables at the print content width (A4 less margins: 174 x 258 mm) and keep short ones whole;
    // long ones keep their first two rows and their last two rows together, so no page holds a lone row.
    await page.setViewportSize({ width: 658, height: 975 });
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => {
      for (const t of document.querySelectorAll('main table')) {
        const rows = [...t.querySelectorAll('tbody tr')];
        if (t.offsetHeight < 340) t.classList.add('whole');
        else if (rows.length >= 4) for (const r of [rows[0], rows[rows.length - 2]]) r.classList.add('kn');
      }
    });
    if (errors.length) throw new Error(j.pdf + ': ' + errors.join('; '));
    const out = path.join(OUT, j.pdf);
    await page.pdf({ path: out, printBackground: true, preferCSSPageSize: true });
    if (process.env.KEEP_HTML) fs.copyFileSync(tmpHtml, path.join(OUT, j.num + '.html'));
    await page.close();
    fs.rmSync(tmpHtml);
    console.log('wrote', out, meta.title ? `(${meta.title})` : '');
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
