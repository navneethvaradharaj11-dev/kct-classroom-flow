import { describe, expect, test } from "bun:test";
import {
  constantTimeEqual,
  hashPassword,
  sha256Hex,
  validatePasswordPolicy,
  verifyDummyPassword,
  verifyPassword,
} from "../../src/lib/auth-crypto.server";
import {
  ADMIN_SESSION_TTL_SECONDS,
  AuthSecurityError,
  GENERIC_AUTH_ERROR,
  REGULAR_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  changeUserPassword,
  loginWithPassword,
  logoutSession,
  registerWithPassword,
  requireAdminOrOwner,
  requireAuthenticatedSession,
  requireVerifiedUser,
  type AppSessionRecord,
  type AppUserRecord,
  type AuthStore,
  type LoginBucketRecord,
} from "../../src/lib/auth-security.server";

function makeInMemoryStore(): {
  store: AuthStore;
  users: Map<string, AppUserRecord>;
  sessions: Map<string, AppSessionRecord>;
  buckets: Map<string, LoginBucketRecord>;
} {
  const users = new Map<string, AppUserRecord>();
  const sessions = new Map<string, AppSessionRecord>();
  const buckets = new Map<string, LoginBucketRecord>();
  let seq = 1;

  const store: AuthStore = {
    async findUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email === email) return u;
      }
      return null;
    },
    async findUserById(userId) {
      return users.get(userId) ?? null;
    },
    async createUser(input) {
      for (const u of users.values()) {
        if (u.email === input.email) throw new AuthSecurityError(409, "Duplicate");
      }
      const rec: AppUserRecord = {
        id: `user-${seq++}`,
        email: input.email,
        full_name: input.full_name,
        password_hash: input.password_hash,
        role: input.role,
        status: "active",
        is_verified: input.is_verified,
      };
      users.set(rec.id, rec);
      return rec;
    },
    async updateUserPassword(userId, password_hash) {
      const u = users.get(userId);
      if (u) users.set(userId, { ...u, password_hash });
    },
    async createSession(input) {
      const rec: AppSessionRecord = { id: `sess-${seq++}`, ...input };
      sessions.set(rec.token_hash, rec);
      return rec;
    },
    async findSessionByTokenHash(tokenHash) {
      return sessions.get(tokenHash) ?? null;
    },
    async deleteSessionByTokenHash(tokenHash) {
      sessions.delete(tokenHash);
    },
    async deleteSessionsForUser(userId) {
      for (const [k, s] of sessions.entries()) {
        if (s.user_id === userId) sessions.delete(k);
      }
    },
    async getAttemptBucket(bucketKey) {
      return buckets.get(bucketKey) ?? null;
    },
    async upsertAttemptBucket(record) {
      buckets.set(record.bucket_key, record);
    },
    async deleteAttemptBucket(bucketKey) {
      buckets.delete(bucketKey);
    },
  };

  return { store, users, sessions, buckets };
}

function makeHeaders(map: Record<string, string>) {
  const lower = Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    get: (name: string) => lower[name.toLowerCase()] ?? null,
  };
}

const sameOriginHeaders = makeHeaders({
  host: "kct-classroom-flow.vercel.app",
  origin: "https://kct-classroom-flow.vercel.app",
  "x-forwarded-proto": "https",
});

