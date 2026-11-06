import { describe, test, expect, beforeEach } from "bun:test";
import {
  isAccountVerified,
  verifyAccount,
  unverifyAccount,
  getAccountVerificationRegistry,
  getAccountVerificationDetails,
} from "../../src/lib/account-verification";

describe("Account Verification Service", () => {
  beforeEach(() => {
    // Clear localStorage mock if present
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
  });

  test("unverified account returns false initially", () => {
    expect(isAccountVerified("test-uid-123", "faculty@kct.ac.in", false)).toBe(false);
  });

  test("Firebase emailVerified = true immediately returns true", () => {
    expect(isAccountVerified("test-uid-123", "faculty@kct.ac.in", true)).toBe(true);
  });

  test("administrator can verify an account by UID and email", () => {
    const record = verifyAccount("test-uid-456", "faculty.kumar@kct.ac.in", "Admin");
    expect(record.verified).toBe(true);
    expect(record.email).toBe("faculty.kumar@kct.ac.in");
    expect(record.source).toBe("admin_override");

    // Lookup by UID
    expect(isAccountVerified("test-uid-456", null, false)).toBe(true);

    // Lookup by Email (case-insensitive)
    expect(isAccountVerified(null, "FACULTY.KUMAR@KCT.AC.IN", false)).toBe(true);
  });

  test("administrator can retrieve verification details", () => {
    verifyAccount("test-uid-789", "dr.ramesh@kct.ac.in", "Developer Superadmin");

    const details = getAccountVerificationDetails("test-uid-789");
    expect(details).not.toBeNull();
    expect(details?.verified).toBe(true);
    expect(details?.verifiedBy).toBe("Developer Superadmin");
    expect(details?.source).toBe("admin_override");
  });

  test("administrator can revoke / unverify an account", () => {
    verifyAccount("test-uid-revoke", "unverify.me@kct.ac.in", "Admin");
    expect(isAccountVerified("test-uid-revoke", null, false)).toBe(true);

    unverifyAccount("test-uid-revoke");
    expect(isAccountVerified("test-uid-revoke", "unverify.me@kct.ac.in", false)).toBe(false);
  });

  test("registry correctly tracks multiple accounts", () => {
    verifyAccount("uid-1", "user1@kct.ac.in");
    verifyAccount("uid-2", "user2@kct.ac.in");

    const registry = getAccountVerificationRegistry();
    expect(Object.keys(registry).length).toBeGreaterThanOrEqual(2);
    expect(registry["uid-1"]?.verified).toBe(true);
    expect(registry["uid-2"]?.verified).toBe(true);
  });
});

