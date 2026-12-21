// Site identity and per-page head tags. One place for the canonical origin and the share image.
export const SITE = 'https://saakshi-witness.higgsfield.app';
export const BRAND = 'Saakshi';
export const OG_IMAGE = `${SITE}/og.png`;
export const THEME_COLOR = '#17795e';

type Robots = 'index, follow, max-image-preview:large' | 'noindex, nofollow';

export function pageHead(o: { title: string; description: string; path: string; robots?: Robots }) {
  const url = o.path === '/' ? SITE : SITE + o.path;
  return {
    meta: [
      { title: o.title },
      { name: 'description', content: o.description },
      { name: 'robots', content: o.robots ?? 'index, follow, max-image-preview:large' },
      { property: 'og:title', content: o.title },
      { property: 'og:description', content: o.description },
      { property: 'og:url', content: url },
      { name: 'twitter:title', content: o.title },
      { name: 'twitter:description', content: o.description },
    ],
    links: [{ rel: 'canonical', href: url }],
  };
}
