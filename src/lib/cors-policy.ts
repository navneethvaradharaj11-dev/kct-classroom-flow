/**
 * cors-policy.ts
 * Cross-Origin Resource Sharing (CORS) Protection Module for KCT PULSE.
 * Enforces strict origin validation, allowing only authorized institutional deployment domains
 * and verified local developer proxies to access backend API endpoints.
 */

/** Explicitly approved production and static development origins (exact match). */
export const ALLOWED_EXACT_ORIGINS = new Set([
  "https://kct-classroom-flow.vercel.app",
  "https://kct-classroom-flow-pulse.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:8080",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:8080",
]);

/**
 * Scoped preview hostname regex for project `kct-classroom-flow` on Vercel.
 *
 * Matches strictly:
 *   1. Deployment hashes: https://kct-classroom-flow-[hash].vercel.app (8-12 alphanumeric hash)
 *   2. Scoped deployment hashes: https://kct-classroom-flow-[hash]-[scope].vercel.app
 *   3. Git branch previews (with or without Vercel's truncation to kct-classroom-fl):
 *      https://(kct-classroom-flow|kct-classroom-fl)-git-[branch]-[scope].vercel.app
 *      https://(kct-classroom-flow|kct-classroom-fl)-git-[branch].vercel.app
 *
 * Strictly rejects:
 *   - Arbitrary third-party Vercel tenants (e.g., https://attacker.vercel.app)
 *   - Arbitrary third-party Lovable tenants (e.g., https://attacker.lovable.app)
 *   - Lookalike project names (e.g., https://kct-classroom-flow-evil.vercel.app)
 *   - Insecure cleartext HTTP remote schemes (http://kct-classroom-flow.vercel.app)
 *   - Suffix tricks, query parameters, or path confusion
 *   - Non-standard port injection on production hostnames
 */
export const VERCEL_PREVIEW_REGEX =
  /^https:\/\/(?:kct-classroom-flow-[a-z0-9]{8,12}(?:-navneethvaradharaj11-1093s-projects)?|(?:kct-classroom-flow|kct-classroom-fl)-git-[a-z0-9-]+(?:-navneethvaradharaj11-1093s-projects)?)\.vercel\.app$/;

/**
 * Origins of the current Vercel deployment, from Vercel's system environment variables
 * (hostnames without a scheme).
 */
export function deploymentOrigins(env: Record<string, string | undefined>): string[] {
  return [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL]
    .map((host) => (host ?? "").trim().toLowerCase())
    .filter((host) => /^[a-z0-9.-]+$/.test(host))
    .map((host) => `https://${host}`);
}

export function runtimeEnv(): Record<string, string | undefined> {
  return typeof process !== "undefined" && process.env ? process.env : {};
}

/**
 * Validates whether an incoming request origin is allowed: the production site,
 * verified local development servers, this deployment's own Vercel URLs, or scoped project previews.
 * Fails closed: malformed origins, unexpected schemes, unauthorized tenants, and non-standard ports return false.
 */
export function isAllowedOrigin(
  origin: string | null | undefined,
  env: Record<string, string | undefined> = runtimeEnv(),
): boolean {
  if (origin === null || origin === undefined) return true; // Same-origin or non-browser request without Origin header

  const trimmed = origin.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;

  // 1. Exact match for approved production & development origins
  if (ALLOWED_EXACT_ORIGINS.has(trimmed)) return true;

  // 2. Exact match for current Vercel deployment environment variables (if available)
  if (deploymentOrigins(env).includes(trimmed.toLowerCase())) return true;

  // 3. Parse URL structure to prevent string-suffix / path confusion attacks
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  // Enforce scheme: must be https (http permitted only for localhost / 127.0.0.1)
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (!isLocal && parsed.protocol !== "https:") return false;

  // Verify no path, search, or hash is present in the origin header
  if (parsed.pathname !== "/" && parsed.pathname !== "") return false;
  if (parsed.search || parsed.hash) return false;

  // Verify port is empty (standard 443/80) unless it is an explicitly allowed local port
  if (!isLocal && parsed.port) return false;

  // 4. Match against scoped Vercel project preview pattern (client-safe & statically verified)
  if (VERCEL_PREVIEW_REGEX.test(parsed.origin)) {
    return true;
  }

  return false;
}

/**
 * Generates CORS headers for a request.
 */
export function getCorsHeaders(
  origin: string | null | undefined,
  env: Record<string, string | undefined> = runtimeEnv(),
): Record<string, string> {
  const allowed = isAllowedOrigin(origin, env);
  const targetOrigin = allowed && origin ? origin.trim() : "https://kct-classroom-flow.vercel.app";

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
export function handleCorsPreflight(
  origin: string | null | undefined,
  env: Record<string, string | undefined> = runtimeEnv(),
): Response {
  const headers = getCorsHeaders(origin, env);
  return new Response(null, {
    status: 204,
    headers,
  });
}
