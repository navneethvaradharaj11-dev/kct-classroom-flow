/**
 * auth-security.server.ts
 * Hardened authentication, multi-bucket brute-force protection, SHA-256 hashed
 * HttpOnly session cookies, DB re-validation, CSRF origin/token enforcement,
 * and explicit route guards.
 */

import { createClient } from "@supabase/supabase-js";
import {
  constantTimeEqual,
  generateRandomToken,
  hashPassword,
  sha256Hex,
  validatePasswordPolicy,
  verifyDummyPassword,
  verifyPassword,
} from "./auth-crypto.server";

export const SESSION_COOKIE_NAME = "kct_session";
export const CSRF_COOKIE_NAME = "kct_csrf";
export const REGULAR_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12h
export const ADMIN_SESSION_TTL_SECONDS = 2 * 60 * 60; // 2h

export const GENERIC_AUTH_ERROR = "Email or password is wrong.";

export class AuthSecurityError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "AuthSecurityError";
    this.status = status;
  }
}

export interface AppUserRecord {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: "faculty" | "admin";
  status: "active" | "blocked";
  is_verified: boolean;
}

export interface AppSessionRecord {
  id: string;
  token_hash: string;
  user_id: string;
  csrf_token: string;
  ip_address: string | null;
  user_agent: string | null;
  expires_at: string;
}

export interface LoginBucketRecord {
  bucket_key: string;
  failures: number;
  window_start: string;
  locked_until: string | null;
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<AppUserRecord | null>;
  findUserById(userId: string): Promise<AppUserRecord | null>;
  createUser(input: {
    email: string;
    full_name: string;
    password_hash: string;
    role: "faculty" | "admin";
    is_verified: boolean;
  }): Promise<AppUserRecord>;
  updateUserPassword(userId: string, password_hash: string): Promise<void>;
  createSession(input: {
    token_hash: string;
    user_id: string;
    csrf_token: string;
    ip_address: string | null;
    user_agent: string | null;
    expires_at: string;
  }): Promise<AppSessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<AppSessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  deleteSessionsForUser(userId: string): Promise<void>;
  getAttemptBucket(bucketKey: string): Promise<LoginBucketRecord | null>;
  upsertAttemptBucket(record: LoginBucketRecord): Promise<void>;
  deleteAttemptBucket(bucketKey: string): Promise<void>;
}

/** Parameterized Supabase store (service-role only; zero raw SQL concatenation). */
export function createSupabaseAuthStore(env: Record<string, string | undefined> = process.env): AuthStore {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
  const key = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) {
    throw new AuthSecurityError(503, "Authentication service is not configured.");
  }
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async findUserByEmail(email) {
      const { data, error } = await db
        .from("app_users")
        .select("id,email,full_name,password_hash,role,status,is_verified")
        .eq("email", email)
        .maybeSingle();
      if (error) throw new AuthSecurityError(500, "Authentication lookup failed.");
      return (data as AppUserRecord | null) ?? null;
    },
    async findUserById(userId) {
      const { data, error } = await db
        .from("app_users")
        .select("id,email,full_name,password_hash,role,status,is_verified")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw new AuthSecurityError(500, "Authentication lookup failed.");
      return (data as AppUserRecord | null) ?? null;
    },
    async createUser(input) {
      const { data, error } = await db
        .from("app_users")
        .insert({
          email: input.email,
          full_name: input.full_name,
          password_hash: input.password_hash,
          role: input.role,
          status: "active",
          is_verified: input.is_verified,
        })
        .select("id,email,full_name,password_hash,role,status,is_verified")
        .single();
      if (error || !data) {
        if (error?.code === "23505") {
          throw new AuthSecurityError(409, "An account with this email already exists.");
        }
        throw new AuthSecurityError(500, "Failed to create account.");
      }
      return data as AppUserRecord;
    },
    async updateUserPassword(userId, password_hash) {
      const { error } = await db
        .from("app_users")
        .update({ password_hash, updated_at: new Date().toISOString() })
        .eq("id", userId);
      if (error) throw new AuthSecurityError(500, "Failed to update password.");
    },
    async createSession(input) {
      const { data, error } = await db
        .from("app_sessions")
        .insert(input)
        .select("id,token_hash,user_id,csrf_token,ip_address,user_agent,expires_at")
        .single();
      if (error || !data) throw new AuthSecurityError(500, "Failed to create session.");
      return data as AppSessionRecord;
    },
    async findSessionByTokenHash(tokenHash) {
      const { data, error } = await db
        .from("app_sessions")
        .select("id,token_hash,user_id,csrf_token,ip_address,user_agent,expires_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) return null;
      return (data as AppSessionRecord | null) ?? null;
    },
    async deleteSessionByTokenHash(tokenHash) {
      await db.from("app_sessions").delete().eq("token_hash", tokenHash);
    },
    async deleteSessionsForUser(userId) {
      await db.from("app_sessions").delete().eq("user_id", userId);
    },
    async getAttemptBucket(bucketKey) {
      const { data } = await db
        .from("auth_login_attempts")
        .select("bucket_key,failures,window_start,locked_until")
        .eq("bucket_key", bucketKey)
        .maybeSingle();
      return (data as LoginBucketRecord | null) ?? null;
    },
    async upsertAttemptBucket(record) {
      await db
        .from("auth_login_attempts")
        .upsert({ ...record, updated_at: new Date().toISOString() }, { onConflict: "bucket_key" });
    },
    async deleteAttemptBucket(bucketKey) {
      await db.from("auth_login_attempts").delete().eq("bucket_key", bucketKey);
    },
  };
}

