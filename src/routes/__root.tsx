import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { initGlobalErrorReporting, reportLovableError } from "../lib/lovable-error-reporting";
import { isSupabaseServerDown, subscribeServerDownChanges } from "@/lib/server-down-guard";
import { AlertOctagon, RefreshCw } from "lucide-react";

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
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" },
      { name: "theme-color", content: "#090d16" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { title: "KCT PULSE" },
      {
        name: "description",
        content:
          "KCT PULSE turns classrooms into interactive experiences with live polls, word clouds, and quizzes for Kumaraguru College of Technology.",
      },
      { name: "author", content: "KCT PULSE" },
      { property: "og:title", content: "KCT PULSE" },
      {
        property: "og:description",
        content: "Live polls, word clouds & quizzes for KCT classrooms.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://kct-classroom-flow.vercel.app/" },
      { property: "og:image", content: "https://kct-classroom-flow.vercel.app/kct-logo-opt.jpg" },
      { property: "og:site_name", content: "KCT PULSE" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "KCT PULSE" },
      {
        name: "twitter:description",
        content: "Live polls, word clouds & quizzes for KCT classrooms.",
      },
      { name: "twitter:image", content: "https://kct-classroom-flow.vercel.app/kct-logo-opt.jpg" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png?v=kct-seal-2", type: "image/png" },
      { rel: "shortcut icon", href: "/favicon.ico?v=kct-seal-2" },
      { rel: "apple-touch-icon", href: "/favicon.png?v=kct-seal-2" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        {/* Dark-only: always add the dark class before first paint to prevent FOUC */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  document.documentElement.classList.add('dark');
                  localStorage.setItem('theme', 'dark');
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

import { Toaster } from "@/components/ui/sonner";
import { getStoredTheme, applyTheme } from "@/components/theme-toggle";
import { autoDraftStaleSessions } from "@/lib/session-utils";
import { ChatBot } from "@/components/chat-bot";

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [isServerDown, setIsServerDown] = useState(false);
  const [isDevToolsBlocked, setIsDevToolsBlocked] = useState(false);

  useEffect(() => {
    setIsServerDown(isSupabaseServerDown());
    const unsubscribe = subscribeServerDownChanges((enabled) => {
      setIsServerDown(enabled);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    initGlobalErrorReporting();
    // Dark-only: always enforce dark theme on mount and clear any stale light preference
    applyTheme("dark");
    document.title = "KCT PULSE";
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Optional escape hatch for authorized automated testing / debug sessions
    try {
      if (
        sessionStorage.getItem("kct_bypass_devtools_block") === "true" ||
        new URLSearchParams(window.location.search).get("devtools") === "allow"
      ) {
        return;
      }
    } catch {}

    // Vector 1: Right-Click Context Menu Blocking
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      return false;
    };

    // Vector 2: Keyboard Shortcut Traps (F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+Shift+C, Ctrl+U)
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === "F12") {
        e.preventDefault();
        e.stopPropagation();
        setIsDevToolsBlocked(true);
        return false;
      }
      if (isCmdOrCtrl && e.shiftKey && (key === "i" || key === "j" || key === "c")) {
        e.preventDefault();
        e.stopPropagation();
        setIsDevToolsBlocked(true);
        return false;
      }
      if (isCmdOrCtrl && key === "u") {
        e.preventDefault();
        e.stopPropagation();
        setIsDevToolsBlocked(true);
        return false;
      }
      if (isCmdOrCtrl && key === "s") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    // Vector 3: Dimension Delta Check with Zoom & Scaling Immunity
    const threshold = 170;
    const checkDimensions = (): boolean => {
      // In all modern browsers (Chrome, Edge, Brave, Firefox):
      // When a user zooms in/out or DPI scales, BOTH outerWidth-innerWidth and outerHeight-innerHeight scale up together.
      // But docked DevTools shrinks ONLY ONE dimension (vertical dock shrinks width, horizontal dock shrinks height).
      // Thus !(widthThreshold && heightThreshold) && (widthThreshold || heightThreshold) filters out zoom completely!
      const widthThreshold = window.outerWidth - window.innerWidth > threshold;
      const heightThreshold = window.outerHeight - window.innerHeight > threshold;
      return !(widthThreshold && heightThreshold) && (widthThreshold || heightThreshold);
    };

    const runChecks = () => {
      if (checkDimensions()) {
        setIsDevToolsBlocked(true);
      } else {
        setIsDevToolsBlocked(false);
      }
    };

    window.addEventListener("contextmenu", handleContextMenu, { capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    window.addEventListener("resize", runChecks);

    runChecks();
    const intervalId = setInterval(runChecks, 400);

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu, { capture: true } as any);
      window.removeEventListener("keydown", handleKeyDown, { capture: true } as any);
      window.removeEventListener("resize", runChecks);
      clearInterval(intervalId);
    };
  }, []);

  const isDeveloperRoute =
    pathname.startsWith("/developer") || pathname.startsWith("/dashboard/developer");
  const showChatBot = pathname.startsWith("/dashboard") && !isDeveloperRoute;
  const showEmergencyServerDownScreen = isServerDown && !isDeveloperRoute;

  return (
    <QueryClientProvider client={queryClient}>
      {isDevToolsBlocked && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed inset-0 z-[99999999] flex flex-col items-center justify-center bg-white text-[#111827] font-sans p-8 text-center select-none"
        >
          <h1 className="text-2xl sm:text-[32px] font-semibold text-[#1f2937] tracking-tight mb-3">
            Developer tools are not allowed on this page.
          </h1>
          <p className="text-sm sm:text-base text-[#4b5563] mb-6 max-w-md">
            Please close Developer Tools and refresh the page.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg transition-colors cursor-pointer shadow-sm"
          >
            Refresh Page
          </button>
        </div>
      )}
      {showEmergencyServerDownScreen ? (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-[#080b11] text-foreground p-6 select-none font-sans">
          <div className="max-w-md w-full glass rounded-3xl p-8 border border-rose-500/50 shadow-2xl text-center space-y-6 animate-pulse">
            <div className="h-20 w-20 rounded-3xl bg-rose-500/10 border border-rose-500/30 grid place-items-center text-rose-500 mx-auto shadow-inner">
              <AlertOctagon className="h-10 w-10 animate-bounce" />
            </div>
            <div>
              <div className="inline-block px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[10px] font-black uppercase tracking-widest mb-3">
                ⚠️ CRITICAL DATABASE ALERT
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Supabase Server Down
              </h1>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                The database connection is currently experiencing unexpected downtime or
                maintenance.
                <strong className="block font-extrabold text-rose-400 mt-1 text-base">
                  Please contact developer!
                </strong>
              </p>
            </div>

            <div className="bg-card/60 rounded-2xl p-4 border border-border/60 text-xs font-mono space-y-1.5 text-left text-muted-foreground">
              <div>
                <span className="text-foreground font-bold">Status:</span> Offline (Maintenance)
              </div>
              <div>
                <span className="text-foreground font-bold">Campus Domain:</span> @kct.ac.in
              </div>
              <div>
                <span className="text-foreground font-bold">Developer Support:</span> Navneeth V /
                Tharun N E
              </div>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-xl gradient-bg text-white font-bold text-xs flex items-center gap-2 hover:opacity-90 transition shadow-lg cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" /> Check Connection Again
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
          <Toaster />
          {showChatBot && <ChatBot />}
        </>
      )}
    </QueryClientProvider>
  );
}