describe("1. Password Hashing & Policy", () => {
  test("enforces 10-200 character password length policy", () => {
    expect(validatePasswordPolicy("short9").ok).toBe(false);
    expect(validatePasswordPolicy("a".repeat(201)).ok).toBe(false);
    expect(validatePasswordPolicy("ValidPass123!").ok).toBe(true);
  });

  test("uses salted scrypt with unique random salts per password", async () => {
    const h1 = await hashPassword("MySecurePass123!");
    const h2 = await hashPassword("MySecurePass123!");
    expect(h1.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(h1).not.toBe(h2);
    expect(await verifyPassword("MySecurePass123!", h1)).toBe(true);
    expect(await verifyPassword("WrongPassword1!", h1)).toBe(false);
  });

  test("dummy password verification runs cleanly for unknown accounts", async () => {
    await expect(verifyDummyPassword("any-password")).resolves.toBeUndefined();
  });

  test("constantTimeEqual rejects mismatched lengths and values", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("2. Brute-Force Protection & Timing Safety", () => {
  test("returns generic error for unknown email and locks out after 5 failures per (account, IP)", async () => {
    const { store } = makeInMemoryStore();
    await registerWithPassword(
      { email: "faculty@kct.ac.in", password: "StrongPassword123!", fullName: "Faculty" },
      sameOriginHeaders,
      "10.0.0.1",
      { store },
    );

    // Unknown user returns generic message
    await expect(
      loginWithPassword(
        { email: "nobody@kct.ac.in", password: "WrongPassword1!" },
        sameOriginHeaders,
        "10.0.0.2",
        { store },
      ),
    ).rejects.toThrow(GENERIC_AUTH_ERROR);

    // 5 failed attempts on valid account from same IP lock out the 6th
    for (let i = 0; i < 5; i++) {
      await expect(
        loginWithPassword(
          { email: "faculty@kct.ac.in", password: "WrongPassword1!" },
          sameOriginHeaders,
          "10.0.0.1",
          { store },
        ),
      ).rejects.toThrow(GENERIC_AUTH_ERROR);
    }

    await expect(
      loginWithPassword(
        { email: "faculty@kct.ac.in", password: "StrongPassword123!" },
        sameOriginHeaders,
        "10.0.0.1",
        { store },
      ),
    ).rejects.toThrow(/Too many failed login attempts/i);
  });

  test("enforces global per-account cap (10 failures across distributed IPs)", async () => {
    const { store } = makeInMemoryStore();
    await registerWithPassword(
      { email: "faculty@kct.ac.in", password: "StrongPassword123!", fullName: "Faculty" },
      sameOriginHeaders,
      "10.0.1.1",
      { store },
    );

    for (let i = 0; i < 10; i++) {
      await expect(
        loginWithPassword(
          { email: "faculty@kct.ac.in", password: "WrongPassword1!" },
          sameOriginHeaders,
          `10.0.2.${i}`,
          { store },
        ),
      ).rejects.toThrow(GENERIC_AUTH_ERROR);
    }

    await expect(
      loginWithPassword(
        { email: "faculty@kct.ac.in", password: "StrongPassword123!" },
        sameOriginHeaders,
        "10.0.2.99",
        { store },
      ),
    ).rejects.toThrow(/Too many failed login attempts/i);
  });
});

describe("3. Session & Cookie Security", () => {
  test("stores only SHA-256 hash in DB, sets HttpOnly/SameSite=Lax/Secure cookies, and enforces 12h vs 2h TTL", async () => {
    const { store, sessions } = makeInMemoryStore();
    const facultyReg = await registerWithPassword(
      { email: "prof@kct.ac.in", password: "StrongPassword123!", fullName: "Prof" },
      sameOriginHeaders,
      "10.0.0.5",
      { store, env: { COOKIE_SECURE: "1" } },
    );

    const sessionCookie = facultyReg.cookies[0];
    expect(sessionCookie).toContain("HttpOnly");
    expect(sessionCookie).toContain("SameSite=Lax");
    expect(sessionCookie).toContain("Secure");
    expect(sessionCookie).toContain(`Max-Age=${REGULAR_SESSION_TTL_SECONDS}`);

    const rawToken = decodeURIComponent(
      sessionCookie.split(";")[0].slice(`${SESSION_COOKIE_NAME}=`.length),
    );
    expect(Buffer.from(rawToken, "base64url").length).toBeGreaterThanOrEqual(32);
    expect(sessions.has(rawToken)).toBe(false);
    expect(sessions.has(sha256Hex(rawToken))).toBe(true);

    // Admin gets 2h expiry
    const adminReg = await registerWithPassword(
      { email: "navneeth.25it@kct.ac.in", password: "AdminPassword123!", fullName: "Navneeth" },
      sameOriginHeaders,
      "10.0.0.6",
      { store, env: { COOKIE_SECURE: "1" } },
    );
    expect(adminReg.cookies[0]).toContain(`Max-Age=${ADMIN_SESSION_TTL_SECONDS}`);
  });

  test("re-validates blocked users and deletes session on logout and password change", async () => {
    const { store, users, sessions } = makeInMemoryStore();
    const reg = await registerWithPassword(
      { email: "prof@kct.ac.in", password: "StrongPassword123!", fullName: "Prof" },
      sameOriginHeaders,
      "10.0.0.5",
      { store },
    );
    const cookiePair = reg.cookies[0].split(";")[0];

    const authedHeaders = makeHeaders({
      host: "kct-classroom-flow.vercel.app",
      origin: "https://kct-classroom-flow.vercel.app",
      cookie: cookiePair,
      "x-csrf-token": reg.csrfToken,
    });

    // Block user in DB -> immediate 403 on next request
    const u = users.get(reg.user.id)!;
    users.set(u.id, { ...u, status: "blocked" });
    await expect(requireAuthenticatedSession(authedHeaders, { store })).rejects.toThrow(/blocked/i);
    expect(sessions.size).toBe(0);

    // Unblock, log in, change password -> all sessions deleted
    users.set(u.id, { ...u, status: "active" });
    const login = await loginWithPassword(
      { email: "prof@kct.ac.in", password: "StrongPassword123!" },
      sameOriginHeaders,
      "10.0.0.5",
      { store },
    );
    expect(sessions.size).toBe(1);

    await changeUserPassword(
      { currentPassword: "StrongPassword123!", newPassword: "NewStrongPassword456!" },
      makeHeaders({
        host: "kct-classroom-flow.vercel.app",
        origin: "https://kct-classroom-flow.vercel.app",
        cookie: login.cookies[0].split(";")[0],
        "x-csrf-token": login.csrfToken,
      }),
      { store },
    );
    expect(sessions.size).toBe(0);

    // Login again and test logout deletes session
    const login2 = await loginWithPassword(
      { email: "prof@kct.ac.in", password: "NewStrongPassword456!" },
      sameOriginHeaders,
      "10.0.0.5",
      { store },
    );
    expect(sessions.size).toBe(1);
    await logoutSession(
      makeHeaders({
        host: "kct-classroom-flow.vercel.app",
        origin: "https://kct-classroom-flow.vercel.app",
        cookie: login2.cookies[0].split(";")[0],
        "x-csrf-token": login2.csrfToken,
      }),
      { store },
    );
    expect(sessions.size).toBe(0);
  });
});

describe("4. CSRF & Explicit Route Guards", () => {
  test("rejects origin mismatch and missing/invalid CSRF tokens, enforces admin/owner/verified guards", async () => {
    const { store, users } = makeInMemoryStore();
    const faculty = await registerWithPassword(
      { email: "prof@kct.ac.in", password: "StrongPassword123!", fullName: "Prof" },
      sameOriginHeaders,
      "10.0.0.5",
      { store },
    );

    const badOriginHeaders = makeHeaders({
      host: "kct-classroom-flow.vercel.app",
      origin: "https://evil.example.com",
      cookie: faculty.cookies[0].split(";")[0],
      "x-csrf-token": faculty.csrfToken,
    });
    await expect(
      requireAuthenticatedSession(badOriginHeaders, { store }, { enforceCsrf: true }),
    ).rejects.toThrow(/Origin mismatch/i);

    const badCsrfHeaders = makeHeaders({
      host: "kct-classroom-flow.vercel.app",
      origin: "https://kct-classroom-flow.vercel.app",
      cookie: faculty.cookies[0].split(";")[0],
      "x-csrf-token": "forged-token",
    });
    await expect(
      requireAuthenticatedSession(badCsrfHeaders, { store }, { enforceCsrf: true }),
    ).rejects.toThrow(/invalid CSRF token/i);

    const goodHeaders = makeHeaders({
      host: "kct-classroom-flow.vercel.app",
      origin: "https://kct-classroom-flow.vercel.app",
      cookie: faculty.cookies[0].split(";")[0],
      "x-csrf-token": faculty.csrfToken,
    });

    await expect(requireVerifiedUser(goodHeaders, { store })).resolves.toBeDefined();
    await expect(requireAdminOrOwner(goodHeaders, { store }, faculty.user.id)).resolves.toBeDefined();
    await expect(requireAdminOrOwner(goodHeaders, { store }, "other-user")).rejects.toThrow(
      /Administrator or resource owner/i,
    );

    // Unverified user rejected by requireVerifiedUser
    const u = users.get(faculty.user.id)!;
    users.set(u.id, { ...u, is_verified: false });
    await expect(requireVerifiedUser(goodHeaders, { store })).rejects.toThrow(/Verified/i);
  });
});
