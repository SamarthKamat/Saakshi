// The live copilot: one worker, one job, every fact with its witnesses.
import { useMemo, useState } from 'react';
import type { EvidenceReq } from '../../engine/types';
import { analyze } from '../../engine/analysis';
import { useBackend } from '../backend';
import { captureEvidence } from '../capture';
import { claudeReady } from '../claude';
import { CaptureSheet } from '../components/CaptureSheet';
import { Composer } from '../components/Composer';
import { CloseJobButton, MobileTabs, SessionMain, SidePanels, useAutosave, useVoice, type ViewPrefs } from '../components/SessionView';
import { Go } from '../nav';
import { fetchBlob } from '../photo';
import { useStoreFor } from '../load';
import { type SessionStore, useSessionState } from '../store';

const now = () => Date.now();

export function CopilotSession({ id }: { id: string }) {
  const backend = useBackend();
  const { store, missing } = useStoreFor(id, backend);
  if (missing) {
    return (
      <div className="sk-page"><div className="sk-panel sk-empty"><strong>{backend.kind === 'server' ? 'This visit is not in this browser' : 'This visit is not on this device'}</strong><Go to="/copilot">Start a new visit</Go></div></div>
    );
  }
  if (!store) return <div className="sk-page"><div className="sk-empty">Opening the visit</div></div>;
  return <LiveSession store={store} />;
}

function LiveSession({ store }: { store: SessionStore }) {
  const backend = useBackend();
  const s = useSessionState(store)!;
  const a = useMemo(() => analyze(store.pack, s), [store.pack, s]);
  const [prefs, setPrefs] = useState<ViewPrefs>({ voice: false, subtitles: true });
  const [tab, setTab] = useState<'talk' | 'ledger'>('talk');
  const [sheet, setSheet] = useState<{ req?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [claudeReading, setClaudeReading] = useState(false);
  const [error, setError] = useState('');
  useAutosave(store, backend);
  useVoice(s, prefs.voice);

  const suggestReq = () => {
    const have = (rid: string) => s.evidence.some((e) => e.reqId === rid && e.status === 'accepted');
    const step = store.pack.steps[s.stepIndex];
    return step?.evidence.find((r) => !have(r)) ?? store.pack.evidence.find((r) => r.required && !have(r.id))?.id;
  };

  const onPick = async (req: EvidenceReq, src: { blob?: Blob; url?: string; name: string; sample?: string }) => {
    setBusy(true);
    setError('');
    try {
      const blob = src.blob ?? (await fetchBlob(src.url!));
      await captureEvidence(store, backend, req, { blob, name: src.name, sample: src.sample }, now, { claude: claudeReady(), onClaude: setClaudeReading });
      setSheet(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sk-page sk-page-session">
      <MobileTabs tab={tab} setTab={setTab} lang={s.lang} alert={a.gate.blockers.length > 0 && s.exitAttempts > 0} />
      <div className="sk-session" data-tab={tab}>
        <SessionMain
          store={store} s={s} a={a} prefs={prefs} setPrefs={setPrefs} now={now}
          barEnd={<CloseJobButton store={store} s={s} now={now} />}
          bottom={<>
            {error ? <p className="sk-notice" role="alert">{error}</p> : null}
            <Composer store={store} s={s} now={now} onPhoto={() => setSheet({ req: suggestReq() })} />
          </>}
        />
        <SidePanels store={store} s={s} a={a} />
      </div>
      {sheet ? <CaptureSheet pack={store.pack} s={s} initialReq={sheet.req} busy={busy} busyText={claudeReading ? (s.lang === 'hi' ? 'Claude फोटो पढ़ रहा है…' : 'Claude is reading the photo…') : undefined} onClose={() => setSheet(null)} onPick={onPick} /> : null}
    </div>
  );
}
