import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    const [{ logServerEvent, resolveRequestId }, { dispatchAlert }] = await Promise.all([
      import("./lib/server-logger.server"),
      import("./lib/alerts.server"),
    ]);
    const requestId = resolveRequestId((name) => request.headers.get(name));
    const url = new URL(request.url);
    logServerEvent("error", "request.unhandled_error", {
      requestId,
      path: url.pathname,
      method: request.method,
      error,
    });
    void dispatchAlert(
      {
        severity: "critical",
        category: "server_error",
        title: `Unhandled request error on ${request.method} ${url.pathname}`,
        requestId,
        details: { path: url.pathname, method: request.method },
      },
      `request_error:${url.pathname}`,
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
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware],
}));
