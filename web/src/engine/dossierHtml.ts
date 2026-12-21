// Printable dossier: one self-contained HTML file (no scripts, no network), readable on screen and on A4.
import type { Dossier, DossierSource } from './dossier';
import { ICON_PATHS } from './dossierIcons';

const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const time = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 19);
const ic = (name: keyof typeof ICON_PATHS | string, size = 16) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${ICON_PATHS[name] ?? ''}"/></svg>`;
const short = (h: string, n = 10) => esc(h.slice(0, n)) + '…';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const STATUS_TEXT: Record<Dossier['status'], string> = {
  READY: 'Ready for approval',
  READY_WITH_ESCALATIONS: 'Ready, with items for qualified reviewers',
  NOT_READY: 'Not ready: open items remain',
};
const STATUS_ICON: Record<Dossier['status'], string> = { READY: 'CheckCircle', READY_WITH_ESCALATIONS: 'UserGear', NOT_READY: 'XCircle' };
const FIELD_STATUS: Record<string, [string, string]> = {
  corroborated: ['Two witnesses agree', 'CheckCircle'],
  single_source: ['One witness', 'Link'],
  conflict: ['Witnesses disagree', 'XCircle'],
  escalated: ['Escalated', 'UserGear'],
  missing: ['Missing', 'XCircle'],
  pending_confirmation: ['Awaiting confirmation', 'Clock'],
};
const SOURCE_ICON: Record<string, string> = { photo: 'Camera', voice: 'Microphone', keypad: 'TextAa', document: 'FileText', taskpack: 'Package' };
const SOURCE_TEXT: Record<string, string> = { photo: 'photo', voice: 'spoken', keypad: 'typed', document: 'document', taskpack: 'task pack' };
const CONF_DOTS: Record<string, number> = { high: 3, medium: 2, low: 1 };
const RESOLUTION: Record<string, string> = {
  corrected_by_worker: 'corrected by the worker', recaptured: 'photo taken again', escalated: 'sent to a reviewer', confirmed_latest: 'worker confirmed the latest',
};
const MSG_KIND: Record<string, string> = { conflict: 'bad', error: 'bad', guard: 'warn', escalation: 'warn', quality: 'info', gate: 'gate' };

function witness(s: DossierSource, old = false): string {
  const conf = s.source !== 'keypad' && s.source !== 'taskpack' && s.confidence < 1 ? ` <span class="cf">${s.source === 'voice' ? 'speech' : 'read'} ${s.confidence.toFixed(2)}</span>` : '';
  const body = `<b>${esc(SOURCE_TEXT[s.source] ?? s.source)}</b> ${esc(s.display)}${s.quote ? ` <q>${esc(s.quote)}</q>` : ''}${conf} <code>${esc(s.ref)}</code>`;
  return `<div class="w w-${esc(s.source)}${old ? ' old' : ''}"><i class="si">${ic(SOURCE_ICON[s.source] ?? 'Link', 13)}</i><div>${old ? `<s>${body}</s> <span class="note">${esc(s.note ?? s.status)}</span>` : body}</div></div>`;
}

function detailOf(type: string, c: string): string {
  try {
    const o = JSON.parse(c) as Record<string, unknown>;
    if (type === 'utterance') return `“${String(o.text ?? '')}”${typeof o.asrConfidence === 'number' ? ` · speech ${o.asrConfidence}` : ''}`;
    if (type === 'evidence') { const e = (o.evidence ?? {}) as Record<string, unknown>; return `${e.id ?? ''} ${String(e.reqId ?? '').replace(/_/g, ' ')}`; }
    if (type === 'vision') return `reading of ${String(o.evidenceId ?? '')}`;
    if (type === 'review') return String(o.decision ?? o.action ?? '');
    if (type === 'start') return `${String((o.worker as { name?: string } | undefined)?.name ?? '')}`;
    return '';
  } catch { return ''; }
}

