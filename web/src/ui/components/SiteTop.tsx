// The top bar shared by every screen.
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
      <div className="sk-top-end"><span className="sk-live-dot" aria-hidden="true" />{note ?? 'Synthetic demo data · photos read on this device'}</div>
    </header>
  );
}
