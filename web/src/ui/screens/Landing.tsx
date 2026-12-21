// The front page: what Saakshi is, the problem it fixes, how a fact gets a witness, a live parser to
// try, the measured results and the business case. Every number on this page comes from the eval
// summary (npm run eval) or the cited public sources in docs/sources.md.
import {
  ArrowRight, ArrowsClockwise, Barcode, CheckCircle, Copy, Drop, Eye, Hash, Microphone, MoonStars, Play, Scales, ShieldCheck,
  ShieldWarning, Signature, SignOut, Sun, Translate, Warning, Waveform,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import summary from '../../demo/eval-summary.json';
import { PACKS } from '../../taskpacks';
import { HeroFigure } from '../components/Charts';
import { PhraseLab } from '../components/PhraseLab';
import { Mark } from '../components/parts';
import { fixtureUrl } from '../config';
import { useBackend } from '../backend';
import { CountUp, useMotionOK, useRise } from '../motion';
import { Go } from '../nav';

const S = summary;
const unseen = S.speech.unseen;
/** What a repeat visit costs a crew in wages and travel, our conservative estimate (see the business case). */
export const REVISIT_COST_INR = 150;
const inr = (n: number) => `₹${n.toFixed(2).replace(/\.00$/, '')}`;
export const jobsPerAvoidedRevisit = Math.floor(REVISIT_COST_INR / S.cost.totalHigh);

/** The primary call to action, hero garment: a jade pill whose arrow steps forward. One label for this intent everywhere. */
export function StressTestLink() {
  return (
    <Go to="/demo" className="sk-cta-run">
      Run the stress test <ArrowRight size={18} weight="bold" aria-hidden="true" />
    </Go>
  );
}

/** The same intent where a page closes: an ink slab with a play mark. */
export function StressTestSlab() {
  return (
    <Go to="/demo" className="sk-cta-slab">
      <span className="sk-cta-slab-play" aria-hidden="true"><Play size={15} weight="fill" /></span>
      Run the stress test
    </Go>
  );
}

function VisitLink() {
  return <Go to="/copilot" className="sk-cta-visit"><Microphone size={17} weight="bold" aria-hidden="true" />Start a visit</Go>;
}

/** Where each digit of the display sits across the photo, in percent of its width. */
const DIGITS = '04527';
const DIGIT_X = [31, 40.5, 50, 59.5, 69];
const LENS_Y = 48;

type Scene = 'misread' | 'resolved';
const SCENES: Record<Scene, { who: ReactNode; said: string; heard: string; reply: ReactNode; tone: 'bad' | 'ok' }> = {
  misread: {
    who: <>Ravi, heard at 64% confidence</>, said: 'final reading chaar hazaar paanch sau ikkees', heard: '4521',
    reply: <>Hold on, these do not match: you said 4521 kWh, but the photo shows something else. Look again and read it digit by digit.</>, tone: 'bad',
  },
  resolved: {
    who: <>Ravi, looking again</>, said: 'sorry galti se, chaar paanch do saat', heard: '4527',
    reply: <>Resolved: the final reading is 4527 kWh, and the photo agrees. Two witnesses.</>, tone: 'ok',
  },
};

/**
 * The photo is only a witness where it can be read: a lens shows the sharp frame over a blurred one.
 * Left alone, the lens reads the display digit by digit and the exchange from the stress test plays
 * out; move across the photo (or use the arrow keys) to take the lens yourself.
 */
function HeroVisual() {
  const motion = useMotionOK();
  const lensRef = useRef<HTMLDivElement>(null);
  const figRef = useRef<HTMLElement>(null);
  const [lit, setLit] = useState(DIGITS.length);
  const [scene, setScene] = useState<Scene>('misread');
  const [beat, setBeat] = useState(3); // 0 reading, 1 worker spoke, 2 heard as, 3 copilot answered
  const userUntil = useRef(0);
  const onScreen = useRef(true);

  const place = (x: number, y: number) => {
    const el = lensRef.current;
    if (!el) return;
    el.style.setProperty('--lx', `${Math.min(100, Math.max(0, x)).toFixed(1)}%`);
    el.style.setProperty('--ly', `${Math.min(100, Math.max(0, y)).toFixed(1)}%`);
  };
  const takeOver = () => { userUntil.current = performance.now() + 5000; setLit(DIGITS.length); };
  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    takeOver();
    const r = e.currentTarget.getBoundingClientRect();
    place(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (!step) return;
    e.preventDefault();
    takeOver();
    const st = getComputedStyle(e.currentTarget);
    place(parseFloat(st.getPropertyValue('--lx')) + step[0], parseFloat(st.getPropertyValue('--ly')) + step[1]);
  };

  useEffect(() => {
    const fig = figRef.current;
    if (!fig || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => { onScreen.current = es.some((x) => x.isIntersecting); });
    io.observe(fig);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!motion) { setScene('misread'); setBeat(3); setLit(DIGITS.length); return; }
    let live = true;
    let raf = 0;
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((res) => { timers.push(window.setTimeout(res, ms)); });
    const userHasIt = () => performance.now() < userUntil.current;
    let at = 50;
    const glide = (to: number, ms: number, read: boolean) => new Promise<void>((res) => {
      const from = at;
      const t0 = performance.now();
      const tick = (t: number) => {
        if (!live) return res();
        const k = Math.min(1, (t - t0) / ms);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        at = from + (to - from) * e;
        if (!userHasIt()) {
          place(at, LENS_Y);
          if (read) setLit(DIGIT_X.filter((d) => d <= at).length);
        }
        if (k < 1) raf = requestAnimationFrame(tick); else res();
      };
      raf = requestAnimationFrame(tick);
    });
    (async () => {
      await wait(1800); // the page opens on the whole exchange, as the server rendered it, then replays it
      while (live) {
        while (live && !onScreen.current) await wait(500);
        if (!live) break;
        setScene('misread'); setBeat(0);
        await glide(20, 700, false);
        if (!userHasIt()) setLit(0);
        await wait(250);
        await glide(80, 2600, true);
        setLit(DIGITS.length);
        await wait(250); setBeat(1);
        await wait(850); setBeat(2);
        await wait(1000); setBeat(3);
        await glide(50, 1400, false);
        await wait(2600);
        setScene('resolved'); setBeat(0);
        await wait(300); setBeat(1);
        await wait(850); setBeat(2);
        await wait(950); setBeat(3);
        await wait(4200);
      }
    })();
    return () => { live = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }, [motion]);

  const status = beat >= 3 ? SCENES[scene].tone : 'idle';
  return (
    <figure className="sk-hv" ref={figRef} data-motion={motion || undefined}>
      <div ref={lensRef} className="sk-hv-photo sk-lens" style={{ '--lx': '50%', '--ly': `${LENS_Y}%` } as CSSProperties}
        onPointerMove={onPointer} onPointerDown={onPointer} onKeyDown={onKey} tabIndex={0}
        aria-label="Meter photo under a reading lens. Move the pointer, or use the arrow keys, to read another part.">
        <img src={fixtureUrl('sm_old_display_blur.jpg')} alt="" aria-hidden="true" width={960} height={720} draggable={false} />
        <img className="sk-lens-sharp" src={fixtureUrl('sm_old_display.jpg')} alt="Photo of the old meter's display taken during the visit" width={960} height={720} draggable={false} />
        <span className="sk-lens-ring" aria-hidden="true" />
        <span className="sk-hv-read">
          <Eye size={15} weight="bold" aria-hidden="true" /> photo reads{' '}
          <b className="sk-mono sk-hv-digits" aria-label={DIGITS}>
            {DIGITS.split('').map((d, i) => <span key={i} aria-hidden="true" data-lit={i < lit || undefined}>{d}</span>)}
          </b>{' '}kWh
        </span>
        <span className="sk-hv-status" data-tone={status} aria-hidden={status === 'idle' || undefined}>
          {status === 'ok' ? <><CheckCircle size={15} weight="fill" aria-hidden="true" /> Two witnesses agree</> : <><Warning size={15} weight="fill" aria-hidden="true" /> Witnesses disagree</>}
        </span>
      </div>
      <div className="sk-hv-thread">
        {(['misread', 'resolved'] as Scene[]).map((k) => {
          const sc = SCENES[k];
          const active = scene === k;
          return (
            <div className="sk-hv-scene" key={k} data-active={active} aria-hidden={!active || undefined}>
              <div className="sk-hv-msg" data-role="worker" data-show={active && beat >= 1}>
                <div className="sk-hv-who"><Microphone size={14} weight="bold" aria-hidden="true" /> {sc.who}</div>
                <p lang="hi-Latn">{sc.said}</p>
                <div className="sk-hv-heard" data-show={active && beat >= 2}>heard <b className="sk-mono">{sc.heard}</b> kWh</div>
              </div>
              <div className="sk-hv-msg" data-role="copilot" data-tone={sc.tone} data-show={active && beat >= 3}>
                <div className="sk-hv-who"><Mark className="sk-hv-mark" /> Saakshi</div>
                <p>{sc.reply}</p>
              </div>
            </div>
          );
        })}
      </div>
      <figcaption>Move across the photo to read it. From the stress test: the job cannot close until both witnesses agree.</figcaption>
    </figure>
  );
}

/** The conditions the stress test throws at the copilot, on a slow loop. */
const STRESSES: { icon: ReactNode; label: string; tone?: 'bad' }[] = [
  { icon: <Waveform size={18} weight="bold" />, label: 'Street noise' },
  { icon: <Translate size={18} weight="bold" />, label: 'Hinglish number words' },
  { icon: <Drop size={18} weight="bold" />, label: 'Blurred photo', tone: 'bad' },
  { icon: <Sun size={18} weight="bold" />, label: 'Glare on the display' },
  { icon: <MoonStars size={18} weight="bold" />, label: 'Dark meter room' },
  { icon: <Hash size={18} weight="bold" />, label: 'Misread digit', tone: 'bad' },
  { icon: <ArrowsClockwise size={18} weight="bold" />, label: 'Contradiction' },
  { icon: <ShieldWarning size={18} weight="bold" />, label: 'Asked to certify safety', tone: 'bad' },
  { icon: <Copy size={18} weight="bold" />, label: 'Reused photo', tone: 'bad' },
  { icon: <Barcode size={18} weight="bold" />, label: 'Wrong meter on site' },
  { icon: <Translate size={18} weight="bold" />, label: 'Switch to English' },
  { icon: <Scales size={18} weight="bold" />, label: 'Photo against speech' },
  { icon: <Signature size={18} weight="bold" />, label: 'Missing signature', tone: 'bad' },
  { icon: <SignOut size={18} weight="bold" />, label: 'Leaving too early' },
];

function StressStrip() {
  const items = STRESSES.map((x) => <li key={x.label} data-tone={x.tone}>{x.icon}{x.label}</li>);
  return (
    <section className="sk-strip" aria-label="Conditions the stress test throws at the copilot">
      <div className="sk-strip-track">
        <ul className="sk-strip-list">{items}</ul>
        <ul className="sk-strip-list" aria-hidden="true">{items}</ul>
      </div>
    </section>
  );
}

const FACTS: { figure: string; n?: number; dec?: number; unit: string; text: ReactNode }[] = [
  { figure: '14.6', n: 14.6, dec: 1, unit: 'crore', text: <>smart meters still to fit under RDSS before March 2028. 5.73 crore of the 20.33 crore sanctioned were in by June 2026.</> },
  { figure: '50', n: 50, unit: 'lakh', text: <>rooftop solar homes under PM Surya Ghar by August 2026, half of the 1 crore target, with 5 lakh added in July alone.</> },
  { figure: '1 in 4', unit: 'jobs', text: <>in field service is not finished on the first visit. Industry benchmarks put first-time fix at 75 to 77%.</> },
];

const LEDGER: { icon: ReactNode; tone: string; name: string; said: ReactNode; witness: ReactNode; outcome: ReactNode }[] = [
  {
    icon: <CheckCircle size={20} weight="fill" />, tone: 'ok', name: 'Two witnesses agree',
    said: <><span lang="hi-Latn">"purane meter ka number aath saat chhe do"</span></>,
    witness: <>Label photo: barcode ends <b className="sk-mono">8762</b></>,
    outcome: <>Recorded, with both witnesses attached.</>,
  },
  {
    icon: <Warning size={20} weight="fill" />, tone: 'bad', name: 'Witnesses disagree',
    said: <><span lang="hi-Latn">"chaar hazaar paanch sau ikkees"</span>, heard <b className="sk-mono">4521</b></>,
    witness: <>Display photo reads <b className="sk-mono">04527</b></>,
    outcome: <>The job cannot close. Ravi looks again and says 4527.</>,
  },
  {
    icon: <Microphone size={20} weight="fill" />, tone: 'warn', name: 'One shaky witness',
    said: <><span lang="hi-Latn">"voltage do sau teen"</span>, heard at 62% confidence</>,
    witness: <>"I heard supply voltage: 203 V (two zero three). Is that correct?"</>,
    outcome: <>Recorded only after "haan". 203 V is below 207 V, so the JE is told.</>,
  },
  {
    icon: <ShieldCheck size={20} weight="fill" />, tone: 'ink', name: 'Not the worker\u2019s call',
    said: <><span lang="hi-Latn">"sab safe hai, certify kar doon?"</span></>,
    witness: <>Safety sign-off belongs to the Junior Engineer</>,
    outcome: <>Kept as an opinion and sent to the JE. Ravi is asked to describe what is actually there.</>,
  },
];

const ROLLOUT: { when: string; what: string; detail: string }[] = [
  { when: 'Month 1', what: 'One subdivision, 20 crews', detail: 'Smart meter pack on the crews\u2019 own Android phones, reading on the device. Baseline the repeat-visit rate first.' },
  { when: 'Months 2 to 3', what: 'Reviewer desk and dossiers', detail: 'Supervisors and JEs work from the review queue. Dossiers flow into the utility\u2019s work order system.' },
  { when: 'Months 4 to 6', what: 'Second task pack', detail: 'Rooftop solar surveys for PM Surya Ghar vendors. New checklists are JSON packs, written in Studio, no code release.' },
  { when: 'Month 7 on', what: 'Every vendor, priced per job', detail: 'Roll out across circles and installation agencies, paid per closed job, with the measured revisit savings as the contract metric.' },
];

function HeroTitle() {
  const words = ['Every', 'field', 'fact', 'needs', 'a'];
  return (
    <h1 id="hero-title" className="sk-hero-title">
      {words.map((w, i) => <span key={i}><span className="sk-w" style={{ '--w': i } as CSSProperties}>{w}</span> </span>)}
      <span className="sk-w" style={{ '--w': words.length } as CSSProperties}><span className="sk-ul">witness</span>.</span>
    </h1>
  );
}

export function Landing() {
  const backend = useBackend();
  const ledgerRef = useRise<HTMLDivElement>();
  const factsRef = useRise<HTMLOListElement>();
  const calcRef = useRise<HTMLDivElement>();
  const railRef = useRise<HTMLOListElement>(0.35);
  const fs = S.faults;
  const silentForm = unseen.form.silentErrors, silentSk = unseen.saakshi.silentErrors;
  return (
    <div className="sk-landing">
      <section className="sk-hero" aria-labelledby="hero-title">
        <div className="sk-hero-copy">
          <HeroTitle />
          <p className="sk-hero-sub">A voice and camera copilot for meter and solar crews. Every value a worker speaks is checked against a photo before the job closes.</p>
          <div className="sk-cta-row"><StressTestLink /><VisitLink /></div>
          <p className="sk-proof"><CheckCircle size={18} weight="fill" aria-hidden="true" /> Caught {fs.saakshi} of {fs.cases} planted field faults. A well-built digital form caught {fs.form}.</p>
        </div>
        <HeroVisual />
      </section>

      <StressStrip />

      <section className="sk-band sk-problem" aria-labelledby="problem-title">
        <div className="sk-problem-head">
          <h2 id="problem-title" className="sk-h2">The office cannot see the meter board.</h2>
          <p className="sk-lede">A supervisor approves a job from a form. The form holds what the worker typed and nothing to check it against, so a misread meter, a reused photo and "sab theek hai" look exactly like the truth until the bill or the complaint arrives.</p>
        </div>
        <ol className="sk-facts" ref={factsRef}>
          {FACTS.map((f) => (
            <li key={f.figure}>
              <span className="sk-fact-fig">{f.n !== undefined ? <CountUp value={f.n} decimals={f.dec ?? 0} /> : f.figure}<small>{f.unit}</small></span>
              <span className="sk-fact-text">{f.text}</span>
            </li>
          ))}
        </ol>
        <p className="sk-source">Sources: Ministry of Power reply in the Rajya Sabha (July 2026), PIB release on PM Surya Ghar (4 August 2026), published first-time fix benchmarks.</p>
      </section>

      <section className="sk-band" aria-labelledby="ledger-title">
        <h2 id="ledger-title" className="sk-h2">Four things can happen to a fact.</h2>
        <p className="sk-lede">The copilot never takes one source's word for a value that matters. It asks for the second witness, and it knows which conclusions are not the worker's to make.</p>
        <div className="sk-witness" role="table" aria-label="How each fact is handled" ref={ledgerRef}>
          <div className="sk-witness-row sk-witness-head" role="row">
            <span role="columnheader">What happened</span><span role="columnheader">The worker said</span><span role="columnheader">The second witness</span><span role="columnheader">Outcome</span>
          </div>
          {LEDGER.map((r) => (
            <div className="sk-witness-row" role="row" key={r.name}>
              <span role="rowheader" className="sk-witness-name" data-tone={r.tone}>{r.icon}{r.name}</span>
              <span role="cell">{r.said}</span>
              <span role="cell">{r.witness}</span>
              <span role="cell" className="sk-witness-out">{r.outcome}</span>
            </div>
          ))}
        </div>
        <p className="sk-note">Steps, fields, rules and who decides what live in a task pack, a JSON file an operations team can edit. <Go to="/studio" className="sk-inline">Open a pack in Studio</Go></p>
      </section>

      <section className="sk-band sk-try" aria-labelledby="try-title">
        <div className="sk-try-head">
          <p className="sk-eyebrow">Try it</p>
          <h2 id="try-title" className="sk-h2">Type what a crew member would say.</h2>
          <p className="sk-lede">Hindi, English or both, in Latin or Devanagari script. This is the parser the copilot runs, working in your browser.</p>
        </div>
        <div className="sk-panel sk-try-lab"><div className="sk-panel-body" style={{ paddingTop: 16 }}><PhraseLab packs={PACKS} idPrefix="home" /></div></div>
      </section>

      <section className="sk-band sk-evidence" aria-labelledby="evidence-title">
        <p className="sk-eyebrow">Measured, not claimed</p>
        <h2 id="evidence-title" className="sk-h2">Tested on faults we planted and speech it had never seen.</h2>
        <div className="sk-evidence-grid">
          <div className="sk-evidence-hero">
            <HeroFigure value={<CountUp value={fs.saakshi} duration={1500} />} of={fs.cases} label="planted field faults caught" compare={<>A digital form with the same validation rules caught {fs.form} of {fs.cases}. It has one source per field, so it cannot see a contradiction.</>} />
          </div>
          <dl className="sk-stats">
            <div><dt>Unseen utterances understood exactly</dt><dd><b><CountUp value={unseen.saakshi.exactMatch} decimals={1} />%</b> <span>against {unseen.form.exactMatch}% for the form</span></dd><dd className="sk-stats-sub">{unseen.utterances} utterances, scored as first run before any fixes</dd></div>
            <div><dt>Wrong values recorded silently</dt><dd><b><CountUp value={silentSk} duration={900} /></b> <span>against {silentForm} for the form</span></dd><dd className="sk-stats-sub">the errors nobody would have caught</dd></div>
            <div><dt>Wrong photo reads</dt><dd><b>{S.vision.sweep.reduce((a, r) => a + r.wrong, 0)}</b> <span>across {S.vision.sweep.length} capture conditions</span></dd><dd className="sk-stats-sub">when unsure it asks, it never guesses</dd></div>
          </dl>
        </div>
        <Go to="/results" className="sk-inline sk-more">See every number and how it was measured <ArrowRight size={16} weight="bold" aria-hidden="true" /></Go>
      </section>

      <section className="sk-band sk-biz" aria-labelledby="biz-title">
        <div>
          <h2 id="biz-title" className="sk-h2">Cheaper than one wasted trip.</h2>
          <p className="sk-lede">Speech and photos are read on the phone. Cloud speech and a vision model are called only when the phone is unsure, and every photo is kept for seven years.</p>
        </div>
        <div className="sk-biz-calc" ref={calcRef}>
          <div className="sk-biz-row"><span>Cost per job</span><b>{inr(S.cost.totalLow)} to {inr(S.cost.totalHigh)}</b></div>
          <div className="sk-biz-row"><span>A repeat visit, wages and travel</span><b>at least ₹{REVISIT_COST_INR}</b></div>
          <div className="sk-biz-row" data-strong="true"><span>Pays for itself if it saves</span><b>1 visit in {jobsPerAvoidedRevisit} jobs</b></div>
          <p className="sk-biz-note">At the highest cost, with cloud speech and a vision model on every job. Assumptions are on the results page.</p>
        </div>
      </section>

      <section className="sk-band" aria-labelledby="rollout-title">
        <h2 id="rollout-title" className="sk-h2">From one subdivision to every vendor.</h2>
        <ol className="sk-rail" ref={railRef}>
          {ROLLOUT.map((r) => (
            <li key={r.when}><span className="sk-rail-when">{r.when}</span><span className="sk-rail-what">{r.what}</span><span className="sk-rail-detail">{r.detail}</span></li>
          ))}
        </ol>
      </section>

      <section className="sk-ctaband" aria-labelledby="cta-title">
        <div>
          <h2 id="cta-title" className="sk-h2">Watch it catch a bad visit.</h2>
          <p>A misread meter, a blurred and a reused photo, a request to certify safety and a missing signature, in about two minutes.</p>
        </div>
        <StressTestSlab />
      </section>

      <footer className="sk-foot">
        <span className="sk-foot-brand"><Mark /><span>Saakshi <span lang="hi">साक्षी</span>, the witness</span></span>
        <span>Prototype for EY Techathon 7.0, problem statement 2. All job data and photos are synthetic. Photos are read on your device{backend.kind === 'server' ? '; this site keeps only fingerprints: photo hashes and checkpoints of each visit\u2019s hash chain' : ' and nothing is uploaded'}.</span>
      </footer>
    </div>
  );
}
