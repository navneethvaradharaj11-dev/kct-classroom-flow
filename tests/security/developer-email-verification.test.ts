/**
 * Email verification and re-check flow for the developer portal gate.
 *
 * Firebase users and the Supabase role lookup are fakes; no real service is called.
 * The flow must only ever read verification from Firebase, never grant access to an
 * unverified email, and run the admin-role lookup only after verification is confirmed.
 */

import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import {
  recheckDeveloperVerification,
  runDeveloperAccessCheck,
  VERIFICATION_RECHECK_MESSAGES,
} from "../../src/lib/developer-access-policy";
import {
  refreshEmailVerification,
  SEND_VERIFICATION_MESSAGES,
  sendVerificationEmail,
  verificationActionCodeSettings,
  type SendVerificationFailure,
} from "../../src/lib/email-verification";

interface FakeUserOptions {
  /** What Firebase reports after a reload and forced token refresh. */
  verifiedOnServer: boolean;
  /** What the cached token and user record report before any refresh. */
  cachedVerified?: boolean;
  /** Overrides the forced-refresh claim value, e.g. a string instead of a boolean. */
  forcedClaim?: unknown;
  email?: string | null;
  reloadError?: Error;
  refreshError?: Error;
  cachedTokenError?: Error;
}

function fakeUser(opts: FakeUserOptions) {
  const calls: string[] = [];
  let emailVerified = opts.cachedVerified ?? false;
  const user = {
    uid: "uid-under-test",
    email: opts.email === undefined ? "admin@kct.ac.in" : opts.email,
    get emailVerified() {
      return emailVerified;
    },
    reload: mock(async () => {
      calls.push("reload");
      if (opts.reloadError) throw opts.reloadError;
      emailVerified = opts.verifiedOnServer;
    }),
    getIdTokenResult: mock(async (forceRefresh?: boolean) => {
      calls.push(forceRefresh ? "token:forced" : "token:cached");
      if (forceRefresh) {
        if (opts.refreshError) throw opts.refreshError;
        const claim = "forcedClaim" in opts ? opts.forcedClaim : opts.verifiedOnServer;
        return { claims: { email_verified: claim } };
      }
      if (opts.cachedTokenError) throw opts.cachedTokenError;
      return { claims: { email_verified: opts.cachedVerified ?? false } };
    }),
  };
  return { user, calls };
}

const firebaseError = (code: string, message = "Firebase: Error.") =>
  Object.assign(new Error(message), { code });

afterEach(() => {
  mock.restore();
});

// ─── refreshEmailVerification ────────────────────────────────────────────────

describe("refreshEmailVerification", () => {
  test("reloads the user, then force-refreshes the ID token", async () => {
    const { user, calls } = fakeUser({ verifiedOnServer: true });
    expect(await refreshEmailVerification(user)).toBe(true);
    expect(calls).toEqual(["reload", "token:forced"]);
    expect(user.getIdTokenResult).toHaveBeenCalledWith(true);
  });

  test("returns false while Firebase still reports the email as unverified", async () => {
    const { user } = fakeUser({ verifiedOnServer: false });
    expect(await refreshEmailVerification(user)).toBe(false);
  });

  test("accepts only a boolean true claim", async () => {
    const { user } = fakeUser({ verifiedOnServer: true, forcedClaim: "true" });
    expect(await refreshEmailVerification(user)).toBe(false);
  });

  test("propagates reload and refresh failures to the caller", async () => {
    const reloadFails = fakeUser({ verifiedOnServer: true, reloadError: new Error("offline") });
    await expect(refreshEmailVerification(reloadFails.user)).rejects.toThrow();
    const refreshFails = fakeUser({ verifiedOnServer: true, refreshError: new Error("offline") });
    await expect(refreshEmailVerification(refreshFails.user)).rejects.toThrow();
  });
});

// ─── sendVerificationEmail ───────────────────────────────────────────────────

