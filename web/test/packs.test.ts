import { describe, expect, it } from 'vitest';
import { validatePack } from '../src/engine/packs';
import type { TaskPack } from '../src/engine/types';
import { PACKS } from '../src/taskpacks';

const clone = (p: TaskPack): TaskPack => structuredClone(p);
const errors = (p: TaskPack) => validatePack(p).filter((i) => i.level === 'error').map((i) => i.message);

describe('task packs', () => {
  it.each(PACKS.map((p) => [p.id, p] as const))('%s is valid', (_id, p) => {
    expect(errors(p)).toEqual([]);
  });

  it('rejects a rule that names an unknown field', () => {
    const p = clone(PACKS[0]);
    p.rules[0].assert = 'no_such_field > 1';
    expect(errors(p).join()).toMatch(/unknown field "no_such_field"/);
  });

  it('rejects an escalation to a role that does not exist', () => {
    const p = clone(PACKS[0]);
    p.rules[0].escalate_to = 'ghost';
    expect(errors(p).join()).toMatch(/unknown role "ghost"/);
  });

  it('rejects a field without a Hindi label', () => {
    const p = clone(PACKS[0]);
    p.fields[0].label = { en: 'Serial', hi: '' };
    expect(errors(p).join()).toMatch(/needs English and Hindi labels/);
  });

  it('rejects duplicate ids and unplaced required fields', () => {
    const p = clone(PACKS[0]);
    p.fields.push({ ...p.fields[0] });
    p.steps[0].fields = [];
    const e = errors(p).join();
    expect(e).toMatch(/duplicate field id/);
    expect(e).toMatch(/is not in any step/);
  });

  it('rejects an expression that does not parse', () => {
    const p = clone(PACKS[0]);
    p.rules[0].assert = 'voltage >= ';
    expect(errors(p).join()).toMatch(/cannot parse/);
  });

  it('rejects a QR key mapped to a field the evidence does not read', () => {
    const p = clone(PACKS.find((x) => x.id === 'rooftop-solar-survey')!);
    const bill = p.evidence.find((e) => e.qr_keys)!;
    bill.qr_keys = { LOAD_KW: 'roof_type' };
    expect(errors(p).join()).toMatch(/QR key "LOAD_KW"/);
  });
});
