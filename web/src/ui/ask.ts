// What "Ask Claude" sends for a visit, and how its answers are read back. Claude cites the record
// with tokens such as [field:meter_reading]. Every token is looked up in the visit before it is
// shown, so a citation to something the record does not hold is marked instead of trusted.
import { buildDossier } from '../engine/dossier';
import type { Bi, Lang, SessionEvent, SessionState, TaskPack } from '../engine/types';

export const CITE_KINDS = ['field', 'rule', 'evidence', 'escalation', 'conflict'] as const;
export type CiteKind = (typeof CITE_KINDS)[number];
export interface Cite { kind: CiteKind; id: string; label: string; known: boolean }
export type Segment = { t: 'text'; v: string } | { t: 'strong'; v: string } | { t: 'cite'; cite: Cite };
/** A paragraph (one item) or a bulleted list (one item per bullet). */
export interface Block { list: boolean; items: Segment[][] }
export type CiteLookup = (kind: CiteKind, id: string) => Cite;

/** The visit's dossier without photo thumbnails or per-event audit entries: everything Claude needs, at a fraction of the size. */
export function dossierForClaude(pack: TaskPack, s: SessionState, events: SessionEvent[], lang: Lang) {
  const d = buildDossier(pack, s, events, { lang, includeThumbs: false });
  return { ...d, audit: { count: d.audit.count, head: d.audit.head, valid: d.audit.valid } };
}

export function citeLookup(pack: TaskPack, s: SessionState, lang: Lang): CiteLookup {
  const L = (b: Bi) => (lang === 'hi' ? b.hi : b.en) || b.en;
  return (kind, id) => {
    let label: string | undefined;
    if (kind === 'field') {
      const f = pack.fields.find((x) => x.id === id);
      if (f) label = L(f.label);
    } else if (kind === 'rule') {
      const r = pack.rules.find((x) => x.id === id);
      if (r) label = L(r.description);
    } else if (kind === 'evidence') {
      // Claude may cite a photo by its id in the visit or by the photo the pack asks for
      const e = s.evidence.find((x) => x.id === id);
      const req = pack.evidence.find((x) => x.id === (e ? e.reqId : id));
      if (req) label = L(req.label);
      else if (e) label = e.reqId;
    } else if (kind === 'escalation') {
      const e = s.escalations.find((x) => x.id === id);
      if (e) label = L(e.title);
    } else {
      const c = s.conflicts.find((x) => x.id === id);
      if (c) {
        const f = pack.fields.find((x) => x.id === c.field);
        label = f ? L(f.label) : c.field;
      }
    }
    return { kind, id, label: label ?? id, known: label !== undefined };
  };
}

const TOKEN = /\[\s*((?:field|rule|evidence|escalation|conflict)\s*:[^\]\n]{1,240})\]|\*\*([^*\n]{1,240})\*\*/g;
const ONE = /^(?:(field|rule|evidence|escalation|conflict)\s*:\s*)?([A-Za-z0-9_.-]{1,80})$/;

/** One line of an answer: plain text, bold text, and citations (a bracket may hold several, separated by commas). */
export function segments(line: string, cite: CiteLookup): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    let parts: Segment[];
    if (m[1] !== undefined) {
      let kind: CiteKind | undefined;
      const cites: Segment[] = [];
      for (const raw of m[1].split(/\s*[,;]\s*/)) {
        const x = ONE.exec(raw.trim());
        kind = (x?.[1] as CiteKind | undefined) ?? kind;
        if (!x || !kind) { cites.length = 0; break; }
        cites.push({ t: 'cite', cite: cite(kind, x[2]) });
      }
      if (!cites.length) continue; // not a citation after all: leave the text as it is
      parts = cites;
    } else {
      parts = [{ t: 'strong', v: m[2] }];
    }
    if (at > last) out.push({ t: 'text', v: line.slice(last, at) });
    out.push(...parts);
    last = at + m[0].length;
  }
  if (last < line.length) out.push({ t: 'text', v: line.slice(last) });
  return out;
}

/** Claude answers in short paragraphs and "-" bullets; anything else is shown as plain text. */
export function answerBlocks(text: string, cite: CiteLookup): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ list: false, items: [segments(para.join(' '), cite)] });
    para = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const bullet = /^(?:[-•*]|\d{1,2}[.)])\s+(.+)$/.exec(line);
    if (!bullet) { para.push(line); continue; }
    flush();
    const prev = blocks[blocks.length - 1];
    const item = segments(bullet[1], cite);
    if (prev?.list) prev.items.push(item);
    else blocks.push({ list: true, items: [item] });
  }
  flush();
  return blocks;
}

/** While an answer streams in, hide a citation that has started but not finished. */
export const withoutOpenCite = (text: string) => text.replace(/\[[^\]\n]{0,240}$/, '');

/** Scroll to the part of the page an answer cited and flash it. */
export function flash(el: HTMLElement | null) {
  if (!el) return;
  el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  el.classList.remove('sk-hit');
  void el.offsetWidth; // restart the animation when the same row is cited twice
  el.classList.add('sk-hit');
  window.setTimeout(() => el.classList.remove('sk-hit'), 2400);
}
