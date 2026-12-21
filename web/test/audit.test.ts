import { describe, expect, it } from 'vitest';
import { GENESIS, appendAudit, canonical, verifyAudit, type AuditEntry } from '../src/engine/audit';
import { auditFor } from '../src/engine/dossier';
import { SMART_METER_DEMO } from '../src/demo/scripts';
import { playScript } from '../src/demo/runner';
import { nodePhoto, pack } from './helpers';

describe('audit chain', () => {
  it('serialises objects the same way whatever the key order', () => {
    expect(canonical({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(canonical({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
  });

  it('chains every event of a site visit and verifies', async () => {
    const pk = pack('smart-meter-install');
    const p = await playScript(pk, SMART_METER_DEMO, nodePhoto(pk), 8);
    const chain = auditFor(p.events);
    expect(chain).toHaveLength(p.events.length);
    expect(chain[0].prev).toBe(GENESIS);
    expect(verifyAudit(chain)).toMatchObject({ valid: true, head: chain[chain.length - 1].hash });
  }, 30_000);

  it('detects an edited, removed or reordered entry', () => {
    const chain: AuditEntry[] = [];
    for (let i = 0; i < 5; i++) appendAudit(chain, { t: 'utterance', at: 1000 + i, text: `turn ${i}` } as never);
    expect(verifyAudit(chain).valid).toBe(true);

    const edited = structuredClone(chain);
    edited[2].c = edited[2].c.replace('turn 2', 'turn 9');
    expect(verifyAudit(edited)).toMatchObject({ valid: false, brokenAt: 3 }); // seq is 1-based

    const removed = [...chain.slice(0, 2), ...chain.slice(3)];
    expect(verifyAudit(removed).valid).toBe(false);

    const swapped = [chain[0], chain[2], chain[1], chain[3], chain[4]];
    expect(verifyAudit(swapped).valid).toBe(false);
  });

  it('leaves photo thumbnails out of the hash', () => {
    expect(canonical({ id: 'ev1', thumb: 'data:image/jpeg;base64,AAAA' })).toBe(canonical({ id: 'ev1', thumb: 'data:image/jpeg;base64,BBBB' }));
  });
});
