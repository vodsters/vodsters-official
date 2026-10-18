import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { registerServiceWorker } from "../lib/register-sw";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { BANNED_MESSAGE, readAuthRedirectError } from "@/lib/auth-errors";
import { enforceBanCheck } from "@/lib/ban-guard";
import { startSessionKeeper } from "@/lib/session-keeper";
import {
  REDDIT_PIXEL_ID,
  isNewlyCreatedUser,
  trackRedditPageVisit,
  trackRedditSignUp,
} from "@/lib/reddit-pixel";
import { supabase } from "@/integrations/supabase/client";
import { pingActive } from "@/lib/retention.functions";

import { Footer } from "@/components/vodsters/Footer";
import { InstallPrompt } from "@/components/vodsters/InstallPrompt";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { THEME_STORAGE_KEY, ThemeProvider } from "@/lib/theme";


function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("error.notFoundTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("error.notFoundBody")}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("error.goHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(err);
  const router = useRouter();
  const { t } = useI18n();
  useEffect(() => {
    reportLovableError(err, { boundary: "tanstack_root_error_component" });
  }, [err]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("error.title")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("error.body")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("error.retry")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("error.goHome")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Vodsters" },
      { name: "description", content: "Vodsters — the home for long-form videos." },
      { property: "og:title", content: "Vodsters" },
      { property: "og:description", content: "Vodsters — the home for long-form videos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#1a1a1c" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Vodsters" },
      { name: "application-name", content: "Vodsters" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Manrope:wght@400;500;600;700&display=swap",
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
    ],
    scripts: [
      {
        children: `!function(w,d){if(!w.rdt){var p=w.rdt=function(){p.sendEvent?p.sendEvent.apply(p,arguments):p.callQueue.push(arguments)};p.callQueue=[];var t=d.createElement("script");t.src="https://www.redditstatic.com/ads/pixel.js",t.async=!0;var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(t,s)}}(window,document);rdt('init','${REDDIT_PIXEL_ID}');rdt('track','PageVisit');`,
      },
      {
        src: "https://cloud.umami.is/script.js",
        defer: true,
        "data-website-id": "6d9dcae7-15a2-414a-a352-0766feffcf04",
      },
    ],
  }),


  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const themeBootstrap = `try{var w=localStorage.getItem('${THEME_STORAGE_KEY}')==='on';document.documentElement.classList.toggle('white',w);var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=w?'#ffffff':'#1a1a1c'}catch(e){}`;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    // SPA navigations: report each page view (the initial load is already
    // tracked by the inline base pixel script).
    let first = true;
    return router.subscribe("onResolved", () => {
      if (first) {
        first = false;
        return;
      }
      trackRedditPageVisit();
    });
  }, [router]);

  useEffect(() => {
    registerServiceWorker();
  }, []);

  useEffect(() => startSessionKeeper(), []);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (await enforceBanCheck()) {
        if (!cancelled) toast.error(BANNED_MESSAGE);
      }
    };
    void check();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") void check();
      if (session?.user && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        // Retention: one activity mark per signed-in user per day (per browser).
        const today = new Date().toISOString().slice(0, 10);
        const key = `vodsters.active.${session.user.id}`;
        if (localStorage.getItem(key) !== today) {
          localStorage.setItem(key, today);
          void pingActive().catch(() => localStorage.removeItem(key));
        }
      }
      if (event === "SIGNED_IN" && session?.user) {
        const u = session.user;
        if (isNewlyCreatedUser(u.created_at, u.last_sign_in_at)) trackRedditSignUp(u.id);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const message = readAuthRedirectError(window.location.href);
    if (!message) return;
    toast.error(message);
    const url = new URL(window.location.href);
    for (const key of ["error", "error_code", "error_description"]) url.searchParams.delete(key);
    url.hash = "";
    window.history.replaceState({}, "", url.toString());
  }, []);


  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
          <Footer />
          <InstallPrompt />
          <Toaster />
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