export function renderDossierHTML(d: Dossier): string {
  const wo = String(d.job.context['work_order'] ?? d.job.sessionId);
  const ringColor = d.status === 'READY' ? '#7fe0bd' : d.status === 'READY_WITH_ESCALATIONS' ? '#f3c25a' : '#f08a90';
  const C = 2 * Math.PI * 46;
  const ring = `<svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true"><circle cx="60" cy="60" r="46" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="10"/><circle cx="60" cy="60" r="46" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${((C * d.score) / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>`;

  const ctx = Object.entries(d.job.context).filter(([, v]) => typeof v !== 'object');
  const woGrid = ctx.map(([k, v]) => `<div><dt>${esc(cap(k.replace(/_/g, ' ')))}</dt><dd>${esc(v)}</dd></div>`).join('');

  const fieldCards = d.fields.map((f) => {
    const [stText, stIcon] = FIELD_STATUS[f.status] ?? [f.status, 'Link'];
    const dots = CONF_DOTS[f.confidence] ?? 0;
    return `<article class="f st-${esc(f.status)}">
<div class="f-top"><div class="f-label">${esc(cap(f.label))}<code class="fid">${esc(f.id)}</code></div><div class="f-val">${f.value === null ? '<span class="none">none</span>' : esc(f.value)}</div></div>
<div class="f-mid"><span class="pill p-${esc(f.status)}">${ic(stIcon, 12)}${esc(stText)}</span><span class="conf" title="confidence: ${esc(f.confidence)}">${[1, 2, 3].map((n) => `<i class="${n <= dots ? 'on' : ''}"></i>`).join('')}<em>${esc(f.confidence === 'none' ? 'no confidence yet' : `${f.confidence} confidence`)}</em></span></div>
<div class="why">${esc(f.why)}</div>
${f.sources.map((s) => witness(s)).join('')}${f.history.map((s) => witness(s, true)).join('')}
</article>`;
  }).join('');

  const calcs = d.calculations.map((c) => `<div><span>${esc(cap(c.label))}</span><b>${c.value === null ? '<span class="none">n/a</span>' : `${esc(c.value)} <small>${esc(c.unit ?? '')}</small>`}</b>${c.value === null && c.missing.length ? `<em>waiting for ${esc(c.missing.join(', '))}</em>` : ''}</div>`).join('');

  const ruleRows = d.rules.map((r) => {
    const res = r.status === 'pass' ? ['ok', 'CheckCircle', 'pass'] : r.status === 'fail' ? ['bad', 'XCircle', 'fail'] : ['muted', 'Clock', r.status];
    const sev = r.severity === 'block' ? 'bad' : r.severity === 'escalate' ? 'warn' : 'info';
    const detail = r.status === 'fail' ? esc(r.message) : r.missing.length ? `<span class="none">waiting for ${esc(r.missing.join(', '))}</span>` : '';
    return `<tr><td><code class="rid">${esc(r.id)}</code></td><td>${esc(r.description)}</td><td><span class="chip ${sev}">${esc(r.severity)}</span></td><td><span class="chip ${res[0]}">${ic(res[1], 12)}${esc(res[2])}</span></td><td>${detail}</td></tr>`;
  }).join('');

  const fieldLabel = (id: string) => d.fields.find((f) => f.id === id)?.label ?? id;
  const conflictCards = d.conflicts.map((c) => {
    const state = c.resolvedAt ? `<span class="chip ok">${ic('CheckCircle', 12)}${esc(RESOLUTION[c.resolution ?? ''] ?? c.resolution ?? 'resolved')} · ${esc(clock(c.resolvedAt))}</span>`
      : c.resolution === 'escalated' ? `<span class="chip warn">${ic('UserGear', 12)}sent to a reviewer</span>` : `<span class="chip bad">${ic('XCircle', 12)}open</span>`;
    const vals = c.values.map((v) => `<div class="cv"><i class="si s-${esc(v.source)}">${ic(SOURCE_ICON[v.source] ?? 'Link', 13)}</i><b>${esc(v.value)}</b><span>${esc(SOURCE_TEXT[v.source] ?? v.source)}${v.quote ? ` · <q>${esc(v.quote)}</q>` : ''} <code>${esc(v.ref)}</code></span></div>`).join('<div class="ne">≠</div>');
    return `<div class="cfl"><div class="cfl-h"><b>${esc(cap(fieldLabel(c.field)))}</b><span>${esc(c.kind === 'cross_modal' ? 'spoken against photo' : 'contradictory notes')} · found ${esc(clock(c.detectedAt))}</span>${state}</div><div class="cfl-v">${vals}</div>${c.note ? `<div class="why">${esc(c.note)}</div>` : ''}</div>`;
  }).join('');

  const escCards = d.escalations.map((e) => `<div class="esc"><i class="bi">${ic(e.kind === 'authority' ? 'Gavel' : 'UserGear', 18)}</i><div><b>${esc(e.title.en)}</b><div class="why">${esc(e.detail.en)}</div>${e.quote ? `<div class="qt"><q>${esc(e.quote)}</q> <code>${esc(e.refs.join(', '))}</code></div>` : ''}</div><div class="esc-to"><span>to</span><b>${esc(e.toLabel)}</b><span class="chip ${e.status === 'open' ? 'warn' : 'ok'}">${esc(e.status)}</span>${e.reviewerNote ? `<div class="why">${esc(e.reviewerNote)}</div>` : ''}</div></div>`).join('');

  const opinions = d.opinions.map((o) => `<li><q>${esc(o.text)}</q> <span class="note">recorded as an opinion on <code>${esc(o.conclusion)}</code>, ${esc(clock(o.at))}</span></li>`).join('');

  const evCards = d.evidence.map((e) => {
    const q = e.quality as { sharpness?: number } | undefined;
    const pill = e.status === 'accepted' ? 'ok' : e.status === 'rejected' ? 'bad' : 'muted';
    return `<figure class="ev"><div class="ev-img">${e.thumb ? `<img src="${esc(e.thumb)}" alt="${esc(e.label)}">` : ic('Camera', 28)}<span class="chip ${pill}">${ic(e.status === 'accepted' ? 'CheckCircle' : e.status === 'rejected' ? 'XCircle' : 'Clock', 12)}${esc(e.status)}</span></div>
<figcaption><b>${esc(cap(e.label))}</b> <code>${esc(e.id)}</code>${e.rejectReasons.length ? `<div class="bad-t">${esc(e.rejectReasons.join(', ').replace(/_/g, ' '))}</div>` : ''}${e.flags.length ? `<div class="warn-t">${esc(e.flags.join(', ').replace(/_/g, ' '))}</div>` : ''}
<div class="mono">sha256 ${short(e.sha256, 12)}</div><div class="note">${esc(clock(e.capturedAt))}${q?.sharpness !== undefined ? ` · sharpness ${esc(Math.round(q.sharpness))}` : ''}${e.vision ? ` · read ${esc(e.vision.provider)}` : ''}</div></figcaption></figure>`;
  }).join('');

  const chat = d.transcript.map((t) => `<div class="msg ${t.role === 'worker' ? 'worker' : 'copilot'} ${t.role === 'worker' ? '' : `k-${MSG_KIND[t.kind] ?? 'plain'}`}"><span class="tm">${esc(clock(t.at))}</span>${esc(t.text)}</div>`).join('');

  const auditRows = d.audit.entries.map((a) => `<tr><td class="n">${a.seq}</td><td class="mono">${esc(clock(a.at))}</td><td><span class="chip t-${esc(a.type)}">${esc(a.type)}</span></td><td class="dt">${esc(detailOf(a.type, a.c))}</td><td class="mono h">${short(a.prev, 8)} → <b>${short(a.hash, 10)}</b></td></tr>`).join('');

  const blockers = d.gate.blockers.map((b) => `<li class="bad-t">${ic('XCircle', 14)}${esc(b.text.en)}</li>`).join('');
  const warnings = d.gate.warnings.map((w) => `<li class="warn-t">${ic('Warning', 14)}${esc(w.text.en)}</li>`).join('');
  const sec = (icon: string, title: string, body: string, aside = '') => (body ? `<section><h2><i class="hi">${ic(icon, 15)}</i>${title}${aside ? `<small>${aside}</small>` : ''}</h2>${body}</section>` : '');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dossier ${esc(wo)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--ink:#14201b;--ink2:#46544d;--ink3:#6b7a72;--acc:#17795e;--accink:#0d5944;--soft:#d9eee5;--wash:#ecf6f1;--paper:#f2f5f1;--hair:#e3e9e5;--bad:#b4232c;--badwash:#fbe6e7;--warn:#8a5d00;--warnwash:#fff2d6;--info:#1f5fa8;--infowash:#e5f0fb;--dark:#0f1914;--mint:#7fe0bd;--mono:"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:var(--paper);color:var(--ink);font:13px/1.5 Outfit,system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Devanagari",sans-serif}
main{max-width:1000px;margin:0 auto;padding:24px 20px 32px}
.ic{display:inline-block;vertical-align:-0.15em;flex:none}
code,.mono{font-family:var(--mono);font-size:.86em}
q{font-style:italic;color:var(--ink2)}q::before{content:"“"}q::after{content:"”"}
.none,.note{color:var(--ink3)}.note{font-size:11px}
.hero{background:radial-gradient(120% 160% at 88% 0%,#21594a 0%,#13261f 42%,var(--dark) 70%);color:#fff;border-radius:18px;padding:20px 24px 22px;position:relative;overflow:hidden}
.hero::after{content:"";position:absolute;right:-60px;bottom:-90px;width:300px;height:300px;border-radius:50%;border:1.5px solid rgba(127,224,189,.16);box-shadow:0 0 0 38px rgba(127,224,189,.035),0 0 0 76px rgba(127,224,189,.025)}
.brand{display:flex;align-items:center;gap:9px;font-weight:650;font-size:14px;position:relative;z-index:1}
.brand span{color:var(--mint);font-weight:500}
.brand .doc{margin-left:auto;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#a8dcc8;border:1px solid #2f6151;border-radius:99px;padding:3px 10px;font-weight:600}
.hero-g{display:grid;grid-template-columns:1fr auto;gap:20px;align-items:center;margin-top:16px;position:relative;z-index:1}
.kicker{color:#a8dcc8;font-size:13px;font-weight:500}
h1{font-size:30px;line-height:1.08;margin:3px 0 8px;letter-spacing:-.01em;font-weight:700}
.meta{color:#c5d6ce;font-size:11.5px;display:flex;flex-wrap:wrap;gap:4px 14px}
.meta b{color:#fff;font-weight:550}
.status{display:inline-flex;align-items:center;gap:8px;margin-top:14px;padding:7px 14px;border-radius:99px;font-weight:650;font-size:13.5px}
.status.READY{background:#1f9d78;color:#fff}.status.READY_WITH_ESCALATIONS{background:#f3c25a;color:#3a2700}.status.NOT_READY{background:#e0525a;color:#fff}
.ring{position:relative;width:120px;height:120px}.ring b{position:absolute;inset:0;display:grid;place-content:center;text-align:center;font-size:30px;line-height:1;font-weight:700}.ring b small{display:block;font-size:10px;font-weight:500;color:#a8dcc8;letter-spacing:.08em;text-transform:uppercase;margin-top:4px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}
.kpi{background:#fff;border:1px solid var(--hair);border-radius:14px;padding:12px 13px;display:flex;gap:10px;align-items:flex-start}
.kpi i,.hi,.bi{flex:none;display:grid;place-items:center;border-radius:50%;background:var(--soft);color:var(--accink)}
.kpi i{width:34px;height:34px}.kpi b{display:block;font-size:21px;line-height:1.1;font-weight:700}.kpi span{font-size:11.5px;color:var(--ink2);line-height:1.3;display:block}
.kpi.warn i{background:var(--warnwash);color:var(--warn)}.kpi.bad i{background:var(--badwash);color:var(--bad)}
section{background:#fff;border:1px solid var(--hair);border-radius:16px;padding:15px 17px;margin:12px 0}
h2{display:flex;align-items:center;gap:9px;font-size:15px;margin:0 0 11px;font-weight:650}
.hi{width:28px;height:28px}
h2 small{margin-left:auto;font-weight:500;color:var(--ink3);font-size:11.5px}
ul.items{list-style:none;margin:0;padding:0}ul.items li{display:flex;gap:7px;align-items:flex-start;margin:4px 0}
.bad-t{color:var(--bad)}.warn-t{color:var(--warn)}
dl.wo{display:grid;grid-template-columns:repeat(3,1fr);gap:0 18px;margin:0}
dl.wo div{border-bottom:1px solid var(--hair);padding:6px 0}dl.wo dt{font-size:10.5px;color:var(--ink3)}dl.wo dd{margin:0;font-weight:550}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.f{border:1px solid var(--hair);border-radius:13px;padding:11px 12px 10px;break-inside:avoid;background:#fff}
.f.st-corroborated{background:linear-gradient(180deg,#f6fbf8,#fff 46%)}.f.st-conflict,.f.st-missing{background:linear-gradient(180deg,#fdf3f3,#fff 46%)}.f.st-single_source,.f.st-pending_confirmation,.f.st-escalated{background:linear-gradient(180deg,#fffaf0,#fff 46%)}
.f-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.f-label{font-weight:650;font-size:13.5px;line-height:1.25}.fid{display:block;font-size:10px;color:var(--ink3);font-weight:400;margin-top:2px}
.f-val{font:600 15px/1.2 var(--mono);white-space:nowrap;text-align:right}
.f-mid{display:flex;align-items:center;gap:9px;margin:7px 0 3px;flex-wrap:wrap}
.pill,.chip{display:inline-flex;align-items:center;gap:4px;border-radius:99px;padding:2px 8px;font-size:11px;font-weight:600;white-space:nowrap}
.p-corroborated,.chip.ok{background:var(--soft);color:var(--accink)}.p-conflict,.p-missing,.chip.bad{background:var(--badwash);color:var(--bad)}
.p-single_source,.p-pending_confirmation,.p-escalated,.chip.warn{background:var(--warnwash);color:var(--warn)}.chip.info{background:var(--infowash);color:var(--info)}.chip.muted{background:var(--paper);color:var(--ink2)}
.conf{display:inline-flex;gap:3px;align-items:center}.conf i{width:13px;height:5px;border-radius:3px;background:#dfe6e2}.conf i.on{background:var(--acc)}.conf em{font-style:normal;font-size:10.5px;color:var(--ink3);margin-left:4px}
.why{font-size:11.5px;color:var(--ink2);margin:2px 0 4px}
.w{display:flex;gap:7px;align-items:flex-start;font-size:11.5px;margin-top:5px;line-height:1.4}
.si{flex:none;width:21px;height:21px;border-radius:50%;display:grid;place-items:center;background:var(--paper);color:var(--ink2)}
.w-photo .si,.s-photo{background:var(--infowash);color:var(--info)}.w-voice .si,.s-voice{background:var(--soft);color:var(--accink)}.w-document .si,.s-document{background:var(--warnwash);color:var(--warn)}
.w code,.cv code,.qt code,.ev code{color:var(--ink3);background:var(--paper);border-radius:4px;padding:0 4px;font-size:10px}
.cf{font-size:10.5px;color:var(--ink3)}
.w.old{opacity:.62}.w.old s{text-decoration-color:var(--bad)}
.calc{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.calc div{background:var(--wash);border-radius:12px;padding:10px 12px}.calc span{display:block;font-size:11.5px;color:var(--ink2)}.calc b{display:block;font:650 19px/1.25 var(--mono)}.calc small{font-size:11px;font-weight:500;color:var(--ink2)}.calc em{font-size:10.5px;color:var(--ink3);font-style:normal}
table{width:100%;border-collapse:separate;border-spacing:0;font-size:11.5px}
th{font-size:10.5px;color:var(--ink3);font-weight:600;text-align:left;padding:6px 8px;background:var(--paper)}th:first-child{border-radius:8px 0 0 8px}th:last-child{border-radius:0 8px 8px 0}
td{padding:6px 8px;border-bottom:1px solid var(--hair);vertical-align:top}tr{break-inside:avoid}
.rid{font-size:10px;background:var(--paper);border-radius:5px;padding:1px 6px;color:var(--ink2);white-space:nowrap}
.cfl{border:1px solid var(--hair);border-radius:13px;padding:11px 12px;margin-bottom:8px;break-inside:avoid}
.cfl-h{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.cfl-h span:not(.chip){color:var(--ink3);font-size:11.5px}.cfl-h .chip{margin-left:auto}
.cfl-v{display:flex;align-items:stretch;gap:10px;margin-top:9px}
.cv{flex:1;display:flex;gap:9px;align-items:center;background:var(--paper);border-radius:10px;padding:8px 10px}.cv b{font:650 17px var(--mono)}.cv span{font-size:11px;color:var(--ink2)}
.ne{align-self:center;font-size:20px;font-weight:700;color:var(--bad)}
.esc{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:start;border:1px solid #f0dfb6;background:linear-gradient(180deg,#fffaf0,#fff 60%);border-radius:13px;padding:11px 12px;margin-bottom:8px;break-inside:avoid}
.bi{width:36px;height:36px;background:var(--warnwash);color:var(--warn)}
.qt{font-size:11.5px;margin-top:3px}
.esc-to{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:3px}.esc-to span:first-child{font-size:10.5px;color:var(--ink3)}.esc-to b{font-size:12.5px}
ul.op{margin:0;padding-left:18px}ul.op li{margin:3px 0}
.evs{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.ev{margin:0;border:1px solid var(--hair);border-radius:13px;overflow:hidden;break-inside:avoid;background:#fff}
.ev-img{position:relative;aspect-ratio:4/3;background:var(--paper);display:grid;place-items:center;color:var(--ink3)}
.ev-img img{width:100%;height:100%;object-fit:cover;display:block}
.ev-img .chip{position:absolute;left:7px;top:7px;box-shadow:0 1px 3px rgba(0,0,0,.18)}
.ev figcaption{padding:8px 10px 9px;font-size:11.5px;line-height:1.35}.ev figcaption b{font-weight:650}.ev .mono{font-size:9.5px;color:var(--ink3);margin-top:3px}
.chat{display:flex;flex-direction:column;gap:4px}
.msg{max-width:84%;padding:4px 10px 5px;border-radius:12px;font-size:11.5px;line-height:1.4;break-inside:avoid}
.msg .tm{font:9.5px var(--mono);opacity:.62;margin-right:7px;white-space:nowrap}
.msg.copilot{align-self:flex-start;background:var(--paper);border-top-left-radius:4px}
.msg.worker{align-self:flex-end;background:var(--acc);color:#fff;border-top-right-radius:4px}
.msg.k-bad{background:var(--badwash);color:#5d1218}.msg.k-warn{background:var(--warnwash);color:#4d3500}.msg.k-info{background:var(--infowash);color:#163f6e}.msg.k-gate{background:var(--soft);color:var(--accink)}
.chain{display:flex;gap:12px;align-items:center;flex-wrap:wrap;background:var(--dark);color:#fff;border-radius:12px;padding:11px 14px;margin-bottom:10px;font-size:12px}
.chain code{color:var(--mint);font-size:11px;word-break:break-all}.chain .chip{margin-left:auto}
.audit td.n{color:var(--ink3);font-variant-numeric:tabular-nums;width:26px}.audit td.dt{color:var(--ink2);max-width:330px}.audit td.h{white-space:nowrap;font-size:10px;color:var(--ink3)}.audit td.h b{color:var(--ink);font-weight:600}
.chip.t-utterance{background:var(--soft);color:var(--accink)}.chip.t-evidence,.chip.t-vision{background:var(--infowash);color:var(--info)}.chip.t-exit,.chip.t-start,.chip.t-review{background:var(--dark);color:#fff}
.disc{display:flex;gap:10px;align-items:flex-start;margin-top:12px;padding:12px 14px;border-radius:14px;background:var(--wash);color:var(--accink);font-size:12px}
footer{font-size:10.5px;color:var(--ink3);text-align:center;margin-top:14px}
@media (max-width:760px){.fields{grid-template-columns:1fr}.kpis,.evs{grid-template-columns:1fr 1fr}dl.wo,.calc{grid-template-columns:1fr 1fr}.hero-g{grid-template-columns:1fr}.cfl-v{flex-direction:column}.ne{display:none}}
@page{size:A4;margin:11mm 10mm 12mm}
@media print{body{background:#fff}main{padding:0;max-width:none}section{break-inside:auto}h2{break-after:avoid}.kpi,.calc div{break-inside:avoid}}
</style></head><body><main>
<header class="hero">
<div class="brand"><svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><circle cx="12" cy="16" r="9" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="20" cy="16" r="9" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M16 8.6a9 9 0 0 1 0 14.8a9 9 0 0 1 0-14.8z" fill="#7fe0bd"/></svg>Saakshi <span>साक्षी</span><span class="doc">Field evidence dossier</span></div>
<div class="hero-g"><div>
<div class="kicker">${esc(d.job.pack.title)}</div>
<h1>${esc(wo)}</h1>
<div class="meta"><span>worker <b>${esc(d.job.worker.name)}</b> (${esc(d.job.worker.id)})</span><span>started <b>${esc(time(d.job.startedAt))}</b></span>${d.job.closedAt ? `<span>closed <b>${esc(time(d.job.closedAt))}</b></span>` : ''}<span>task pack <b>${esc(d.job.pack.id)} v${esc(d.job.pack.version)}</b></span><span>session <b>${esc(d.job.sessionId)}</b></span></div>
<div class="status ${d.status}">${ic(STATUS_ICON[d.status], 17)}${esc(STATUS_TEXT[d.status])}</div>
</div><div class="ring">${ring}<b>${esc(d.score)}<small>readiness</small></b></div></div>
</header>
<div class="kpis">
<div class="kpi"><i>${ic('CheckCircle', 18)}</i><div><b>${d.summary.corroborated} of ${d.summary.fields}</b><span>fields with two witnesses that agree</span></div></div>
<div class="kpi${d.summary.conflicts > d.summary.conflictsResolved ? ' bad' : ''}"><i>${ic('Scales', 18)}</i><div><b>${d.summary.conflictsResolved} of ${d.summary.conflicts}</b><span>conflicts resolved on site</span></div></div>
<div class="kpi${d.summary.escalations ? ' warn' : ''}"><i>${ic('UserGear', 18)}</i><div><b>${d.summary.escalations}</b><span>items for qualified reviewers</span></div></div>
<div class="kpi"><i>${ic('Camera', 18)}</i><div><b>${d.summary.evidenceAccepted}</b><span>photos accepted, ${d.summary.evidenceRejected} rejected on the phone</span></div></div>
</div>
${sec('Warning', 'Open items', blockers || warnings ? `<ul class="items">${blockers}${warnings}</ul>` : '')}
${sec('ListChecks', 'Work order', `<dl class="wo">${woGrid}</dl>`, 'from the task pack')}
${sec('Link', 'Recorded values and their witnesses', `<div class="fields">${fieldCards}</div>`, `${d.fields.length} fields`)}
${sec('Calculator', 'Calculations', calcs ? `<div class="calc">${calcs}</div>` : '')}
${sec('ShieldCheck', 'Validation rules', `<table><tr><th>Rule ID</th><th>Rule</th><th>Severity</th><th>Result</th><th>Detail</th></tr>${ruleRows}</table>`, `${d.rules.filter((r) => r.status === 'pass').length} of ${d.rules.length} pass`)}
${sec('Scales', 'Conflicts', conflictCards, 'when two witnesses disagreed')}
${sec('Gavel', 'Escalations', escCards, 'conclusions this worker may not make')}
${sec('ChatCircleDots', 'Opinions recorded, not findings', opinions ? `<ul class="op">${opinions}</ul>` : '')}
${sec('Camera', 'Evidence', `<div class="evs">${evCards}</div>`, 'every photo is fingerprinted; rejected photos stay on record')}
${sec('ChatCircleDots', 'Conversation', `<div class="chat">${chat}</div>`, `${d.transcript.length} messages`)}
${sec('Fingerprint', 'Audit trail', `<div class="chain">${ic('Hash', 16)}<span>${d.audit.count} events, chained with SHA-256. Head</span><code>${esc(d.audit.head)}</code><span class="chip ${d.audit.valid ? 'ok' : 'bad'}">${ic(d.audit.valid ? 'CheckCircle' : 'XCircle', 12)}${d.audit.valid ? 'verified intact' : 'BROKEN'}</span></div><table class="audit"><tr><th>#</th><th>Time</th><th>Event</th><th>Detail</th><th>Previous → hash</th></tr>${auditRows}</table>`, 'any later edit changes every hash after it')}
<div class="disc">${ic('ShieldCheck', 18)}<div>${esc(d.disclaimer)}</div></div>
<footer>Generated by Saakshi from the event log · schema ${esc(d.schema)} · ${esc(time(d.generatedAt))}</footer>
</main></body></html>`;
}
