import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { logServerEvent, resolveRequestId } from "./lib/server-logger.server";
import { dispatchAlert } from "./lib/alerts.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  requestId: string,
  path: string,
  method: string,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  logServerEvent("error", "ssr.h3_swallowed_error", {
    requestId,
    path,
    method,
    error: consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`),
  });
  return new Response(renderErrorPage(), {
    status: 500,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-request-id": requestId,
    },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function handleHealthCheck(requestId: string): Response {
  const hasSupabaseUrl = Boolean(
    (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim(),
  );
  const hasFirebaseProject = Boolean(
    (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "").trim(),
  );
  const healthy = hasSupabaseUrl && hasFirebaseProject;

  return new Response(
    JSON.stringify({
      status: healthy ? "ok" : "degraded",
      checks: {
        supabaseConfigured: hasSupabaseUrl,
        firebaseConfigured: hasFirebaseProject,
      },
      timestamp: new Date().toISOString(),
    }),
    {
      status: healthy ? 200 : 503,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-request-id": requestId,
      },
    },
  );
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const requestId = resolveRequestId((name) => request.headers.get(name));
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && (request.method === "GET" || request.method === "HEAD")) {
      return handleHealthCheck(requestId);
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response, requestId, url.pathname, request.method);
    } catch (error) {
      logServerEvent("error", "ssr.unhandled_fetch_error", {
        requestId,
        path: url.pathname,
        method: request.method,
        error,
      });
      void dispatchAlert(
        {
          severity: "critical",
          category: "server_error",
          title: `Unhandled SSR error on ${request.method} ${url.pathname}`,
          requestId,
          details: { path: url.pathname, method: request.method },
        },
        `server_error:${url.pathname}`,
      );
      return new Response(renderErrorPage(), {
        status: 500,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-request-id": requestId,
        },
      });
    }
  },
};
