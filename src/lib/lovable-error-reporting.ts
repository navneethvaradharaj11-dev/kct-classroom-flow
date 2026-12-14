type LovableErrorOptions = {
  mechanism?: "manual" | "onerror" | "unhandledrejection" | "react_error_boundary";
  handled?: boolean;
  severity?: "error" | "warning" | "info";
};

type LovableEvents = {
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: LovableErrorOptions,
  ) => void;
};

declare global {
  interface Window {
    __lovableEvents?: LovableEvents;
  }
}

let globalListenersAttached = false;

export function reportLovableError(
  error: unknown,
  context: Record<string, unknown> = {},
  options: LovableErrorOptions = {},
) {
  if (typeof window === "undefined") return;
  window.__lovableEvents?.captureException?.(
    error,
    {
      source: options.mechanism ?? "react_error_boundary",
      route: window.location.pathname,
      ...context,
    },
    {
      mechanism: options.mechanism ?? "react_error_boundary",
      handled: options.handled ?? false,
      severity: options.severity ?? "error",
    },
  );
}

/** Attaches global window error and unhandledrejection listeners once per browser session. */
export function initGlobalErrorReporting(): void {
  if (typeof window === "undefined" || globalListenersAttached) return;
  globalListenersAttached = true;

  window.addEventListener("error", (event) => {
    reportLovableError(
      event.error ?? new Error(event.message || "Uncaught window error"),
      { filename: event.filename, lineno: event.lineno, colno: event.colno },
      { mechanism: "onerror", handled: false, severity: "error" },
    );
  });

  window.addEventListener("unhandledrejection", (event) => {
    reportLovableError(
      event.reason ?? new Error("Unhandled promise rejection"),
      {},
      { mechanism: "unhandledrejection", handled: false, severity: "error" },
    );
  });
}