// ─── Brute-force protection (pair + IP spraying + global account caps) ─────────

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const BUCKET_LIMITS = {
  pair: 5, // max 5 failures per (account, IP) per 15m
  ip: 20, // max 20 failures per IP per 15m (password spraying defense)
  account: 10, // max 10 failures per account per 15m (distributed attack defense)
} as const;

function bucketKeys(email: string, ip: string) {
  return [
    { key: `pair:${email}:${ip}`, limit: BUCKET_LIMITS.pair },
    { key: `ip:${ip}`, limit: BUCKET_LIMITS.ip },
    { key: `acct:${email}`, limit: BUCKET_LIMITS.account },
  ];
}

export async function assertNotLockedOut(
  store: AuthStore,
  email: string,
  ip: string,
  nowMs = Date.now(),
): Promise<void> {
  for (const { key } of bucketKeys(email, ip)) {
    const rec = await store.getAttemptBucket(key);
    if (!rec?.locked_until) continue;
    const lockedMs = Date.parse(rec.locked_until);
    if (Number.isFinite(lockedMs) && lockedMs > nowMs) {
      const waitMins = Math.max(1, Math.ceil((lockedMs - nowMs) / 60_000));
      throw new AuthSecurityError(
        429,
        `Too many failed login attempts. Please try again in ${waitMins} minute${waitMins === 1 ? "" : "s"}.`,
      );
    }
  }
}

export async function recordFailedAttempt(
  store: AuthStore,
  email: string,
  ip: string,
  nowMs = Date.now(),
): Promise<void> {
  for (const { key, limit } of bucketKeys(email, ip)) {
    const existing = await store.getAttemptBucket(key);
    const windowStartMs = existing ? Date.parse(existing.window_start) : 0;
    const withinWindow = existing && Number.isFinite(windowStartMs) && nowMs - windowStartMs < WINDOW_MS;
    const failures = withinWindow ? existing.failures + 1 : 1;
    const windowStart = withinWindow ? existing.window_start : new Date(nowMs).toISOString();
    const lockedUntil =
      failures >= limit ? new Date(nowMs + WINDOW_MS).toISOString() : null;
    await store.upsertAttemptBucket({
      bucket_key: key,
      failures,
      window_start: windowStart,
      locked_until: lockedUntil,
    });
  }
}

// ─── Cookie & Header Helpers ─────────────────────────────────────────────────

export interface HeaderReader {
  get(name: string): string | null | undefined;
}

export function resolveCookieSecure(
  headers: HeaderReader,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const override = (env.COOKIE_SECURE ?? "").trim().toLowerCase();
  if (override === "1" || override === "true") return true;
  if (override === "0" || override === "false") return false;

  const proto = (headers.get("x-forwarded-proto") || "").toLowerCase();
  if (proto.includes("https")) return true;
  return env.NODE_ENV === "production";
}

export function parseCookies(cookieHeader: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (name) {
      try {
        out[name] = decodeURIComponent(val);
      } catch {
        out[name] = val;
      }
    }
  }
  return out;
}

export function formatSessionCookies(params: {
  rawSessionToken: string;
  csrfToken: string;
  ttlSeconds: number;
  secure: boolean;
  nowMs?: number;
}): string[] {
  const expires = new Date((params.nowMs ?? Date.now()) + params.ttlSeconds * 1000).toUTCString();
  const secFlag = params.secure ? "; Secure" : "";
  const sessionCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(params.rawSessionToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${params.ttlSeconds}; Expires=${expires}${secFlag}`;
  const csrfCookie = `${CSRF_COOKIE_NAME}=${encodeURIComponent(params.csrfToken)}; Path=/; SameSite=Lax; Max-Age=${params.ttlSeconds}; Expires=${expires}${secFlag}`;
  return [sessionCookie, csrfCookie];
}

export function formatClearSessionCookies(secure: boolean): string[] {
  const secFlag = secure ? "; Secure" : "";
  const epoch = "Thu, 01 Jan 1970 00:00:00 GMT";
  return [
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=${epoch}${secFlag}`,
    `${CSRF_COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0; Expires=${epoch}${secFlag}`,
  ];
}

