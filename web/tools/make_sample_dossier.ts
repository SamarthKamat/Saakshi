// The sample dossier in docs/sample-dossier. Run from web/:
//   npx tsx tools/make_sample_dossier.ts            re-render the HTML from the published JSON and event log
//   npx tsx tools/make_sample_dossier.ts --replay   play the stress-test visit again and rewrite all three files
// The on-device reader's measured latency is part of each vision event, so a replay gives new hashes;
// the documents quote the published ones. Thumbnails are previews only: never in the JSON or any hash.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { playScript, type PhotoFn } from '../src/demo/runner';
import { SMART_METER_DEMO } from '../src/demo/scripts';
import { auditFor, buildDossier, renderDossierHTML, type Dossier } from '../src/engine/dossier';
import { verifyAudit } from '../src/engine/audit';
import { FIXTURES, nodePhoto, pack } from '../test/helpers';

const replay = process.argv.includes('--replay');
const OUT = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../../docs/sample-dossier/', import.meta.url).pathname;

/** Box-downsampled JPEG preview, as a data URL. */
function thumb(file: string, width = 360): string {
  const src = jpeg.decode(readFileSync(FIXTURES + file), { useTArray: true });
  const k = Math.max(1, Math.floor(src.width / width));
  const w = Math.floor(src.width / k), h = Math.floor(src.height / k);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      const i = ((y * k + dy) * src.width + (x * k + dx)) * 4;
      r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2];
    }
    const o = (y * w + x) * 4, n = k * k;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
  }
  const enc = jpeg.encode({ data: out, width: w, height: h }, 72);
  return 'data:image/jpeg;base64,' + Buffer.from(enc.data).toString('base64');
}

if (replay) {
  const pk = pack(SMART_METER_DEMO.packId);
  const base = nodePhoto(pk);
  const withThumb: PhotoFn = async (name, req) => ({ ...(await base(name, req)), thumb: thumb(name) });
  const p = await playScript(pk, SMART_METER_DEMO, withThumb);
  const audit = auditFor(p.events);
  const d = buildDossier(pk, p.state, p.events, { lang: 'en', audit, now: p.clock });
  writeFileSync(`${OUT}/${d.job.sessionId}.dossier.json`, JSON.stringify(d, null, 2));
  writeFileSync(`${OUT}/${d.job.sessionId}.dossier.html`, renderDossierHTML(buildDossier(pk, p.state, p.events, { lang: 'en', audit, now: p.clock, includeThumbs: true })));
  writeFileSync(`${OUT}/${d.job.sessionId}.events.json`, JSON.stringify(p.events.map((e) => (e.t === 'evidence' ? { ...e, evidence: { ...e.evidence, thumb: undefined } } : e)), null, 2));
  console.log('replayed', d.job.sessionId, d.status, 'events', p.events.length, 'head', d.audit.head.slice(0, 12));
} else {
  const json = readdirSync(OUT).find((f) => f.endsWith('.dossier.json'));
  if (!json) throw new Error('no dossier JSON in ' + OUT);
  const d: Dossier = JSON.parse(readFileSync(`${OUT}/${json}`, 'utf8'));
  if (!verifyAudit(d.audit.entries).valid) throw new Error('the published audit chain does not verify');
  const events: { t: string; evidence?: { id: string; fixture?: string; name?: string } }[] = JSON.parse(readFileSync(`${OUT}/${json.replace('.dossier.json', '.events.json')}`, 'utf8'));
  const fixtureOf = new Map(events.filter((e) => e.t === 'evidence' && e.evidence).map((e) => [e.evidence!.id, e.evidence!.fixture ?? e.evidence!.name ?? '']));
  const withThumbs: Dossier = { ...d, evidence: d.evidence.map((e) => (fixtureOf.get(e.id) ? { ...e, thumb: thumb(fixtureOf.get(e.id)!) } : e)) };
  writeFileSync(`${OUT}/${json.replace('.json', '.html')}`, renderDossierHTML(withThumbs));
  console.log('re-rendered', json.replace('.json', '.html'), 'head', d.audit.head.slice(0, 12));
}
