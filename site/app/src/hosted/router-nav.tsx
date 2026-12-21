// Screens navigate through useNav() and <Go>. On the hosted site that context is backed by the
// file router, so every screen keeps one code path for both builds.
import { useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavContext, type Nav } from '../ui/nav';

export function RouterNav({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  const nav = useMemo<Nav>(
    () => ({
      path: pathname + (searchStr ?? ''),
      go: (to: string) => { void router.navigate({ href: to }); },
      href: (to: string) => to,
    }),
    [pathname, searchStr, router],
  );
  return <NavContext.Provider value={nav}>{children}</NavContext.Provider>;
}

/** The raw query string as URLSearchParams, stable while it does not change. */
export function useQuery(): URLSearchParams {
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  return useMemo(() => new URLSearchParams(searchStr ?? ''), [searchStr]);
}

/**
 * Interactive screens read the browser (storage, speech, camera) as they render, so they mount
 * after hydration. The server sends a real heading and a sentence in their place.
 */
export function AfterMount({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <>{mounted ? children : fallback}</>;
}

export function ScreenShell({ title, lede }: { title: string; lede: string }) {
  return (
    <div className="sk-page">
      <h1 className="sk-h1">{title}</h1>
      <p className="sk-lede">{lede}</p>
      <div className="sk-empty" aria-live="polite">Loading</div>
    </div>
  );
}