// ─── CSRF & Origin Validation ────────────────────────────────────────────────

export function assertOriginMatchesHost(headers: HeaderReader): void {
  const host = (headers.get("x-forwarded-host") || headers.get("host") || "").trim().toLowerCase();
  const originHeader = (headers.get("origin") || "").trim();
  const refererHeader = (headers.get("referer") || "").trim();
  const candidate = originHeader || refererHeader;

  if (!host || !candidate) {
    throw new AuthSecurityError(403, "CSRF protection: missing Origin or Host header.");
  }

  let parsedHost: string;
  try {
    parsedHost = new URL(candidate).host.toLowerCase();
  } catch {
    throw new AuthSecurityError(403, "CSRF protection: invalid Origin header.");
  }

  if (!constantTimeEqual(parsedHost, host)) {
    throw new AuthSecurityError(403, "CSRF protection: Origin mismatch.");
  }
}

export function assertCsrfToken(
  headers: HeaderReader,
  expectedCsrfToken: string,
): void {
  const provided = (headers.get("x-csrf-token") || "").trim();
  if (!provided || !expectedCsrfToken || !constantTimeEqual(provided, expectedCsrfToken)) {
    throw new AuthSecurityError(403, "CSRF protection: invalid CSRF token.");
  }
}

// ─── Core Auth Operations ────────────────────────────────────────────────────

const SUPERADMIN_EMAILS = new Set(["navneeth.25it@kct.ac.in", "tharun.25ei@kct.ac.in"]);

export interface AuthDeps {
  store: AuthStore;
  now?: () => number;
  env?: Record<string, string | undefined>;
}

export async function registerWithPassword(
  input: { email: string; password: string; fullName: string },
  headers: HeaderReader,
  clientIp: string,
  deps: AuthDeps,
) {
  assertOriginMatchesHost(headers);
  const email = (input.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@kct\.ac\.in$/.test(email)) {
    throw new AuthSecurityError(
      403,
      "Only official KCT email addresses (@kct.ac.in) are authorized.",
    );
  }

  const policy = validatePasswordPolicy(input.password);
  if (!policy.ok) {
    throw new AuthSecurityError(400, policy.error);
  }

  const password_hash = await hashPassword(input.password);
  const role: "faculty" | "admin" = SUPERADMIN_EMAILS.has(email) ? "admin" : "faculty";
  const user = await deps.store.createUser({
    email,
    full_name: (input.fullName || email.split("@")[0]).trim().slice(0, 120),
    password_hash,
    role,
    is_verified: true,
  });

  return issueSessionForUser(user, headers, clientIp, deps);
}

export async function loginWithPassword(
  input: { email: string; password: string },
  headers: HeaderReader,
  clientIp: string,
  deps: AuthDeps,
) {
  assertOriginMatchesHost(headers);
  const nowMs = deps.now ? deps.now() : Date.now();
  const email = (input.email || "").trim().toLowerCase();
  const password = input.password || "";

  await assertNotLockedOut(deps.store, email || "unknown", clientIp, nowMs);

  const user = email ? await deps.store.findUserByEmail(email) : null;
  if (!user) {
    // Timing-attack mitigation: run dummy scrypt verification before rejecting
    await verifyDummyPassword(password);
    await recordFailedAttempt(deps.store, email || "unknown", clientIp, nowMs);
    throw new AuthSecurityError(401, GENERIC_AUTH_ERROR);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid || user.status !== "active") {
    await recordFailedAttempt(deps.store, email, clientIp, nowMs);
    throw new AuthSecurityError(401, GENERIC_AUTH_ERROR);
  }

  await deps.store.deleteAttemptBucket(`pair:${email}:${clientIp}`);
  return issueSessionForUser(user, headers, clientIp, deps);
}

