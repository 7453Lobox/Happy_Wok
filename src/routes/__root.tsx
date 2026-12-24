import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { appClient } from "@/lib/app-client";
import type { SiteInfo } from "@/lib/site.functions";
import appCss from "../styles.css?url";
import { brandInfo, brandLogoUrl, DEFAULT_BRAND } from "@/lib/brand";
import { BrandProvider, brandQuery } from "@/lib/brand-context";
import { DEFAULT_SITE, siteQuery } from "@/lib/site-context";
import { ClosedPage } from "@/components/site/ClosedPage";
import { CookieConsent } from "@/components/site/CookieConsent";
import { OrderSent } from "@/components/site/OrderSent";
import { setConsentRequired } from "@/lib/consent";


function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    console.error("Error de pantalla", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async ({ context }) => {
    const [brand, site] = await Promise.all([
      context.queryClient.ensureQueryData(brandQuery).catch(() => DEFAULT_BRAND),
      context.queryClient.ensureQueryData(siteQuery).catch(() => DEFAULT_SITE),
    ]);
    return { brand, site };
  },
  head: ({ loaderData }) => {
    const b = loaderData?.brand ?? DEFAULT_BRAND, info = brandInfo(b);
    return {
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: [b.name, info.tagShort].filter(Boolean).join(" · ") },
      { name: "description", content: `${b.name}: ${b.specialty ? `${b.specialty.charAt(0).toLowerCase()}${b.specialty.slice(1)} en ` : ""}${b.city}.` },
      { name: "author", content: b.name },
      { name: "theme-color", content: b.primary },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: brandLogoUrl(b, "/favicon.png") },
      { rel: "stylesheet", href: "/fonts/fonts.css" },
    ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es" data-theme="happy" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** Maintenance and closed site: covers every public page. The panel and the password reset stay reachable. */
function SiteGate({ initial, children }: { initial: SiteInfo; children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { data: site } = useQuery({ ...siteQuery, initialData: initial, refetchInterval: 60_000 });
  if (typeof window !== "undefined") setConsentRequired(site.legal.on);
  if (/^\/(admin|auth|reset-password)/.test(path)) return children;
  if (site.state === "open") return <>{children}<OrderSent />{site.legal.on && <CookieConsent />}</>;
  return <ClosedPage state={site.state} title={site.title} text={site.text} />;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { brand, site } = Route.useLoaderData();
  const router = useRouter();
  // iPhone/iPad: Safari zooms in when a field gets focus and stays zoomed (the page looks pushed to the right).
  // maximum-scale=1 stops only that automatic zoom on iOS; pinch-to-zoom still works there. Android is left as is.
  useEffect(() => {
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (ios && meta && !meta.content.includes("maximum-scale")) meta.content = "width=device-width, initial-scale=1, maximum-scale=1";
  }, []);
  useEffect(() => {
    const { data } = appClient.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <BrandProvider initial={brand}><SiteGate initial={site}><Outlet /></SiteGate></BrandProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
