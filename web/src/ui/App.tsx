// Standalone shell: hash routing (works from any static host or a file), device storage.
import { useEffect, useMemo, useState } from 'react';
import { BackendContext, type Backend } from './backend';
import { SiteTop } from './components/SiteTop';
import { NavContext, type Nav } from './nav';
import { CopilotSession } from './screens/CopilotSession';
import { CopilotStart } from './screens/CopilotStart';
import { DemoPlayer } from './screens/DemoPlayer';
import { DossierScreen } from './screens/Dossier';
import { Landing } from './screens/Landing';
import { NotFound } from './screens/NotFound';
import { Results } from './screens/Results';
import { Review } from './screens/Review';
import { Studio } from './screens/Studio';

const readHash = () => (typeof location === 'undefined' ? '/' : decodeURI(location.hash.replace(/^#/, '')) || '/');

function useHashNav(): Nav {
  const [path, setPath] = useState(readHash);
  useEffect(() => {
    const f = () => { setPath(readHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return useMemo(() => ({ path, go: (to: string) => { location.hash = to; }, href: (to: string) => '#' + to }), [path]);
}

export function Screen({ path }: { path: string }) {
  const [p, q] = path.split('?');
  const query = new URLSearchParams(q ?? '');
  const seg = p.split('/').filter(Boolean).map(decodeURIComponent);
  switch (seg[0]) {
    case undefined: return <Landing />;
    case 'copilot': return seg[1] ? <CopilotSession key={seg[1]} id={seg[1]} /> : <CopilotStart query={query} />;
    case 'demo': return <DemoPlayer scriptId={seg[1]} />;
    case 'review': return <Review query={query} />;
    case 'dossier': return seg[1] ? <DossierScreen key={seg[1]} id={seg[1]} /> : <NotFound />;
    case 'studio': return <Studio />;
    case 'results': return <Results />;
    default: return <NotFound />;
  }
}

export function App({ backend }: { backend: Backend }) {
  const nav = useHashNav();
  return (
    <BackendContext.Provider value={backend}>
      <NavContext.Provider value={nav}>
        <div className="sk-app">
          <SiteTop />
          <main id="main"><Screen path={nav.path} /></main>
        </div>
      </NavContext.Provider>
    </BackendContext.Provider>
  );
}