async function issueSessionForUser(
  user: AppUserRecord,
  headers: HeaderReader,
  clientIp: string,
  deps: AuthDeps,
) {
  const nowMs = deps.now ? deps.now() : Date.now();
  const rawSessionToken = generateRandomToken(32);
  const tokenHash = sha256Hex(rawSessionToken);
  const csrfToken = generateRandomToken(32);
  const ttlSeconds =
    user.role === "admin" ? ADMIN_SESSION_TTL_SECONDS : REGULAR_SESSION_TTL_SECONDS;
  const expiresAt = new Date(nowMs + ttlSeconds * 1000).toISOString();

  await deps.store.createSession({
    token_hash: tokenHash,
    user_id: user.id,
    csrf_token: csrfToken,
    ip_address: clientIp,
    user_agent: (headers.get("user-agent") || "").slice(0, 250) || null,
    expires_at: expiresAt,
  });

  const cookies = formatSessionCookies({
    rawSessionToken,
    csrfToken,
    ttlSeconds,
    secure: resolveCookieSecure(headers, deps.env),
    nowMs,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      isVerified: user.is_verified,
      status: user.status,
    },
    csrfToken,
    cookies,
    expiresAt,
  };
}

export async function changeUserPassword(
  input: { currentPassword: string; newPassword: string },
  headers: HeaderReader,
  deps: AuthDeps,
) {
  const { user, session } = await requireAuthenticatedSession(headers, deps, {
    enforceCsrf: true,
  });

  const policy = validatePasswordPolicy(input.newPassword);
  if (!policy.ok) {
    throw new AuthSecurityError(400, policy.error);
  }

  const valid = await verifyPassword(input.currentPassword, user.password_hash);
  if (!valid) {
    throw new AuthSecurityError(401, GENERIC_AUTH_ERROR);
  }

  const newHash = await hashPassword(input.newPassword);
  await deps.store.updateUserPassword(user.id, newHash);
  // Revoke all existing sessions for this user on password change/reset
  await deps.store.deleteSessionsForUser(user.id);
  await deps.store.deleteSessionByTokenHash(session.token_hash);

  return {
    success: true,
    cookies: formatClearSessionCookies(resolveCookieSecure(headers, deps.env)),
  };
}

export async function logoutSession(headers: HeaderReader, deps: AuthDeps) {
  const cookies = parseCookies(headers.get("cookie"));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    const tokenHash = sha256Hex(rawToken);
    const session = await deps.store.findSessionByTokenHash(tokenHash);
    if (session) {
      assertOriginMatchesHost(headers);
      assertCsrfToken(headers, session.csrf_token);
      await deps.store.deleteSessionByTokenHash(tokenHash);
    }
  }
  return {
    success: true,
    cookies: formatClearSessionCookies(resolveCookieSecure(headers, deps.env)),
  };
}

// ─── Explicit Route Guards ───────────────────────────────────────────────────

export async function requireAuthenticatedSession(
  headers: HeaderReader,
  deps: AuthDeps,
  options: { enforceCsrf?: boolean } = {},
): Promise<{ user: AppUserRecord; session: AppSessionRecord }> {
  const cookies = parseCookies(headers.get("cookie"));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    throw new AuthSecurityError(401, "Authentication required.");
  }

  const tokenHash = sha256Hex(rawToken);
  const session = await deps.store.findSessionByTokenHash(tokenHash);
  if (!session) {
    throw new AuthSecurityError(401, "Session is invalid or expired.");
  }

  const nowMs = deps.now ? deps.now() : Date.now();
  if (Date.parse(session.expires_at) <= nowMs) {
    await deps.store.deleteSessionByTokenHash(tokenHash);
    throw new AuthSecurityError(401, "Session has expired.");
  }

  const user = await deps.store.findUserById(session.user_id);
  if (!user || user.status !== "active") {
    await deps.store.deleteSessionByTokenHash(tokenHash);
    throw new AuthSecurityError(403, "Account is inactive or blocked.");
  }

  if (options.enforceCsrf) {
    assertOriginMatchesHost(headers);
    assertCsrfToken(headers, session.csrf_token);
  }

  return { user, session };
}

export async function requireVerifiedUser(
  headers: HeaderReader,
  deps: AuthDeps,
  options: { enforceCsrf?: boolean } = {},
) {
  const ctx = await requireAuthenticatedSession(headers, deps, options);
  if (!ctx.user.is_verified) {
    throw new AuthSecurityError(403, "Verified institutional account is required.");
  }
  return ctx;
}

export async function requireAdminOrOwner(
  headers: HeaderReader,
  deps: AuthDeps,
  ownerId?: string | null,
  options: { enforceCsrf?: boolean } = {},
) {
  const ctx = await requireVerifiedUser(headers, deps, options);
  const isAdmin = ctx.user.role === "admin";
  const isOwner = Boolean(ownerId && ctx.user.id === ownerId);
  if (!isAdmin && !isOwner) {
    throw new AuthSecurityError(403, "Administrator or resource owner access is required.");
  }
  return ctx;
}
