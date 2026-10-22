/**
 * CORS origin policy used by middleware.ts for preflight and WAF block responses.
 *
 * Origins must match exactly. A suffix match on ".vercel.app" or ".lovable.app" would
 * admit any site anyone deploys on those platforms, with credentials allowed.
 */

import { describe, expect, test } from "bun:test";
import { getCorsHeaders, isAllowedOrigin } from "../../src/lib/cors-policy";

const NO_ENV = {};

describe("isAllowedOrigin", () => {
  test("allows the production site and local development servers", () => {
    expect(isAllowedOrigin("https://kct-classroom-flow.vercel.app", NO_ENV)).toBe(true);
    expect(isAllowedOrigin("http://localhost:8080", NO_ENV)).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1:3000", NO_ENV)).toBe(true);
  });

  test("treats a missing Origin header as same-origin", () => {
    expect(isAllowedOrigin(null, NO_ENV)).toBe(true);
  });

  test("rejects other sites hosted on Vercel or Lovable", () => {
    for (const origin of [
      "https://attacker.vercel.app",
      "https://kct-classroom-flow.vercel.app.attacker.vercel.app",
      "https://evil-kct-classroom-flow.vercel.app",
      "https://anything.lovable.app",
      "http://kct-classroom-flow.vercel.app",
    ]) {
      expect(isAllowedOrigin(origin, NO_ENV)).toBe(false);
    }
  });

  test("allows this deployment's own Vercel URLs, and only those", () => {
    const env = {
      VERCEL_URL: "kct-classroom-flow-abc123.vercel.app",
      VERCEL_BRANCH_URL: "kct-classroom-fl-git-fd1b07-team.vercel.app",
    };
    expect(isAllowedOrigin("https://kct-classroom-flow-abc123.vercel.app", env)).toBe(true);
    expect(isAllowedOrigin("https://kct-classroom-fl-git-fd1b07-team.vercel.app", env)).toBe(true);
    expect(isAllowedOrigin("https://kct-classroom-flow-other.vercel.app", env)).toBe(false);
  });

  test("ignores malformed deployment values", () => {
    const env = { VERCEL_URL: "evil.example/path", VERCEL_BRANCH_URL: "" };
    expect(isAllowedOrigin("https://evil.example/path", env)).toBe(false);
    expect(isAllowedOrigin("https://", env)).toBe(false);
  });
});

describe("getCorsHeaders", () => {
  test("never reflects a disallowed origin", () => {
    const headers = getCorsHeaders("https://attacker.vercel.app");
    expect(headers["Access-Control-Allow-Origin"]).toBe("https://kct-classroom-flow.vercel.app");
  });

  test("reflects an allowed origin", () => {
    expect(getCorsHeaders("http://localhost:8080")["Access-Control-Allow-Origin"]).toBe(
      "http://localhost:8080",
    );
  });
});
