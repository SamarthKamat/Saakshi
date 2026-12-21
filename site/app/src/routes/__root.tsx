import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportHiggsfieldError } from "../lib/higgsfield-error-reporting";
// Page metadata (title, description, share image) committed into the repo and read at BUILD time.
import appMetaJson from "../app-meta.json";
import { BRAND, OG_IMAGE, SITE, THEME_COLOR } from "../site";
import { BackendContext } from "../ui/backend";
import { SiteTop } from "../ui/components/SiteTop";
import { hostedBackend } from "../hosted/hosted-backend";
import { RouterNav } from "../hosted/router-nav";
import { NotFound } from "../ui/screens/NotFound";

declare const __HF_DESIGN_INSPECTOR__: boolean;

type AppMeta = {
  og_title?: string | null;
  og_description?: string | null;
  og_image_url?: string | null;
  favicon_url?: string | null;
  og_video_url?: string | null;
};

const appMeta = appMetaJson as AppMeta;
const DEFAULT_TITLE = "Saakshi, a field copilot where every fact needs a witness";
const DEFAULT_DESCRIPTION =
  "Saakshi is a voice and camera copilot for meter and solar crews in India. Every value a worker speaks is checked against a photo before the job closes.";

const absolute = (u: string | null | undefined) => (!u ? null : u.startsWith("/") ? SITE + u : u);

function buildHead(meta: AppMeta) {
  const title = meta.og_title ?? DEFAULT_TITLE;
  const description = meta.og_description ?? DEFAULT_DESCRIPTION;
  const ogImage = absolute(meta.og_image_url) ?? OG_IMAGE;
  const ogVideo = absolute(meta.og_video_url);
  return {
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title },
      { name: "description", content: description },
      { name: "author", content: BRAND },
      { name: "theme-color", content: THEME_COLOR },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:site_name", content: BRAND },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "en_IN" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: SITE },
      { property: "og:image", content: ogImage },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Saakshi: a spoken meter reading checked against a photo of the meter" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: ogImage },
      ...(ogVideo ? [{ property: "og:video", content: ogVideo }] : []),
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  };
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportHiggsfieldError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="sk-page">
      <div className="sk-panel sk-empty">
        <strong>This page did not load</strong>
        Something went wrong while drawing it. Your visits are kept in this browser, so nothing is lost.
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 12 }}>
          <button
            type="button"
            className="sk-tool"
            onClick={() => {
              void router.invalidate();
              reset();
            }}
          >
            Try again
          </button>
          <a className="sk-tool" href="/">Back to the start</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => buildHead(appMeta),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <a className="sk-skip" href="#main">Skip to content</a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    if (!__HF_DESIGN_INSPECTOR__) {
      return;
    }

    void import("../module/design-inspector/runtime")
      .then(({ installHiggsfieldDesignInspector }) => {
        installHiggsfieldDesignInspector();
      })
      .catch((error) => {
        reportHiggsfieldError(
          error instanceof Error ? error : new Error("Failed to load design inspector"),
          {
            boundary: "higgsfield_design_inspector_import",
          },
        );
      });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BackendContext.Provider value={hostedBackend}>
        <RouterNav>
          <div className="sk-app">
            <SiteTop />
            <main id="main">
              {/* Required: nested routes render here. */}
              <Outlet />
            </main>
          </div>
        </RouterNav>
      </BackendContext.Provider>
    </QueryClientProvider>
  );
}
