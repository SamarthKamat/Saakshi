// Navigation without a router dependency: the standalone build uses the URL hash, the hosted
// site plugs in its own router. Screens only call useNav() and <Go>.
import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from 'react';

export interface Nav {
  path: string;
  go(to: string): void;
  href(to: string): string;
}

export const NavContext = createContext<Nav>({ path: '/', go: () => {}, href: (t) => t });
export const useNav = () => useContext(NavContext);

export function Go({ to, children, ...rest }: { to: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const nav = useNav();
  return (
    <a
      {...rest}
      href={nav.href(to)}
      onClick={(e) => {
        rest.onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        nav.go(to);
      }}
    >
      {children}
    </a>
  );
}
