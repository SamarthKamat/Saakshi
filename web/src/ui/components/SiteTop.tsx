// The top bar shared by every screen.
import { Sparkle } from '@phosphor-icons/react';
import { claudeModelName, useClaude } from '../claude';
import { Go, useNav } from '../nav';
import { Mark } from './parts';

export const NAV_LINKS: { to: string; label: string; match: string }[] = [
  { to: '/demo', label: 'Stress test', match: '/demo' },
  { to: '/copilot', label: 'Copilot', match: '/copilot' },
  { to: '/review', label: 'Review', match: '/review' },
  { to: '/studio', label: 'Studio', match: '/studio' },
  { to: '/results', label: 'Results', match: '/results' },
];

export function SiteTop({ note }: { note?: string }) {
  const { path } = useNav();
  const p = path.split('?')[0];
  return (
    <header className="sk-top">
      <Go to="/" className="sk-brand" aria-label="Saakshi home">
        <Mark />
        <span>Saakshi <small lang="hi">साक्षी</small></span>
      </Go>
      <nav className="sk-nav" aria-label="Main">
        {NAV_LINKS.map((l) => (
          <Go key={l.to} to={l.to} aria-current={p === l.match || p.startsWith(l.match + '/') || (l.match === '/review' && p.startsWith('/dossier')) ? 'page' : undefined}>{l.label}</Go>
        ))}
      </nav>
      <div className="sk-top-end">
        <span className="sk-live-dot" aria-hidden="true" />{note ?? 'Synthetic demo data'}
        <ClaudeChip />
      </div>
    </header>
  );
}

function ClaudeChip() {
  const c = useClaude();
  if (c.state === 'off') return <span className="sk-top-sep">photos read on this device</span>;
  const text = {
    ready: `${claudeModelName(c.model)} connected`,
    waking: 'Waking Claude…',
    no_key: 'Claude: API key not set',
    down: 'Claude unavailable',
  }[c.state];
  return (
    <span className="sk-claude-chip" data-state={c.state} title={c.state === 'ready' ? 'Claude reads what the device cannot, and answers review questions. It never records a fact on its own.' : undefined}>
      <Sparkle size={13} weight="fill" aria-hidden="true" />{text}
    </span>
  );
}
