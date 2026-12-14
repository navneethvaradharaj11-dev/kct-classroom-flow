/**
 * cors-policy.ts
 * Cross-Origin Resource Sharing (CORS) Protection Module for KCT PULSE.
 * Enforces origin validation, allowing only authorized campus deployment domains
 * and local developer proxies to access backend API endpoints.
 */

const ALLOWED_ORIGINS = new Set([
  "https://kct-classroom-flow.vercel.app",
  "http://localhost:8080",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
  "http://127.0.0.1:3000",
]);

/**
 * Validates whether an incoming request origin is allowed.
 */
export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true; // Same-origin request
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (
    origin.startsWith("https://") &&
    (/^https:\/\/kct-classroom-flow(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+--kct-classroom-flow\.lovable\.app$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/i.test(origin))
  ) {
    return true;
  }
  return false;
}

/**
 * Generates CORS headers for a request.
 */
export function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = isAllowedOrigin(origin);
  const targetOrigin = allowed && origin ? origin : "https://kct-classroom-flow.vercel.app";

  const headers: Record<string, string> = {
    "Access-Control-Allow-Origin": targetOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, apikey",
    "Access-Control-Max-Age": "86400", // 24 hours preflight cache
    Vary: "Origin",
  };

  if (allowed) {
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  return headers;
}

/**
 * Handles CORS preflight OPTIONS request
 */
export function handleCorsPreflight(origin: string | null): Response {
  const headers = getCorsHeaders(origin);
  return new Response(null, {
    status: 204,
    headers,
  });
}
