import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import logoAsset from "@/assets/flashgyan-logo.png";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/hooks/use-auth";
import { TelegramAutoSignIn } from "@/hooks/use-student";
import { isTelegramMiniApp, getTelegramWebApp } from "@/lib/telegram-env";
import { readerStart } from "@/lib/ca-reader";
import { analyticsHeadScripts } from "@/lib/analytics";
import { detectInstalledApp } from "@/lib/app-promo";
import { captureInstallPrompt, registerServiceWorker } from "@/lib/pwa";
import { PwaLayer } from "@/components/pwa-layer";

// Chrome's install prompt can fire before React mounts.
captureInstallPrompt();

// A channel link opened the mini app on a day of the current affairs reader
// ("startapp=ca_2026-11-25", or "_3" for its third story): go there once.
function TelegramStartLink() {
  const router = useRouter();
  useEffect(() => {
    if (!isTelegramMiniApp()) return;
    const start = readerStart(getTelegramWebApp()?.initDataUnsafe?.start_param);
    if (!start) return;
    try {
      if (sessionStorage.getItem("tg_start_done") === "1") return;
      sessionStorage.setItem("tg_start_done", "1");
    } catch {
      // Followed every time the app opens, which is the same link anyway.
    }
    void router.navigate({
      to: "/current-affairs/$date",
      params: { date: start.date },
      hash: start.story ? `story-${start.story}` : undefined,
    });
  }, [router]);
  return null;
}

// Telegram Expander: Forces the mini-app to take up the full screen height
function TelegramExpander() {
  useEffect(() => {
    if (isTelegramMiniApp()) {
      const tg = getTelegramWebApp();
      tg?.ready();
      tg?.expand();

      document.body.classList.add("tg-mini-app");
      tg?.enableClosingConfirmation();

      // Matches Telegram's native backdrop to prevent white/black flashing underneath
      try {
        if (tg.themeParams?.bg_color) {
          tg.setBackgroundColor(tg.themeParams.bg_color);
        }
      } catch (e) {
        // Ignore if older Telegram version doesn't support this
      }

      const forceRepaint = () => {
        // Force iOS WKWebView to re-composite the page after resume.
        // Opacity preserves viewport positioning for portaled fixed dialogs.
        const root = document.documentElement;
        const previousOpacity = root.style.opacity;
        root.style.opacity = "0.999";
        // Read a layout property to flush styles
        void root.offsetHeight;
        requestAnimationFrame(() => {
          root.style.opacity = previousOpacity;
          try {
            tg?.expand();
          } catch {
            /* noop */
          }
        });
      };

      const handleVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          forceRepaint();
        }
      };

      window.addEventListener("pageshow", forceRepaint);
      window.addEventListener("focus", forceRepaint);
      document.addEventListener("visibilitychange", handleVisibilityChange);

      return () => {
        window.removeEventListener("pageshow", forceRepaint);
        window.removeEventListener("focus", forceRepaint);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    }
  }, []);

  return null;
}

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
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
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
  head: ({ matches }) => {
    // Admin pages offer their own installable app ("FG Admin").
    const admin = matches.some((m) => {
      const id = m.routeId as string;
      return id === "/auth" || id.startsWith("/_authenticated");
    });
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
        { name: "apple-mobile-web-app-title", content: admin ? "FG Admin" : "FlashGyan" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { title: "Flashgyan: Smart Flashcards for Exam Success" },
        {
          name: "description",
          content:
            "FlashGyan uses active recall & spaced repetition to boost memory! Master any syllabus with our smart digital flashcards. Study efficiently anywhere you go.",
        },
        { property: "og:title", content: "Flashgyan: Smart Flashcards for Exam Success" },
        {
          property: "og:description",
          content:
            "FlashGyan uses active recall & spaced repetition to boost memory! Master any syllabus with our smart digital flashcards. Study efficiently anywhere you go.",
        },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "FlashGyan" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "theme-color", content: "#f7f5ed" },
        { name: "twitter:title", content: "Flashgyan: Smart Flashcards for Exam Success" },
        {
          name: "twitter:description",
          content:
            "FlashGyan uses active recall & spaced repetition to boost memory! Master any syllabus with our smart digital flashcards. Study efficiently anywhere you go.",
        },
        {
          property: "og:image",
          content:
            "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/ab39d20b-0ba5-4e3e-a17e-c84d41522181",
        },
        {
          name: "twitter:image",
          content:
            "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/ab39d20b-0ba5-4e3e-a17e-c84d41522181",
        },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "icon", type: "image/png", sizes: "96x96", href: "/favicon-96x96.png" },
        { rel: "manifest", href: admin ? "/admin-manifest.json?v=1" : "/manifest.json?v=4" },
        {
          rel: "apple-touch-icon",
          href: admin ? "/icons/admin-apple-touch-icon.png?v=1" : "/icons/apple-touch-icon.png?v=3",
        },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700;9..144,800&display=swap",
        },
      ],
      scripts: [
        // REMOVED async: true to ensure Telegram SDK loads synchronously before React checks for it
        { src: "https://telegram.org/js/telegram-web-app.js" },
        ...analyticsHeadScripts(),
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
    <html lang="en" suppressHydrationWarning>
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

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    void detectInstalledApp();
    registerServiceWorker();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (cancelled) return;
        if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      });
      return () => sub.subscription.unsubscribe();
    })();
    return () => {
      cancelled = true;
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster richColors position="top-center" />
      <AuthProvider>
        <TelegramExpander />
        <TelegramStartLink />
        <TelegramAutoSignIn />
        <Outlet />
        <PwaLayer />
      </AuthProvider>
    </QueryClientProvider>
  );
}
