// A tiny, safe expression language for organiser-supplied validation rules and calculations.
// No eval(). Three-valued logic: anything that depends on an unknown value is UNKNOWN,
// so a rule is "pending" (not silently passed) until its inputs exist.
//
//   new_meter_initial_reading <= 5
//   voltage >= 207 and voltage <= 253
//   ends_with(new_meter_serial, "9233") or new_meter_serial == ctx.work_order.allocated_meter_serial
//   calc.units_since_last_bill >= 0

export const UNKNOWN: unique symbol = Symbol('unknown');
export type Val = number | string | boolean | null | typeof UNKNOWN;

type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'null' }
  | { k: 'id'; path: string }
  | { k: 'un'; op: '-' | 'not'; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'call'; fn: string; args: Node[] };

interface Tok { t: 'num' | 'str' | 'id' | 'op' | 'eof'; v: string }

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i; while (j < src.length && /[0-9.]/.test(src[j])) j++;
      out.push({ t: 'num', v: src.slice(i, j) }); i = j; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { s += src[j] === '\\' ? src[++j] : src[j]; j++; }
      if (j >= src.length) throw new Error('Unterminated string');
      out.push({ t: 'str', v: s }); i = j + 1; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i; while (j < src.length && /[A-Za-z0-9_.]/.test(src[j])) j++;
      out.push({ t: 'id', v: src.slice(i, j) }); i = j; continue;
    }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/%<>()!,'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`Unexpected character '${c}' at ${i}`);
  }
  out.push({ t: 'eof', v: '' });
  return out;
}

export function parse(src: string): Node {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek().t === 'op' && peek().v === v;
  const isWord = (v: string) => peek().t === 'id' && peek().v === v;
  const expect = (v: string) => { if (!isOp(v)) throw new Error(`Expected '${v}'`); p++; };

  function orE(): Node {
    let a = andE();
    while (isOp('||') || isWord('or')) { p++; a = { k: 'bin', op: 'or', a, b: andE() }; }
    return a;
  }
  function andE(): Node {
    let a = notE();
    while (isOp('&&') || isWord('and')) { p++; a = { k: 'bin', op: 'and', a, b: notE() }; }
    return a;
  }
  function notE(): Node {
    if (isOp('!') || isWord('not')) { p++; return { k: 'un', op: 'not', a: notE() }; }
    return cmpE();
  }
  function cmpE(): Node {
    const a = addE();
    const t = peek();
    if (t.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(t.v)) { p++; return { k: 'bin', op: t.v, a, b: addE() }; }
    return a;
  }
  function addE(): Node {
    let a = mulE();
    while (isOp('+') || isOp('-')) { const op = toks[p++].v; a = { k: 'bin', op, a, b: mulE() }; }
    return a;
  }
  function mulE(): Node {
    let a = unE();
    while (isOp('*') || isOp('/') || isOp('%')) { const op = toks[p++].v; a = { k: 'bin', op, a, b: unE() }; }
    return a;
  }
  function unE(): Node {
    if (isOp('-')) { p++; return { k: 'un', op: '-', a: unE() }; }
    return prim();
  }
  function prim(): Node {
    const t = peek();
    if (t.t === 'num') { p++; return { k: 'num', v: parseFloat(t.v) }; }
    if (t.t === 'str') { p++; return { k: 'str', v: t.v }; }
    if (isOp('(')) { p++; const e = orE(); expect(')'); return e; }
    if (t.t === 'id') {
      p++;
      if (t.v === 'true' || t.v === 'false') return { k: 'bool', v: t.v === 'true' };
      if (t.v === 'null') return { k: 'null' };
      if (isOp('(')) {
        p++;
        const args: Node[] = [];
        if (!isOp(')')) { args.push(orE()); while (isOp(',')) { p++; args.push(orE()); } }
        expect(')');
        if (!(t.v in FUNCS)) throw new Error(`Unknown function '${t.v}'`);
        return { k: 'call', fn: t.v, args };
      }
      return { k: 'id', path: t.v };
    }
    throw new Error(`Unexpected '${t.v || 'end'}'`);
  }
  const node = orE();
  if (peek().t !== 'eof') throw new Error(`Unexpected '${peek().v}'`);
  return node;
}

export type Resolver = (path: string) => Val;

const num = (v: Val): number | typeof UNKNOWN => {
  if (v === UNKNOWN || v === null) return UNKNOWN;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : UNKNOWN;
};
const str = (v: Val): string | typeof UNKNOWN => (v === UNKNOWN || v === null ? UNKNOWN : String(v));

