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
 * Origins of the current Vercel deployment, from Vercel's system environment variables
 * (hostnames without a scheme). Suffix matches such as "*.vercel.app" would admit any
 * site anyone deploys on Vercel, so only this deployment's own addresses are added.
 */
function deploymentOrigins(env: Record<string, string | undefined>): string[] {
  return [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL]
    .map((host) => (host ?? "").trim().toLowerCase())
    .filter((host) => /^[a-z0-9.-]+$/.test(host))
    .map((host) => `https://${host}`);
}

function runtimeEnv(): Record<string, string | undefined> {
  return typeof process !== "undefined" && process.env ? process.env : {};
}

/**
 * Validates whether an incoming request origin is allowed: the production site, local
 * development servers, or this deployment's own Vercel URLs. Comparison is exact.
 */
export function isAllowedOrigin(
  origin: string | null,
  env: Record<string, string | undefined> = runtimeEnv(),
): boolean {
  if (!origin) return true; // Same-origin request
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return deploymentOrigins(env).includes(origin.toLowerCase());
}

/**
 * Generates CORS headers for a request.
 */
export function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = isAllowedOrigin(origin);
  const targetOrigin = allowed && origin ? origin : "https://kct-classroom-flow.vercel.app";

  return {
    "Access-Control-Allow-Origin": targetOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, apikey",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "86400", // 24 hours preflight cache
  };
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
