import { createFileRoute } from '@tanstack/react-router'

// Public pages only. A visit or a dossier belongs to one browser and is never listed.
const ROUTES = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },
  { path: '/demo', priority: '0.9', changefreq: 'monthly' },
  { path: '/results', priority: '0.9', changefreq: 'monthly' },
  { path: '/copilot', priority: '0.7', changefreq: 'monthly' },
  { path: '/studio', priority: '0.6', changefreq: 'monthly' },
  { path: '/review', priority: '0.5', changefreq: 'monthly' },
]

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin
        const today = new Date().toISOString().split('T')[0]
        const urls = ROUTES.map(
          (r) =>
            `  <url>\n    <loc>${origin}${r.path === '/' ? '' : r.path}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`,
        ).join('\n')
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
        return new Response(xml, {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
