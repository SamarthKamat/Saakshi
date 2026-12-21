import { describe, expect, it } from 'vitest';
import { UNKNOWN, compile, identifiers, run, type Val } from '../src/engine/expr';
import { makeResolver } from '../src/engine/analysis';
import type { SessionState } from '../src/engine/types';
import { pack } from './helpers';

const env = (o: Record<string, Val>) => (p: string) => (Object.hasOwn(o, p) ? o[p] : UNKNOWN);

describe('rule language', () => {
  it('follows arithmetic precedence', () => {
    expect(run('2 + 3 * 4', env({}))).toBe(14);
    expect(run('(2 + 3) * 4', env({}))).toBe(20);
    expect(run('10 % 4 - 1', env({}))).toBe(1);
  });

  it('compares and combines', () => {
    const r = env({ a: 5, b: 7 });
    expect(run('a < b && b <= 7', r)).toBe(true);
    expect(run('a == 5 and not (b != 7)', r)).toBe(true);
    expect(run('a > b or false', r)).toBe(false);
  });

  it('keeps missing evidence unknown instead of guessing', () => {
    expect(run('reading >= 0', env({}))).toBe(UNKNOWN);
    expect(run('present(reading)', env({}))).toBe(false);
    expect(run('x / 0', env({ x: 4 }))).toBe(UNKNOWN);
  });

  it('matches identifiers against spoken suffixes', () => {
    expect(run('same_id("SM24A019233", "*9233")', env({}))).toBe(true);
    expect(run('same_id("*9233", "SM24A019233")', env({}))).toBe(true);
    expect(run('same_id("sm-24a 019233", "SM24A019233")', env({}))).toBe(true);
    expect(run('same_id("SM24A019871", "*9233")', env({}))).toBe(false);
  });

  it('has the helpers task packs need', () => {
    expect(run('digits("SL-778201")', env({}))).toBe(778201);
    expect(run('in_range(231, 207, 253)', env({}))).toBe(true);
    expect(run('days_between("2026-11-05", "2026-12-20")', env({}))).toBe(45);
    expect(run('round(137 / 45, 1)', env({}))).toBe(3);
    expect(run('if(x > 3, "high", "low")', env({ x: 5 }))).toBe('high');
  });

  it('lists the values an expression depends on', () => {
    expect([...identifiers(compile('calc.units >= 0 && ctx.limit > reading'))].sort()).toEqual(['calc.units', 'ctx.limit', 'reading']);
  });

  it('cannot reach JavaScript', () => {
    expect(() => compile('process.exit(1)')).toThrow();
    expect(() => compile('constructor("return 1")()')).toThrow();
    expect(run('__proto__', env({}))).toBe(UNKNOWN);
  });

  it('resolves context values from the pack only, never from the prototype', () => {
    const pk = pack('smart-meter-install');
    const s = { claims: [], evidence: [] } as unknown as SessionState;
    const r = makeResolver(pk, s, {}, {});
    expect(r('ctx.work_order')).toBe('WO-2026-118904');
    expect(r('ctx.__proto__')).toBe(UNKNOWN);
    expect(r('ctx.constructor')).toBe(UNKNOWN);
    expect(r('ctx.toString')).toBe(UNKNOWN);
  });
});
