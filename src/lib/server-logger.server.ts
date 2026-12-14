/**
 * server-logger.server.ts
 * Structured JSON logger with request-ID correlation for server functions and SSR.
 */

export type ServerLogLevel = "info" | "warn" | "error";

export interface SerializedError {
  name: string;
  message: string;
  stack?: string;
}

/** Extracts an existing correlation ID from request headers or generates a new one. */
export function resolveRequestId(
  getHeader?: (name: string) => string | null | undefined,
): string {
  const existing =
    getHeader?.("x-request-id")?.trim() ||
    getHeader?.("x-vercel-id")?.trim();
  if (existing) return existing.slice(0, 128);
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Safely serializes an unknown error value without throwing. */
export function serializeError(err: unknown): SerializedError {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      stack: err.stack,
    };
  }
  return {
    name: "UnknownError",
    message: typeof err === "string" ? err : String(err),
  };
}

/** Emits a single-line JSON log record for Vercel / server log ingestion. */
export function logServerEvent(
  level: ServerLogLevel,
  event: string,
  meta: {
    requestId?: string;
    path?: string;
    method?: string;
    error?: unknown;
    [key: string]: unknown;
  } = {},
): void {
  const { error, ...rest } = meta;
  const payload: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...rest,
  };
  if (error !== undefined) {
    payload.error = serializeError(error);
  }
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}
