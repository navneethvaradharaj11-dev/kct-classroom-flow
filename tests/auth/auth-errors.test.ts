/**
 * Sign-in error messages shown to users.
 *
 * Firebase's own messages are developer-facing ("Firebase: Error (auth/...)") and some
 * errors carry account details in customData, so the sign-in page must show mapped
 * messages and log only the error code.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { authErrorCode, describeAuthError } from "../../src/lib/auth-errors";

const firebaseError = (code: string, message = `Firebase: Error (${code}).`, customData = {}) =>
  Object.assign(new Error(message), { code, customData });

const FALLBACK = "Sign-in failed. Please try again.";

describe("authErrorCode", () => {
  test("returns Firebase auth codes", () => {
    expect(authErrorCode(firebaseError("auth/popup-blocked"))).toBe("auth/popup-blocked");
  });

  test("ignores non-auth codes, malformed codes and non-errors", () => {
    expect(authErrorCode(Object.assign(new Error("x"), { code: "42501" }))).toBe("");
    expect(authErrorCode(Object.assign(new Error("x"), { code: "auth/<script>" }))).toBe("");
    expect(authErrorCode(new Error("plain"))).toBe("");
    expect(authErrorCode("auth/popup-blocked")).toBe("");
    expect(authErrorCode(null)).toBe("");
  });
});

describe("describeAuthError", () => {
  test("explains an unauthorized site address instead of the raw Firebase text", () => {
    const message = describeAuthError(firebaseError("auth/unauthorized-domain"), FALLBACK);
    expect(message).toContain("isn't enabled on this site address");
    expect(message).not.toContain("Firebase: Error");
  });

  test("treats rejected sign-in link addresses the same way", () => {
    for (const code of [
      "auth/unauthorized-continue-uri",
      "auth/invalid-continue-uri",
      "auth/missing-continue-uri",
    ]) {
      expect(describeAuthError(firebaseError(code), FALLBACK)).toContain(
        "isn't enabled on this site address",
      );
    }
  });

  test("does not reveal whether the email or the password was wrong", () => {
    const messages = new Set(
      [
        "auth/invalid-credential",
        "auth/invalid-login-credentials",
        "auth/wrong-password",
        "auth/user-not-found",
      ].map((code) => describeAuthError(firebaseError(code), FALLBACK)),
    );
    expect([...messages]).toEqual(["Incorrect email or password."]);
  });

  test("maps the common popup, network and rate-limit failures", () => {
    expect(describeAuthError(firebaseError("auth/popup-blocked"), FALLBACK)).toContain(
      "Allow pop-ups",
    );
    expect(describeAuthError(firebaseError("auth/popup-closed-by-user"), FALLBACK)).toContain(
      "closed before sign-in finished",
    );
    expect(describeAuthError(firebaseError("auth/network-request-failed"), FALLBACK)).toContain(
      "connection",
    );
    expect(describeAuthError(firebaseError("auth/too-many-requests"), FALLBACK)).toContain(
      "Too many attempts",
    );
  });

  test("unknown auth codes fall back with the code for support", () => {
    expect(describeAuthError(firebaseError("auth/internal-error"), FALLBACK)).toBe(
      `${FALLBACK} (auth/internal-error)`,
    );
  });

  test("non-Firebase errors fall back without details", () => {
    expect(describeAuthError(new Error("socket hang up at 10.0.0.1"), FALLBACK)).toBe(FALLBACK);
    expect(describeAuthError(undefined, FALLBACK)).toBe(FALLBACK);
  });

  test("never returns the raw message or customData", () => {
    const err = firebaseError(
      "auth/account-exists-with-different-credential",
      "Firebase: Error (auth/account-exists-with-different-credential). admin@kct.ac.in",
      { email: "admin@kct.ac.in", _tokenResponse: { oauthAccessToken: "secret-token" } },
    );
    const message = describeAuthError(err, FALLBACK);
    expect(message).not.toContain("admin@kct.ac.in");
    expect(message).not.toContain("secret-token");
    expect(message).toContain("different sign-in method");
  });
});

describe("sign-in page error handling", () => {
  const source = readFileSync(
    join(import.meta.dir, "..", "..", "src", "routes", "auth.tsx"),
    "utf8",
  );

  test("toasts never show raw error messages", () => {
    const toastsWithRawMessage = source.match(/toast\.error\([^;]*\.message/g) ?? [];
    expect(toastsWithRawMessage).toEqual([]);
  });

  test("whole error objects are never logged", () => {
    expect(source.match(/console\.(error|warn|log)\([^;]*,\s*err\s*\)/g) ?? []).toEqual([]);
  });

  test("sign-in failures go through describeAuthError", () => {
    expect((source.match(/describeAuthError\(/g) ?? []).length).toBeGreaterThanOrEqual(5);
  });
});