const FUNCS: Record<string, (args: Val[], raw: Node[], r: Resolver) => Val> = {
  present: (_a, raw, r) => { const v = evaluate(raw[0], r); return v !== UNKNOWN && v !== null && v !== ''; },
  abs: ([a]) => { const x = num(a); return x === UNKNOWN ? UNKNOWN : Math.abs(x); },
  min: (args) => { const xs = args.map(num); return xs.includes(UNKNOWN) ? UNKNOWN : Math.min(...(xs as number[])); },
  max: (args) => { const xs = args.map(num); return xs.includes(UNKNOWN) ? UNKNOWN : Math.max(...(xs as number[])); },
  round: ([a, d]) => { const x = num(a); const k = d === undefined ? 0 : num(d); if (x === UNKNOWN || k === UNKNOWN) return UNKNOWN; const f = 10 ** k; return Math.round(x * f) / f; },
  floor: ([a]) => { const x = num(a); return x === UNKNOWN ? UNKNOWN : Math.floor(x); },
  len: ([a]) => { const s = str(a); return s === UNKNOWN ? UNKNOWN : s.length; },
  lower: ([a]) => { const s = str(a); return s === UNKNOWN ? UNKNOWN : s.toLowerCase(); },
  num: ([a]) => num(a),
  starts_with: ([a, b]) => { const s = str(a), q = str(b); return s === UNKNOWN || q === UNKNOWN ? UNKNOWN : s.toUpperCase().startsWith(q.toUpperCase()); },
  ends_with: ([a, b]) => { const s = str(a), q = str(b); return s === UNKNOWN || q === UNKNOWN ? UNKNOWN : s.toUpperCase().endsWith(q.toUpperCase()); },
  matches: ([a, b]) => { const s = str(a), q = str(b); if (s === UNKNOWN || q === UNKNOWN) return UNKNOWN; try { return new RegExp(q).test(s); } catch { return false; } },
  in_range: ([a, lo, hi]) => { const x = num(a), l = num(lo), h = num(hi); return x === UNKNOWN || l === UNKNOWN || h === UNKNOWN ? UNKNOWN : x >= l && x <= h; },
  days_between: ([a, b]) => {
    const s = str(a), q = str(b);
    if (s === UNKNOWN || q === UNKNOWN) return UNKNOWN;
    const d1 = Date.parse(s), d2 = Date.parse(q);
    return Number.isFinite(d1) && Number.isFinite(d2) ? Math.round((d2 - d1) / 86400000) : UNKNOWN;
  },
  /** identifiers: "SM24A019233" vs "*9233" (spoken suffix) or full; ignores case, spaces and dashes */
  same_id: ([a, b]) => {
    const s = str(a), q = str(b);
    if (s === UNKNOWN || q === UNKNOWN) return UNKNOWN;
    const A = s.toUpperCase().replace(/[\s-]/g, ''), B = q.toUpperCase().replace(/[\s-]/g, '');
    if (A.startsWith('*')) return B.endsWith(A.slice(1));
    if (B.startsWith('*')) return A.endsWith(B.slice(1));
    return A === B;
  },
  /** numeric part of an identifier: digits("SL-778201") = 778201 */
  digits: ([a]) => { const s = str(a); if (s === UNKNOWN) return UNKNOWN; const d = s.replace(/\D/g, ''); return d ? parseInt(d, 10) : UNKNOWN; },
  if: (_a, raw, r) => { const c = evaluate(raw[0], r); if (c === UNKNOWN) return UNKNOWN; return evaluate(c ? raw[1] : raw[2], r); },
};

export function evaluate(node: Node, r: Resolver): Val {
  switch (node.k) {
    case 'num': return node.v;
    case 'str': return node.v;
    case 'bool': return node.v;
    case 'null': return null;
    case 'id': return r(node.path);
    case 'un': {
      const a = evaluate(node.a, r);
      if (a === UNKNOWN) return UNKNOWN;
      if (node.op === 'not') return !a;
      const x = num(a); return x === UNKNOWN ? UNKNOWN : -x;
    }
    case 'call': {
      const fn = FUNCS[node.fn];
      const lazy = node.fn === 'present' || node.fn === 'if';
      return fn(lazy ? [] : node.args.map((a) => evaluate(a, r)), node.args, r);
    }
    case 'bin': {
      if (node.op === 'and') {
        const a = evaluate(node.a, r);
        if (a === false) return false;
        const b = evaluate(node.b, r);
        if (b === false) return false;
        if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
        return Boolean(a) && Boolean(b);
      }
      if (node.op === 'or') {
        const a = evaluate(node.a, r);
        if (a === true) return true;
        const b = evaluate(node.b, r);
        if (b === true) return true;
        if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
        return Boolean(a) || Boolean(b);
      }
      const a = evaluate(node.a, r), b = evaluate(node.b, r);
      if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
      if (node.op === '==' || node.op === '!=') {
        let eq: boolean;
        if (typeof a === 'number' || typeof b === 'number') { const x = num(a), y = num(b); eq = x !== UNKNOWN && y !== UNKNOWN && Math.abs(x - y) < 1e-9; }
        else if (typeof a === 'string' && typeof b === 'string') eq = a.trim().toUpperCase() === b.trim().toUpperCase();
        else eq = a === b;
        return node.op === '==' ? eq : !eq;
      }
      const x = num(a), y = num(b);
      if (x === UNKNOWN || y === UNKNOWN) return UNKNOWN;
      switch (node.op) {
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        case '/': return y === 0 ? UNKNOWN : x / y;
        case '%': return y === 0 ? UNKNOWN : x % y;
        case '<': return x < y;
        case '<=': return x <= y;
        case '>': return x > y;
        case '>=': return x >= y;
      }
      throw new Error(`Bad operator ${node.op}`);
    }
  }
}

/** Identifiers an expression reads (used to explain pending rules). */
export function identifiers(node: Node, out: Set<string> = new Set()): Set<string> {
  if (node.k === 'id') out.add(node.path);
  else if (node.k === 'un') identifiers(node.a, out);
  else if (node.k === 'bin') { identifiers(node.a, out); identifiers(node.b, out); }
  else if (node.k === 'call') node.args.forEach((a) => identifiers(a, out));
  return out;
}

const cache = new Map<string, Node>();
export function compile(src: string): Node {
  let n = cache.get(src);
  if (!n) { n = parse(src); cache.set(src, n); }
  return n;
}

export function run(src: string, r: Resolver): Val {
  return evaluate(compile(src), r);
}