describe("sendVerificationEmail", () => {
  test("sends through Firebase's API for the current user, once", async () => {
    const { user } = fakeUser({ verifiedOnServer: false });
    const send = mock(async () => {});
    expect(await sendVerificationEmail(user, send)).toEqual({ ok: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(user);
  });

  test("fails safely when signed out, without calling Firebase", async () => {
    const send = mock(async () => {});
    expect(await sendVerificationEmail(null, send)).toEqual({ ok: false, reason: "signed_out" });
    expect(send).not.toHaveBeenCalled();
  });

  test("does not send when the email is already verified", async () => {
    const { user } = fakeUser({ verifiedOnServer: true, cachedVerified: true });
    const send = mock(async () => {});
    expect(await sendVerificationEmail(user, send)).toEqual({
      ok: false,
      reason: "already_verified",
    });
    expect(send).not.toHaveBeenCalled();
  });

  test("maps Firebase errors to fixed reasons", async () => {
    const cases: Array<[string, SendVerificationFailure]> = [
      ["auth/too-many-requests", "too_many_requests"],
      ["auth/network-request-failed", "network"],
      ["auth/user-token-expired", "session_expired"],
      ["auth/requires-recent-login", "session_expired"],
      ["auth/unauthorized-continue-uri", "unavailable"],
      ["auth/internal-error", "unavailable"],
    ];
    for (const [code, reason] of cases) {
      const { user } = fakeUser({ verifiedOnServer: false });
      const result = await sendVerificationEmail(user, async () => {
        throw firebaseError(code);
      });
      expect(result).toEqual({ ok: false, reason });
    }
  });

  test("never returns or logs the raw error, which may echo account details", async () => {
    const sensitive = "admin@kct.ac.in oobCode=abc123 eyJhbGciOiJSUzI1NiJ9.payload.signature";
    const logSpies = [
      spyOn(console, "log"),
      spyOn(console, "warn"),
      spyOn(console, "error"),
      spyOn(console, "info"),
    ];
    const { user } = fakeUser({ verifiedOnServer: false });
    const result = await sendVerificationEmail(user, async () => {
      throw firebaseError("auth/internal-error", sensitive);
    });
    expect(JSON.stringify(result)).not.toContain("admin@kct.ac.in");
    expect(JSON.stringify(result)).not.toContain("oobCode");
    for (const spy of logSpies) expect(spy).not.toHaveBeenCalled();
    for (const message of Object.values(SEND_VERIFICATION_MESSAGES)) {
      expect(message).not.toContain("oobCode");
    }
  });

  test("retries once without a return link when Firebase rejects the site address", async () => {
    for (const code of [
      "auth/unauthorized-continue-uri",
      "auth/invalid-continue-uri",
      "auth/missing-continue-uri",
    ]) {
      const { user } = fakeUser({ verifiedOnServer: false });
      const send = mock(async () => {
        throw firebaseError(code);
      });
      const sendWithoutReturnLink = mock(async () => {});
      expect(await sendVerificationEmail(user, send, sendWithoutReturnLink)).toEqual({ ok: true });
      expect(send).toHaveBeenCalledTimes(1);
      expect(sendWithoutReturnLink).toHaveBeenCalledTimes(1);
      expect(sendWithoutReturnLink).toHaveBeenCalledWith(user);
    }
  });

  test("reports the retry's own failure", async () => {
    const { user } = fakeUser({ verifiedOnServer: false });
    const result = await sendVerificationEmail(
      user,
      async () => {
        throw firebaseError("auth/unauthorized-continue-uri");
      },
      async () => {
        throw firebaseError("auth/too-many-requests");
      },
    );
    expect(result).toEqual({ ok: false, reason: "too_many_requests" });
  });

  test("does not retry for any other failure", async () => {
    const { user } = fakeUser({ verifiedOnServer: false });
    const sendWithoutReturnLink = mock(async () => {});
    const result = await sendVerificationEmail(
      user,
      async () => {
        throw firebaseError("auth/network-request-failed");
      },
      sendWithoutReturnLink,
    );
    expect(result).toEqual({ ok: false, reason: "network" });
    expect(sendWithoutReturnLink).not.toHaveBeenCalled();
  });
});

// ─── verificationActionCodeSettings ──────────────────────────────────────────

describe("verificationActionCodeSettings", () => {
  test("returns to the developer portal on the trusted production origin", () => {
    expect(verificationActionCodeSettings("https://kct-classroom-flow.vercel.app")).toEqual({
      url: "https://kct-classroom-flow.vercel.app/developer",
      handleCodeInApp: false,
    });
  });

  test("allows the local development origins on the existing allowlist", () => {
    expect(verificationActionCodeSettings("http://localhost:8080")?.url).toBe(
      "http://localhost:8080/developer",
    );
  });

  test("uses a fixed path and ignores any path or query on the origin", () => {
    const settings = verificationActionCodeSettings(
      "https://kct-classroom-flow.vercel.app/elsewhere?continue=https://attacker.example",
    );
    expect(settings?.url).toBe("https://kct-classroom-flow.vercel.app/developer");
  });

  test("sets no return link for untrusted, insecure or malformed origins", () => {
    expect(verificationActionCodeSettings("https://attacker.example")).toBeUndefined();
    expect(verificationActionCodeSettings("http://kct-classroom-flow.vercel.app")).toBeUndefined();
    expect(verificationActionCodeSettings("javascript:alert(1)")).toBeUndefined();
    expect(verificationActionCodeSettings("not a url")).toBeUndefined();
  });
});

// ─── recheckDeveloperVerification ────────────────────────────────────────────

describe("recheckDeveloperVerification", () => {
  test("signed-out users are not checked", async () => {
    const lookupAdminRole = mock(async () => true);
    expect(await recheckDeveloperVerification({ user: null, lookupAdminRole })).toEqual({
      status: "signed_out",
    });
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("calls reload and a forced token refresh", async () => {
    const { user, calls } = fakeUser({ verifiedOnServer: true });
    await recheckDeveloperVerification({ user, lookupAdminRole: async () => true });
    expect(calls).toEqual(["reload", "token:forced"]);
  });

  test("fresh unverified claims stay denied, and the role is not looked up", async () => {
    const { user } = fakeUser({ verifiedOnServer: false });
    const lookupAdminRole = mock(async () => true);
    expect(await recheckDeveloperVerification({ user, lookupAdminRole })).toEqual({
      status: "unverified",
    });
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("reload or refresh failures stay denied with a recoverable status", async () => {
    const lookupAdminRole = mock(async () => true);
    for (const opts of [
      { verifiedOnServer: true, reloadError: new Error("offline") },
      { verifiedOnServer: true, refreshError: new Error("offline") },
    ]) {
      const { user } = fakeUser(opts);
      expect(await recheckDeveloperVerification({ user, lookupAdminRole })).toEqual({
        status: "refresh_failed",
      });
    }
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("fresh verified claims continue to the admin-role check", async () => {
    const { user } = fakeUser({ verifiedOnServer: true });
    const lookupAdminRole = mock(async () => true);
    expect(await recheckDeveloperVerification({ user, lookupAdminRole })).toEqual({
      status: "verified",
      decision: { allowed: true },
    });
    expect(lookupAdminRole).toHaveBeenCalledTimes(1);
    expect(lookupAdminRole).toHaveBeenCalledWith("uid-under-test");
  });

  test("a verified email alone does not open the portal", async () => {
    const notAdmin = fakeUser({ verifiedOnServer: true });
    expect(
      await recheckDeveloperVerification({
        user: notAdmin.user,
        lookupAdminRole: async () => false,
      }),
    ).toEqual({ status: "verified", decision: { allowed: false, reason: "not_admin" } });

    const lookupFails = fakeUser({ verifiedOnServer: true });
    expect(
      await recheckDeveloperVerification({
        user: lookupFails.user,
        lookupAdminRole: async () => null,
      }),
    ).toEqual({ status: "verified", decision: { allowed: false, reason: "check_failed" } });

    const lookupThrows = fakeUser({ verifiedOnServer: true });
    expect(
      await recheckDeveloperVerification({
        user: lookupThrows.user,
        lookupAdminRole: async () => {
          throw new Error("network");
        },
      }),
    ).toEqual({ status: "verified", decision: { allowed: false, reason: "check_failed" } });
  });

  test("a verified non-KCT email is denied without a role lookup", async () => {
    const { user } = fakeUser({ verifiedOnServer: true, email: "someone@gmail.com" });
    const lookupAdminRole = mock(async () => true);
    expect(await recheckDeveloperVerification({ user, lookupAdminRole })).toEqual({
      status: "verified",
      decision: { allowed: false, reason: "email_domain" },
    });
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("has a message for every non-verified outcome", () => {
    for (const status of ["signed_out", "refresh_failed", "unverified"] as const) {
      expect(VERIFICATION_RECHECK_MESSAGES[status].length).toBeGreaterThan(10);
    }
  });

  test("an expired or revoked session stays denied without a role lookup", async () => {
    const lookupAdminRole = mock(async () => true);
    for (const code of ["auth/user-token-expired", "auth/user-disabled"]) {
      const { user } = fakeUser({ verifiedOnServer: true, reloadError: firebaseError(code) });
      expect(await recheckDeveloperVerification({ user, lookupAdminRole })).toEqual({
        status: "refresh_failed",
      });
    }
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });
});

// ─── runDeveloperAccessCheck ─────────────────────────────────────────────────

describe("runDeveloperAccessCheck", () => {
  test("a verified cached token goes straight to the role check", async () => {
    const { user, calls } = fakeUser({ verifiedOnServer: true, cachedVerified: true });
    const lookupAdminRole = mock(async () => true);
    expect(await runDeveloperAccessCheck({ user, lookupAdminRole })).toEqual({ allowed: true });
    expect(calls).toEqual(["token:cached"]);
    expect(lookupAdminRole).toHaveBeenCalledTimes(1);
  });

  test("an unverified cached token triggers one reload and forced refresh", async () => {
    const { user, calls } = fakeUser({ verifiedOnServer: true, cachedVerified: false });
    const lookupAdminRole = mock(async () => true);
    expect(await runDeveloperAccessCheck({ user, lookupAdminRole })).toEqual({ allowed: true });
    expect(calls).toEqual(["token:cached", "reload", "token:forced"]);
  });

  test("stays denied as unverified when the refresh still reports unverified", async () => {
    const { user } = fakeUser({ verifiedOnServer: false });
    const lookupAdminRole = mock(async () => true);
    expect(await runDeveloperAccessCheck({ user, lookupAdminRole })).toEqual({
      allowed: false,
      reason: "email_unverified",
    });
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("a failed refresh counts as unverified", async () => {
    const { user } = fakeUser({ verifiedOnServer: true, reloadError: new Error("offline") });
    const lookupAdminRole = mock(async () => true);
    expect(await runDeveloperAccessCheck({ user, lookupAdminRole })).toEqual({
      allowed: false,
      reason: "email_unverified",
    });
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("an unreadable token never grants access", async () => {
    const lookupAdminRole = mock(async () => true);
    for (const cachedVerified of [false, true]) {
      const { user } = fakeUser({
        verifiedOnServer: true,
        cachedVerified,
        cachedTokenError: new Error("token unavailable"),
      });
      const decision = await runDeveloperAccessCheck({ user, lookupAdminRole });
      expect(decision.allowed).toBe(false);
    }
    expect(lookupAdminRole).not.toHaveBeenCalled();
  });

  test("signed-out users are denied", async () => {
    expect(
      await runDeveloperAccessCheck({ user: null, lookupAdminRole: async () => true }),
    ).toEqual({ allowed: false, reason: "signed_out" });
  });
});
