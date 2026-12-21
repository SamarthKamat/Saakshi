// Task pack validation. A pack is data written by an organiser, so it is checked before use:
// every reference must resolve and every rule must parse, or the pack is refused.
import type { TaskPack } from './types';
import { compile, identifiers } from './expr';

export interface PackIssue { level: 'error' | 'warning'; path: string; message: string }

function ctxHas(ctx: unknown, path: string[]): boolean {
  let cur: unknown = ctx;
  for (const p of path) {
    if (cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, p)) return false;
    cur = (cur as Record<string, unknown>)[p];
  }
  return true;
}

export function validatePack(pack: TaskPack): PackIssue[] {
  const out: PackIssue[] = [];
  const err = (path: string, message: string) => out.push({ level: 'error', path, message });
  const warn = (path: string, message: string) => out.push({ level: 'warning', path, message });
  if (!pack || typeof pack !== 'object') return [{ level: 'error', path: '', message: 'Not an object' }];
  if (pack.schema !== 'saakshi.taskpack/v1') err('schema', 'schema must be "saakshi.taskpack/v1"');
  for (const k of ['id', 'version', 'title', 'fields', 'evidence', 'steps', 'rules', 'calculations', 'roles', 'authority', 'disclaimer'] as const) {
    if ((pack as unknown as Record<string, unknown>)[k] === undefined) err(k, `missing "${k}"`);
  }
  if (out.length) return out;

  const roleIds = new Set(pack.roles.map((r) => r.id));
  const fieldIds = new Set<string>();
  pack.fields.forEach((f, i) => {
    const p = `fields[${i}]`;
    if (fieldIds.has(f.id)) err(p, `duplicate field id "${f.id}"`);
    fieldIds.add(f.id);
    if (!/^[a-z][a-z0-9_]*$/.test(f.id)) err(p, `field id "${f.id}" must be lower_snake_case`);
    if (!f.label?.en || !f.label?.hi) err(p, `field "${f.id}" needs English and Hindi labels`);
    if (f.type === 'enum' && !(f.options && f.options.length >= 2)) err(p, `enum "${f.id}" needs at least two options`);
    if (f.type === 'id' && f.pattern) { try { new RegExp(f.pattern); } catch { err(p, `bad pattern for "${f.id}"`); } }
    if (f.type === 'number' && f.min !== undefined && f.max !== undefined && f.min > f.max) err(p, `min > max for "${f.id}"`);
    if (!f.cues?.length && f.type !== 'enum') warn(p, `field "${f.id}" has no spoken cues; it can only be filled when it is in focus`);
    if (!f.sources?.length) warn(p, `field "${f.id}" lists no sources`);
  });

  const evIds = new Set<string>();
  pack.evidence.forEach((e, i) => {
    const p = `evidence[${i}]`;
    if (evIds.has(e.id)) err(p, `duplicate evidence id "${e.id}"`);
    evIds.add(e.id);
    for (const r of e.reads || []) if (!fieldIds.has(r)) err(p, `evidence "${e.id}" reads unknown field "${r}"`);
    for (const c of e.checks || []) if (c.field && !fieldIds.has(c.field)) err(p, `check "${c.id}" maps to unknown field "${c.field}"`);
    for (const [k, f] of Object.entries(e.qr_keys || {})) if (!(e.reads || []).includes(f)) err(p, `QR key "${k}" maps to "${f}", which this evidence does not read`);
  });

  const placed = new Set<string>();
  pack.steps.forEach((s, i) => {
    const p = `steps[${i}]`;
    for (const f of s.fields) { if (!fieldIds.has(f)) err(p, `step "${s.id}" uses unknown field "${f}"`); if (placed.has(f)) warn(p, `field "${f}" appears in more than one step`); placed.add(f); }
    for (const e of s.evidence) if (!evIds.has(e)) err(p, `step "${s.id}" uses unknown evidence "${e}"`);
    if (!s.fields.length && !s.evidence.length) warn(p, `step "${s.id}" asks for nothing`);
  });
  for (const f of pack.fields) if (f.required && !placed.has(f.id)) err('steps', `required field "${f.id}" is not in any step`);
  for (const e of pack.evidence) if (e.required && !pack.steps.some((s) => s.evidence.includes(e.id))) err('steps', `required evidence "${e.id}" is not in any step`);

  const calcIds = new Set<string>();
  const checkIds = new Set(pack.evidence.flatMap((e) => (e.checks || []).map((c) => `${e.id}.${c.id}`)));
  const checkRefs = (expr: string, p: string, allowCalcs: Set<string>) => {
    let node;
    try { node = compile(expr); } catch (e) { err(p, `cannot parse "${expr}": ${(e as Error).message}`); return; }
    for (const id of identifiers(node)) {
      const parts = id.split('.');
      if (parts[0] === 'ctx') { if (!ctxHas(pack.context, parts.slice(1))) err(p, `unknown context value "${id}"`); }
      else if (parts[0] === 'calc') { if (!allowCalcs.has(parts[1])) err(p, `unknown or later calculation "${id}"`); }
      else if (parts[0] === 'evidence') { if (!evIds.has(parts[1])) err(p, `unknown evidence "${id}"`); }
      else if (parts[0] === 'check') { if (!checkIds.has(parts.slice(1).join('.'))) err(p, `unknown check "${id}"`); }
      else if (!fieldIds.has(id)) err(p, `unknown field "${id}"`);
    }
  };
  pack.calculations.forEach((c, i) => { checkRefs(c.expr, `calculations[${i}]`, new Set(calcIds)); calcIds.add(c.id); });
  pack.rules.forEach((r, i) => {
    const p = `rules[${i}]`;
    if (r.when) checkRefs(r.when, p, calcIds);
    checkRefs(r.assert, p, calcIds);
    if (!['block', 'warn', 'escalate'].includes(r.severity)) err(p, `bad severity "${r.severity}"`);
    if (r.escalate_to && !roleIds.has(r.escalate_to)) err(p, `unknown role "${r.escalate_to}"`);
    if (!r.message?.en || !r.message?.hi) err(p, `rule "${r.id}" needs English and Hindi messages`);
  });
  pack.authority.protected_conclusions.forEach((c, i) => {
    const p = `authority.protected_conclusions[${i}]`;
    if (!roleIds.has(c.escalate_to)) err(p, `unknown role "${c.escalate_to}"`);
    if (!c.patterns.length && !(c.subjects || []).length) err(p, `conclusion "${c.id}" has no patterns or subjects`);
  });
  if (pack.review_role && !roleIds.has(pack.review_role)) err('review_role', `unknown role "${pack.review_role}"`);
  if (pack.supervisor_role && !roleIds.has(pack.supervisor_role)) err('supervisor_role', `unknown role "${pack.supervisor_role}"`);
  return out;
}

export const packOk = (p: TaskPack) => !validatePack(p).some((i) => i.level === 'error');
